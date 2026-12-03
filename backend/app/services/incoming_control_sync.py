from __future__ import annotations

import re
import uuid
from datetime import datetime, timezone

from sqlalchemy import and_, or_, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.enums import (
    RecordStatusEnum,
    WeldingMaterialStatusEnum,
    WeldingMaterialTypeEnum,
    WeldingTypeEnum,
)
from app.models.incoming_control import IncomingControlAct
from app.models.lrv import LrvItem
from app.models.welding_tech import WeldingMaterial

_DIGITS_RE = re.compile(r"(\d+)")


async def suggest_next_act_number(
    session: AsyncSession, facility_id: uuid.UUID
) -> tuple[str, str | None]:
    """Find highest numeric sequence in act_number for a facility and propose the next number."""
    rows = list(
        (
            await session.execute(
                select(IncomingControlAct.act_number)
                .where(IncomingControlAct.facility_id == facility_id)
                .order_by(IncomingControlAct.created_at.desc())
            )
        )
        .scalars()
        .all()
    )
    if not rows:
        return "1", None

    max_num = 0
    best_last: str | None = rows[0]
    for raw in rows:
        matches = _DIGITS_RE.findall(str(raw or ""))
        if matches:
            val = int(matches[-1])
            if val > max_num:
                max_num = val
                best_last = raw

    if max_num <= 0:
        return "1", best_last
    return str(max_num + 1), best_last


def _infer_welding_material_type(name: str) -> WeldingMaterialTypeEnum:
    low = (name or "").lower()
    if "проволок" in low or "пруток" in low or "св-" in low or "er" in low:
        return WeldingMaterialTypeEnum.WIRE
    if "аргон" in low or "газ" in low or "co2" in low or "смесь" in low:
        return WeldingMaterialTypeEnum.GAS
    return WeldingMaterialTypeEnum.ELECTRODES


def _infer_welding_method(mat_type: WeldingMaterialTypeEnum) -> WeldingTypeEnum:
    if mat_type in (WeldingMaterialTypeEnum.WIRE, WeldingMaterialTypeEnum.GAS):
        return WeldingTypeEnum.RAD
    return WeldingTypeEnum.RD


async def _find_lrv_item_for_act_item(
    session: AsyncSession,
    facility_id: uuid.UUID,
    lrv_item_id: uuid.UUID | None,
    lrv_code: str,
    rd_code: str,
) -> LrvItem | None:
    if lrv_item_id is not None:
        found = (
            await session.execute(select(LrvItem).where(LrvItem.id == lrv_item_id))
        ).scalar_one_or_none()
        if found is not None:
            return found

    clean_code = lrv_code.strip()
    clean_rd = rd_code.strip()
    if clean_rd:
        found = (
            await session.execute(
                select(LrvItem).where(
                    and_(
                        LrvItem.rd_code == clean_rd,
                        LrvItem.lrv_code == clean_code,
                    )
                )
            )
        ).scalar_one_or_none()
        if found is not None:
            return found

    return (
        await session.execute(
            select(LrvItem).where(
                and_(
                    LrvItem.facility_id == facility_id,
                    LrvItem.lrv_code == clean_code,
                )
            )
        )
    ).scalars().first()


async def sync_act_to_lrv_and_welding_materials(
    session: AsyncSession,
    act: IncomingControlAct,
    *,
    remove_only: bool = False,
) -> list[LrvItem]:
    """
    Synchronize a conducted (VERIFIED / LOCKED) IncomingControlAct into:
    1) lrv_items.batches — adds/updates MaterialBatchAct entries linked via incomingControlActId
       (removes previously synced entries if act reverted to DRAFT or deleted).
    2) welding_materials — creates/updates entries when the linked LRV item has
       material_scope == 'welding_consumable'.
    Returns touched LrvItem ORM rows so caller can emit real-time delta events.
    """
    act_id_str = str(act.id)
    now = datetime.now(timezone.utc)
    should_publish = (not remove_only) and act.record_status in (
        RecordStatusEnum.VERIFIED,
        RecordStatusEnum.LOCKED,
    )

    doc_ids = [str(link.document_id) for link in (act.doc_links or [])]

    # Collect all LRV items currently referenced by this act OR previously holding batches from this act
    referenced_lrv_map: dict[uuid.UUID, LrvItem] = {}
    for item in act.items or []:
        lrv = await _find_lrv_item_for_act_item(
            session,
            act.facility_id,
            item.lrv_item_id,
            item.lrv_code,
            item.rd_code,
        )
        if lrv is not None:
            if item.lrv_item_id is None:
                item.lrv_item_id = lrv.id
            if not item.rd_code:
                item.rd_code = lrv.rd_code
            referenced_lrv_map[lrv.id] = lrv

    # Also find any LRV item in the facility that has batches referencing this act_id
    facility_lrvs = list(
        (
            await session.execute(
                select(LrvItem).where(LrvItem.facility_id == act.facility_id)
            )
        )
        .scalars()
        .all()
    )
    for lrv in facility_lrvs:
        if any(
            isinstance(b, dict) and b.get("incomingControlActId") == act_id_str
            for b in (lrv.batches or [])
        ):
            referenced_lrv_map[lrv.id] = lrv

    # Group new batch payloads and confirmed manufacturers by LRV item id
    new_batches_by_lrv: dict[uuid.UUID, list[dict]] = {}
    confirmed_manufacturer_by_lrv: dict[uuid.UUID, str] = {}
    inspector_name = ""
    if act.commission_members:
        first_member = act.commission_members[0]
        if isinstance(first_member, dict):
            inspector_name = str(first_member.get("fullName") or "").strip()

    if should_publish:
        for item in act.items or []:
            if item.lrv_item_id is None or item.lrv_item_id not in referenced_lrv_map:
                continue
            lrv = referenced_lrv_map[item.lrv_item_id]
            heat_or_batch = " / ".join(
                p for p in [item.heat_number, item.batch_number] if p and p.strip()
            )
            combined_ntd = "; ".join(
                p.strip()
                for p in [item.manufacturing_ntd, item.manufacturing_ntd_2]
                if p and p.strip()
            )
            if item.manufacturer and item.manufacturer.strip():
                confirmed_manufacturer_by_lrv[lrv.id] = item.manufacturer.strip()[:255]
            batch_entry: dict = {
                "id": f"ic-{item.id}",
                "materialId": str(lrv.id),
                "incomingControlActId": act_id_str,
                "actFormType": act.form_type,
                "actNumber": act.act_number,
                "actDate": act.act_date.isoformat(),
                "certificateNumber": item.certificate_number or "",
                "certificateDate": item.certificate_date.isoformat() if item.certificate_date else None,
                "manufacturingNtd": combined_ntd,
                "heatNumber": heat_or_batch or None,
                "batchNumber": item.batch_number or None,
                "bundleNumber": item.bundle_number or None,
                "serialNumbers": list(item.serial_numbers or []),
                "quantity": float(item.quantity),
                "unit": item.unit or lrv.unit.value,
                "verdict": "rejected" if item.verdict == "rejected" else "accepted",
                "inspectorName": inspector_name or act.created_by_name or None,
                "rejectionReason": item.rejection_reason or None,
                "notes": item.notes or None,
                "documentIds": doc_ids,
            }
            batch_entry = {k: v for k, v in batch_entry.items() if v is not None}
            new_batches_by_lrv.setdefault(lrv.id, []).append(batch_entry)

    touched_lrvs: list[LrvItem] = []
    for lrv_id, lrv in referenced_lrv_map.items():
        preserved = [
            b
            for b in (lrv.batches or [])
            if not (isinstance(b, dict) and b.get("incomingControlActId") == act_id_str)
        ]
        next_batches = preserved + new_batches_by_lrv.get(lrv_id, [])
        changed = False
        if next_batches != (lrv.batches or []):
            lrv.batches = next_batches
            changed = True
        confirmed_mfr = confirmed_manufacturer_by_lrv.get(lrv_id)
        if confirmed_mfr and (lrv.manufacturer or "").strip() != confirmed_mfr:
            lrv.manufacturer = confirmed_mfr
            changed = True
        if changed:
            lrv.version += 1
            lrv.updated_at = now
            touched_lrvs.append(lrv)

    # Sync welding_consumable items into WeldingMaterial directory
    if should_publish:
        for item in act.items or []:
            lrv = referenced_lrv_map.get(item.lrv_item_id) if item.lrv_item_id else None
            if lrv is None or lrv.material_scope != "welding_consumable":
                continue

            batch_key = (item.batch_number or item.heat_number or "").strip()
            existing_wm = (
                await session.execute(
                    select(WeldingMaterial).where(
                        or_(
                            and_(
                                WeldingMaterial.incoming_control_act_id == act.id,
                                WeldingMaterial.lrv_code == item.lrv_code,
                                WeldingMaterial.batch_number == batch_key,
                            ),
                            and_(
                                WeldingMaterial.lrv_code == item.lrv_code,
                                WeldingMaterial.batch_number == batch_key,
                                WeldingMaterial.certificate_number == (item.certificate_number or ""),
                            ),
                        )
                    )
                )
            ).scalars().first()

            wm_status = (
                WeldingMaterialStatusEnum.ADMITTED
                if item.verdict == "accepted"
                else WeldingMaterialStatusEnum.TESTING
            )

            if existing_wm is not None:
                existing_wm.brand_and_diameter = item.product_name[:255]
                existing_wm.certificate_number = (item.certificate_number or "")[:128]
                existing_wm.incoming_control_act = act.act_number[:128]
                existing_wm.incoming_control_date = act.act_date
                existing_wm.incoming_control_act_id = act.id
                existing_wm.lrv_code = item.lrv_code[:128]
                existing_wm.status = wm_status
                existing_wm.version += 1
                existing_wm.updated_at = now
            else:
                mat_type = _infer_welding_material_type(item.product_name)
                session.add(
                    WeldingMaterial(
                        id=uuid.uuid4(),
                        brand_and_diameter=item.product_name[:255],
                        material_type=mat_type,
                        welding_method=_infer_welding_method(mat_type),
                        batch_number=batch_key[:128],
                        certificate_number=(item.certificate_number or "")[:128],
                        incoming_control_act=act.act_number[:128],
                        incoming_control_date=act.act_date,
                        lrv_code=item.lrv_code[:128],
                        incoming_control_act_id=act.id,
                        status=wm_status,
                        record_status=RecordStatusEnum.VERIFIED,
                        created_by_id=act.created_by_id,
                        version=1,
                        created_at=now,
                        updated_at=now,
                    )
                )

    return touched_lrvs
