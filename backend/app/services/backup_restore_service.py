from __future__ import annotations

import base64
import hashlib
import uuid
from datetime import date, datetime, timezone
from typing import Any

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.audit import AuditLog
from app.models.enums import (
    CircuitTestStatusEnum,
    ExecutiveDocStatusEnum,
    RecordStatusEnum,
    SriStatusEnum,
)
from app.models.executive_doc import ExecutiveDoc
from app.models.facility import Facility
from app.models.incoming_control import (
    IncomingControlAct,
    IncomingControlActDocLink,
    IncomingControlActItem,
    IncomingControlCommissionTemplate,
    IncomingControlDocument,
    IncomingControlResponsiblePerson,
)
from app.models.lab_request import NdtLabRequestModel
from app.models.line import ProjectLine
from app.models.lrv import LrvItem
from app.models.settings import AppSetting
from app.models.test_circuit import TestCircuit
from app.models.user import User
from app.models.weather import WeatherStation
from app.models.welding_tech import ResponsibleForeman
from app.services.backup_export_builder import export_full_backup_payload  # noqa: F401
from app.services.backup_serialization import (
    DOMAIN_TABLE_MODELS,
    MAX_BINARY_SCAN_BYTES,
    clear_domain_tables_fk_safe,
    coerce_backup_record_types,
)




async def _restore_from_server_snapshot(
    snapshot: dict[str, Any],
    session: AsyncSession,
    *,
    existing_user_ids: set[uuid.UUID],
    existing_station_ids: set[uuid.UUID],
    existing_audit_ids: set[uuid.UUID],
) -> dict[str, Any]:
    """Losslessly restore all 33 domain tables + append-only audit logs from `serverDbSnapshot`."""
    table_counts: dict[str, int] = {}

    for model_cls in DOMAIN_TABLE_MODELS:
        table_name = model_cls.__tablename__
        records = snapshot.get(table_name)
        if records is None:
            table_counts[table_name] = 0
            continue
        if not isinstance(records, list):
            raise ValueError(f"Некорректный формат таблицы '{table_name}' в резервной копии.")

        inserted = 0
        if model_cls is AppSetting:
            existing_keys = {
                row[0] for row in (await session.execute(select(AppSetting.key))).all()
            }
            for rec in records:
                if not isinstance(rec, dict):
                    continue
                coerced = coerce_backup_record_types(
                    model_cls,
                    rec,
                    existing_user_ids=existing_user_ids,
                    existing_station_ids=existing_station_ids,
                )
                key = str(coerced.get("key") or "")
                if not key:
                    continue
                if key in existing_keys:
                    existing_setting = (
                        await session.execute(select(AppSetting).where(AppSetting.key == key))
                    ).scalar_one()
                    existing_setting.value_json = coerced.get("value_json") or {}
                    if coerced.get("updated_at"):
                        existing_setting.updated_at = coerced["updated_at"]
                else:
                    session.add(AppSetting(**coerced))
                    existing_keys.add(key)
                inserted += 1
        else:
            for rec in records:
                if not isinstance(rec, dict):
                    continue
                coerced = coerce_backup_record_types(
                    model_cls,
                    rec,
                    existing_user_ids=existing_user_ids,
                    existing_station_ids=existing_station_ids,
                )
                session.add(model_cls(**coerced))
                inserted += 1

        await session.flush()
        table_counts[table_name] = inserted

    # Append-only audit logs: add historical records that do not already exist in PostgreSQL
    audit_inserted = 0
    raw_audits = snapshot.get("audit_logs")
    if isinstance(raw_audits, list):
        for rec in raw_audits:
            if not isinstance(rec, dict):
                continue
            coerced = coerce_backup_record_types(
                AuditLog,
                rec,
                existing_user_ids=existing_user_ids,
                existing_station_ids=existing_station_ids,
            )
            aid = coerced.get("id")
            if aid is None or aid in existing_audit_ids:
                continue
            session.add(AuditLog(**coerced))
            existing_audit_ids.add(aid)
            audit_inserted += 1
        await session.flush()
    table_counts["audit_logs"] = audit_inserted

    return {
        "mode": "server_snapshot",
        "joints": {"inserted": table_counts.get("weld_joints", 0)},
        "lines": {"inserted": table_counts.get("project_lines", 0)},
        "lrv": {"inserted": table_counts.get("lrv_items", 0)},
        "facilities": {"inserted": table_counts.get("facilities", 0)},
        "incoming_control": {
            "acts": table_counts.get("incoming_control_acts", 0),
            "items": table_counts.get("incoming_control_act_items", 0),
            "documents": table_counts.get("incoming_control_documents", 0),
            "responsible_persons": table_counts.get("incoming_control_responsible_persons", 0),
            "commissions": table_counts.get("incoming_control_commissions", 0),
        },
        "table_counts": table_counts,
    }


def _decode_data_url_bytes(raw_url: str) -> tuple[bytes, str] | None:
    if not raw_url or not raw_url.startswith("data:"):
        return None
    header, _, b64_part = raw_url.partition(",")
    if not b64_part or ";base64" not in header:
        return None
    mime = header[5:].split(";", 1)[0] or "application/octet-stream"
    try:
        decoded = base64.b64decode(b64_part, validate=True)
    except Exception:
        return None
    if len(decoded) > MAX_BINARY_SCAN_BYTES:
        return None
    return decoded, mime


def _safe_uuid(raw_value: Any, fallback_seed: str = "") -> uuid.UUID:
    """Return a valid UUID from raw_value, or a deterministic UUIDv5 from fallback_seed."""
    if isinstance(raw_value, uuid.UUID):
        return raw_value
    if isinstance(raw_value, str):
        candidate = raw_value.strip()
        if candidate:
            try:
                return uuid.UUID(candidate)
            except (ValueError, TypeError):
                pass
    if fallback_seed:
        return uuid.uuid5(uuid.NAMESPACE_URL, f"zaychick:{fallback_seed}")
    return uuid.uuid4()


def _parse_date_safe(val: Any) -> date | None:
    """Safely parse ISO (YYYY-MM-DD / ISO datetime) or RU (DD.MM.YYYY) date values."""
    if val is None or val == "":
        return None
    if isinstance(val, datetime):
        return val.date()
    if isinstance(val, date):
        return val
    text = str(val).strip()
    if not text:
        return None
    try:
        return date.fromisoformat(text[:10])
    except ValueError:
        pass
    parts = text.split(".")
    if len(parts) == 3 and all(p.isdigit() for p in parts):
        try:
            return date(int(parts[2]), int(parts[1]), int(parts[0]))
        except ValueError:
            pass
    return None


def _parse_datetime_safe(val: Any) -> datetime:
    """Safely parse ISO datetime into UTC-aware datetime; falls back to current UTC time."""
    if isinstance(val, datetime):
        return val if val.tzinfo is not None else val.replace(tzinfo=timezone.utc)
    if isinstance(val, date):
        return datetime(val.year, val.month, val.day, tzinfo=timezone.utc)
    if isinstance(val, str):
        text = val.strip()
        if text:
            normalized = text[:-1] + "+00:00" if text.endswith("Z") else text
            try:
                parsed = datetime.fromisoformat(normalized)
                return parsed if parsed.tzinfo is not None else parsed.replace(tzinfo=timezone.utc)
            except ValueError:
                pass
    return datetime.now(timezone.utc)


async def _restore_supplementary_json_sections(
    data: dict[str, Any],
    session: AsyncSession,
    report_dict: dict[str, Any],
) -> None:
    """
    Restore newer sections & enriched fields when importing a ZAYCHICK_FULL_BACKUP_V1
    archive that lacks `serverDbSnapshot` (legacy/offline-created backup).
    """
    now = datetime.now(timezone.utc)
    facilities_list = list((await session.execute(select(Facility))).scalars().all())
    fac_by_id: dict[uuid.UUID, Facility] = {f.id: f for f in facilities_list}
    fac_by_name: dict[str, Facility] = {f.name: f for f in facilities_list}

    # 1. Enrich Facility full passports if data.facilities is present
    raw_facilities = data.get("facilities")
    if isinstance(raw_facilities, list):
        for rf in raw_facilities:
            if not isinstance(rf, dict):
                continue
            fname = str(rf.get("name") or "").strip()
            if not fname:
                continue
            fac = fac_by_name.get(fname)
            if fac is None:
                continue
            fac.short_name = str(rf.get("shortName") or fac.short_name)[:128]
            fac.full_name = str(rf.get("fullName") or fac.full_name)[:1024]
            fac.project_name = str(rf.get("projectName") or fac.project_name)[:512]
            fac.object_full_name = str(rf.get("objectFullName") or fac.object_full_name)[:512]
            fac.sub_object_name = str(rf.get("subObjectName") or fac.sub_object_name)[:512]
            fac.address = str(rf.get("address") or fac.address)[:512]
            if isinstance(rf.get("organizations"), dict):
                fac.organizations = rf["organizations"]

    # 2. Enrich LRV batches & metadata from data.lrvCatalog
    raw_lrv = data.get("lrvCatalog")
    if isinstance(raw_lrv, list):
        lrv_rows = list((await session.execute(select(LrvItem))).scalars().all())
        lrv_by_key = {(it.rd_code, it.lrv_code): it for it in lrv_rows}
        for rl in raw_lrv:
            if not isinstance(rl, dict):
                continue
            key = (str(rl.get("rdCode") or "").strip(), str(rl.get("lrvCode") or "").strip())
            lrv_orm = lrv_by_key.get(key)
            if lrv_orm is None:
                continue
            if isinstance(rl.get("batches"), list):
                lrv_orm.batches = rl["batches"]
            if rl.get("materialScope"):
                lrv_orm.material_scope = str(rl["materialScope"])[:32]
            if rl.get("marking") is not None:
                lrv_orm.marking = str(rl["marking"])[:255] or None
            if rl.get("pnMpa") is not None:
                lrv_orm.pn_mpa = str(rl["pnMpa"])[:64] or None
            if rl.get("fullName") is not None:
                lrv_orm.full_name = str(rl["fullName"])[:1024] or None
            if isinstance(rl.get("replacementNotice"), dict):
                lrv_orm.replacement_notice = rl["replacementNotice"]
            if rl.get("recordStatus") in ("DRAFT", "VERIFIED", "LOCKED"):
                lrv_orm.record_status = RecordStatusEnum(rl["recordStatus"])

    # 3. Responsible Foremen
    raw_foremen = data.get("responsibleForemen")
    foremen_inserted = 0
    if isinstance(raw_foremen, list):
        for rf in raw_foremen:
            if not isinstance(rf, dict):
                continue
            full_name = str(rf.get("fullName") or "").strip()
            if not full_name:
                continue
            session.add(
                ResponsibleForeman(
                    id=_safe_uuid(rf.get("id"), f"foreman:{full_name}"),
                    full_name=full_name[:255],
                    position=str(rf.get("position") or "")[:255],
                    naks_level=str(rf.get("naksLevel") or "")[:64],
                    cert_number=str(rf.get("certNumber") or "")[:128],
                    cert_date=_parse_date_safe(rf.get("certDate")),
                    naks_expiry_date=_parse_date_safe(rf.get("naksExpiryDate")),
                    opo_groups=rf.get("opoGroups") if isinstance(rf.get("opoGroups"), list) else None,
                    record_status=RecordStatusEnum(
                        rf["recordStatus"]
                        if rf.get("recordStatus") in ("DRAFT", "VERIFIED", "LOCKED")
                        else "DRAFT"
                    ),
                    version=max(1, int(rf.get("version") or 1)),
                    created_at=now,
                    updated_at=now,
                )
            )
            foremen_inserted += 1

    # 4. Test Circuits
    raw_circuits = data.get("testCircuits")
    circuits_inserted = 0
    if isinstance(raw_circuits, list):
        for rc in raw_circuits:
            if not isinstance(rc, dict):
                continue
            name = str(rc.get("name") or "").strip()
            if not name:
                continue
            fac = fac_by_id.get(_safe_uuid(rc.get("facilityId"), "")) or fac_by_name.get(
                str(rc.get("objectName") or "").strip()
            )
            if fac is None and facilities_list:
                fac = facilities_list[0]
            if fac is None:
                continue
            session.add(
                TestCircuit(
                    id=_safe_uuid(rc.get("id"), f"circuit:{fac.id}:{name}"),
                    facility_id=fac.id,
                    name=name[:255],
                    sri_name=str(rc.get("sriName") or "")[:255] or None,
                    sri_status=SriStatusEnum(
                        rc["sriStatus"]
                        if rc.get("sriStatus") in ("IN_DEVELOPMENT", "DEVELOPED", "APPROVED")
                        else "IN_DEVELOPMENT"
                    ),
                    test_status=CircuitTestStatusEnum(
                        rc["testStatus"]
                        if rc.get("testStatus") in ("NOT_TESTED", "TESTED")
                        else "NOT_TESTED"
                    ),
                    planned_date=_parse_date_safe(rc.get("plannedDate")),
                    act_number=str(rc.get("actNumber") or "")[:100] or None,
                    actual_test_date=_parse_date_safe(rc.get("actualTestDate")),
                    record_status=RecordStatusEnum(
                        rc["recordStatus"]
                        if rc.get("recordStatus") in ("DRAFT", "VERIFIED", "LOCKED")
                        else "DRAFT"
                    ),
                    version=max(1, int(rc.get("version") or 1)),
                    created_at=now,
                    updated_at=now,
                )
            )
            circuits_inserted += 1

    # 5. NDT Lab Requests
    raw_lab_reqs = data.get("labRequests")
    lab_reqs_inserted = 0
    if isinstance(raw_lab_reqs, list):
        seen_req_nums: set[str] = set()
        for lr in raw_lab_reqs:
            if not isinstance(lr, dict):
                continue
            req_num = str(lr.get("requestNumber") or "").strip()
            if not req_num or req_num in seen_req_nums:
                continue
            seen_req_nums.add(req_num)
            session.add(
                NdtLabRequestModel(
                    id=_safe_uuid(lr.get("id"), f"labreq:{req_num}"),
                    request_number=req_num[:64],
                    created_at=_parse_datetime_safe(lr.get("createdAt")),
                    created_date=str(lr.get("createdDate") or now.date().isoformat())[:10],
                    created_by=str(lr.get("createdBy") or "ПТО")[:255],
                    object_name=str(lr.get("objectName") or "")[:255],
                    rd_code=str(lr.get("rdCode") or "")[:255],
                    line_number=str(lr.get("lineNumber") or "")[:128],
                    unique_line_id=str(lr.get("uniqueLineId") or "")[:255],
                    contour=str(lr.get("contour") or "")[:255],
                    control_stage=str(lr.get("controlStage") or "Первичный ВИК и НК")[:128],
                    requested_method=str(lr.get("requestedMethod") or "РК")[:64],
                    requested_methods=list(lr.get("requestedMethods") or []),
                    joint_ids=list(lr.get("jointIds") or []),
                    status=str(lr.get("status") or "Подана ПТО")[:64],
                    accepted_at=_parse_datetime_safe(lr.get("acceptedAt"))
                    if lr.get("acceptedAt")
                    else None,
                    accepted_by=str(lr.get("acceptedBy") or "")[:255] or None,
                    completed_at=_parse_datetime_safe(lr.get("completedAt"))
                    if lr.get("completedAt")
                    else None,
                    notes=str(lr.get("notes") or "") or None,
                    metadata_json=lr.get("metadata") if isinstance(lr.get("metadata"), dict) else {},
                    record_status=RecordStatusEnum(
                        lr["recordStatus"]
                        if lr.get("recordStatus") in ("DRAFT", "VERIFIED", "LOCKED")
                        else "DRAFT"
                    ),
                    version=max(1, int(lr.get("version") or 1)),
                    updated_at=now,
                )
            )
            lab_reqs_inserted += 1

    # 6. Incoming Control (acts, items, documents with localDataUrl/base64, persons, commissions, headerDefaults)
    ic_data = data.get("incomingControl")
    ic_stats = {
        "acts": 0,
        "items": 0,
        "documents": 0,
        "responsible_persons": 0,
        "commissions": 0,
    }
    if isinstance(ic_data, dict):
        fac_remap: dict[str, uuid.UUID] = {}
        if isinstance(raw_facilities, list):
            for rf in raw_facilities:
                if isinstance(rf, dict) and rf.get("id") and rf.get("name"):
                    matched_f = fac_by_name.get(str(rf["name"]).strip())
                    if matched_f:
                        fac_remap[str(rf["id"])] = matched_f.id

        def _resolve_ic_fac(cand_id: Any, obj_name_hint: Any = None) -> Facility | None:
            if isinstance(cand_id, str) and cand_id in fac_remap:
                return fac_by_id.get(fac_remap[cand_id])
            uid = _safe_uuid(cand_id, "")
            if uid in fac_by_id:
                return fac_by_id[uid]
            if obj_name_hint and str(obj_name_hint).strip() in fac_by_name:
                return fac_by_name[str(obj_name_hint).strip()]
            return facilities_list[0] if facilities_list else None

        doc_id_remap: dict[str, uuid.UUID] = {}
        for rdoc in ic_data.get("documents") or []:
            if not isinstance(rdoc, dict):
                continue
            fac = _resolve_ic_fac(rdoc.get("facilityId"))
            if fac is None:
                continue
            raw_bytes: bytes | None = None
            mime = str(rdoc.get("mimeType") or "application/pdf")[:128]
            if isinstance(rdoc.get("fileDataBase64"), str) and rdoc["fileDataBase64"]:
                try:
                    raw_bytes = base64.b64decode(rdoc["fileDataBase64"], validate=True)
                except Exception:
                    raw_bytes = None
            elif isinstance(rdoc.get("localDataUrl"), str):
                decoded_pair = _decode_data_url_bytes(rdoc["localDataUrl"])
                if decoded_pair is not None:
                    raw_bytes, mime = decoded_pair
            if raw_bytes is None or len(raw_bytes) > MAX_BINARY_SCAN_BYTES:
                continue
            old_doc_id = str(rdoc.get("id") or "")
            new_doc_id = _safe_uuid(old_doc_id, f"icdoc:{fac.id}:{rdoc.get('originalFilename')}")
            doc_id_remap[old_doc_id] = new_doc_id
            session.add(
                IncomingControlDocument(
                    id=new_doc_id,
                    facility_id=fac.id,
                    scope=str(rdoc.get("scope") or "LIBRARY")[:32],
                    doc_type=str(rdoc.get("docType") or "FACTORY_CERT")[:32],
                    doc_number=str(rdoc.get("docNumber") or "")[:255] or None,
                    doc_date=_parse_date_safe(rdoc.get("docDate")),
                    issuer=str(rdoc.get("issuer") or "")[:255] or None,
                    title=str(rdoc.get("title") or "")[:255] or None,
                    original_filename=str(rdoc.get("originalFilename") or "document.pdf")[:255],
                    mime_type=mime[:128],
                    file_size_bytes=len(raw_bytes),
                    sha256_hash=hashlib.sha256(raw_bytes).hexdigest(),
                    file_data=raw_bytes,
                    notes=str(rdoc.get("notes") or "") or None,
                    uploaded_by_name=str(rdoc.get("uploadedByName") or "")[:255] or None,
                    created_at=_parse_datetime_safe(rdoc.get("createdAt")),
                )
            )
            ic_stats["documents"] += 1

        lrv_all = list((await session.execute(select(LrvItem))).scalars().all())
        lrv_by_code = {(item.rd_code, item.lrv_code): item for item in lrv_all}
        seen_act_keys: set[tuple[uuid.UUID, str]] = set()
        for ract in ic_data.get("acts") or []:
            if not isinstance(ract, dict):
                continue
            fac = _resolve_ic_fac(ract.get("facilityId"), ract.get("objectName"))
            if fac is None:
                continue
            act_num = str(ract.get("actNumber") or "").strip()
            if not act_num or (fac.id, act_num) in seen_act_keys:
                continue
            seen_act_keys.add((fac.id, act_num))
            act_id = _safe_uuid(ract.get("id"), f"icact:{fac.id}:{act_num}")
            act_date = _parse_date_safe(ract.get("actDate")) or now.date()
            session.add(
                IncomingControlAct(
                    id=act_id,
                    facility_id=fac.id,
                    object_name=fac.name,
                    act_number=act_num[:128],
                    act_date=act_date,
                    form_type=str(ract.get("formType") or "FORM_2_1")[:32],
                    inspection_type=str(ract.get("inspectionType") or "Сплошной")[:64],
                    rd_code=str(ract.get("rdCode") or "")[:255] or None,
                    org_ministry=str(ract.get("orgMinistry") or "")[:512] or None,
                    org_trust=str(ract.get("orgTrust") or "")[:512] or None,
                    org_smu=str(ract.get("orgSmu") or "")[:512] or None,
                    org_site=str(ract.get("orgSite") or "")[:512] or None,
                    construction_project=str(ract.get("constructionProject") or "")[:512] or None,
                    construction_object=str(ract.get("constructionObject") or "")[:512] or None,
                    pipeline_binding=str(ract.get("pipelineBinding") or "")[:255] or None,
                    supporting_docs=list(ract.get("supportingDocs") or []),
                    supplier_name=str(ract.get("supplierName") or "")[:255] or None,
                    contract_or_waybill=str(ract.get("contractOrWaybill") or "")[:255] or None,
                    otk_codes=str(ract.get("otkCodes") or "")[:512] or None,
                    rd_spec_ref=str(ract.get("rdSpecRef") or "")[:512] or None,
                    commission_members=list(ract.get("commissionMembers") or []),
                    conclusion_text=str(ract.get("conclusionText") or "") or None,
                    notes=str(ract.get("notes") or "") or None,
                    record_status=RecordStatusEnum(
                        ract["recordStatus"]
                        if ract.get("recordStatus") in ("DRAFT", "VERIFIED", "LOCKED")
                        else "DRAFT"
                    ),
                    created_by_name=str(ract.get("createdByName") or "")[:255] or None,
                    version=max(1, int(ract.get("version") or 1)),
                    created_at=_parse_datetime_safe(ract.get("createdAt")),
                    updated_at=_parse_datetime_safe(ract.get("updatedAt")),
                )
            )
            ic_stats["acts"] += 1

            for idx, rit in enumerate(ract.get("items") or []):
                if not isinstance(rit, dict):
                    continue
                lrv_code = str(rit.get("lrvCode") or "").strip()
                rd_code = str(rit.get("rdCode") or "").strip()
                matched_lrv = lrv_by_code.get((rd_code, lrv_code))
                qty = float(rit.get("quantity") or 0)
                if qty <= 0:
                    qty = 1.0
                session.add(
                    IncomingControlActItem(
                        id=_safe_uuid(rit.get("id"), f"icitem:{act_id}:{idx}"),
                        act_id=act_id,
                        lrv_item_id=matched_lrv.id if matched_lrv else None,
                        lrv_code=lrv_code[:128],
                        rd_code=rd_code[:255],
                        product_name=str(rit.get("productName") or lrv_code or "МТР")[:512],
                        geometry=str(rit.get("geometry") or "")[:255] or None,
                        quantity=qty,
                        unit=str(rit.get("unit") or "шт")[:32],
                        secondary_qty_note=str(rit.get("secondaryQtyNote") or "")[:128] or None,
                        certificate_title=str(rit.get("certificateTitle") or "")[:255] or None,
                        certificate_number=str(rit.get("certificateNumber") or "")[:255],
                        certificate_date=_parse_date_safe(rit.get("certificateDate")),
                        manufacturing_ntd=str(rit.get("manufacturingNtd") or "")[:255],
                        manufacturing_ntd_2=str(rit.get("manufacturingNtd2") or "")[:255] or None,
                        manufacturer=str(rit.get("manufacturer") or "")[:255] or None,
                        heat_number=str(rit.get("heatNumber") or "")[:255] or None,
                        batch_number=str(rit.get("batchNumber") or "")[:255] or None,
                        bundle_number=str(rit.get("bundleNumber") or "")[:255] or None,
                        serial_numbers=[str(s) for s in (rit.get("serialNumbers") or []) if s],
                        verdict="rejected" if rit.get("verdict") == "rejected" else "accepted",
                        rejection_reason=str(rit.get("rejectionReason") or "")[:1024] or None,
                        notes=str(rit.get("notes") or "")[:1024] or None,
                        sort_order=int(rit.get("sortOrder") if rit.get("sortOrder") is not None else idx),
                    )
                )
                ic_stats["items"] += 1

            for d_idx, rdoc in enumerate(ract.get("documents") or []):
                if not isinstance(rdoc, dict):
                    continue
                mapped_doc_id = doc_id_remap.get(str(rdoc.get("id") or ""))
                if mapped_doc_id is not None:
                    session.add(
                        IncomingControlActDocLink(
                            id=uuid.uuid4(),
                            act_id=act_id,
                            document_id=mapped_doc_id,
                            sort_order=d_idx,
                            created_at=now,
                        )
                    )

        for rp in ic_data.get("responsiblePersons") or []:
            if not isinstance(rp, dict):
                continue
            fac = _resolve_ic_fac(rp.get("facilityId"))
            if fac is None:
                continue
            session.add(
                IncomingControlResponsiblePerson(
                    id=_safe_uuid(rp.get("id"), f"icresp:{fac.id}:{rp.get('fullName')}"),
                    facility_id=fac.id,
                    organization=str(rp.get("organization") or "")[:255],
                    position=str(rp.get("position") or "")[:255],
                    full_name=str(rp.get("fullName") or "")[:255],
                    role_label=str(rp.get("roleLabel") or "")[:128],
                    created_at=now,
                    updated_at=now,
                )
            )
            ic_stats["responsible_persons"] += 1

        for ct in ic_data.get("commissionTemplates") or []:
            if not isinstance(ct, dict):
                continue
            fac = _resolve_ic_fac(ct.get("facilityId"))
            if fac is None:
                continue
            session.add(
                IncomingControlCommissionTemplate(
                    id=_safe_uuid(ct.get("id"), f"iccomm:{fac.id}:{ct.get('name')}"),
                    facility_id=fac.id,
                    name=str(ct.get("name") or "Комиссия")[:255],
                    is_default=bool(ct.get("isDefault")),
                    members=list(ct.get("members") or []),
                    created_at=now,
                    updated_at=now,
                )
            )
            ic_stats["commissions"] += 1

        hdr_map = ic_data.get("headerDefaultsByFacility")
        if isinstance(hdr_map, dict):
            for raw_fac_id, defs in hdr_map.items():
                if not isinstance(defs, dict):
                    continue
                fac = _resolve_ic_fac(raw_fac_id)
                if fac is None:
                    continue
                key = f"ic_header_defaults:{fac.id}"
                session.add(
                    AppSetting(
                        key=key,
                        value_json={
                            "org_ministry": str(defs.get("orgMinistry") or defs.get("org_ministry") or ""),
                            "org_trust": str(defs.get("orgTrust") or defs.get("org_trust") or ""),
                            "org_smu": str(defs.get("orgSmu") or defs.get("org_smu") or ""),
                            "org_site": str(defs.get("orgSite") or defs.get("org_site") or ""),
                            "construction_project": str(
                                defs.get("constructionProject") or defs.get("construction_project") or ""
                            ),
                            "construction_object": str(
                                defs.get("constructionObject") or defs.get("construction_object") or ""
                            ),
                            "pipeline_binding": str(
                                defs.get("pipelineBinding") or defs.get("pipeline_binding") or ""
                            ),
                        },
                        updated_at=now,
                    )
                )

    # 7. Executive Docs (1:1 per ProjectLine)
    raw_exec_docs = data.get("executiveDocs")
    exec_docs_inserted = 0
    if isinstance(raw_exec_docs, list) and raw_exec_docs:
        all_lines = list((await session.execute(select(ProjectLine))).scalars().all())
        line_by_id = {ln.id: ln for ln in all_lines}
        line_by_uid = {ln.unique_line_id: ln for ln in all_lines}
        seen_line_ids: set[uuid.UUID] = set()
        for red in raw_exec_docs:
            if not isinstance(red, dict):
                continue
            cand_line_id = _safe_uuid(red.get("lineId"), "")
            matched_line = line_by_id.get(cand_line_id) or line_by_uid.get(
                str(red.get("uniqueLineId") or "").strip()
            )
            if matched_line is None or matched_line.id in seen_line_ids:
                continue
            seen_line_ids.add(matched_line.id)
            raw_prio = red.get("priority")
            prio = int(raw_prio) if isinstance(raw_prio, (int, float)) and 1 <= int(raw_prio) <= 99 else None
            raw_status = red.get("idStatus")
            ed_status = (
                ExecutiveDocStatusEnum(raw_status)
                if raw_status in ("IN_WORK", "SIGNED", "DEFECTS", "ARCHIVED")
                else ExecutiveDocStatusEnum.IN_WORK
            )
            pre_s = red.get("preStageStatus") if red.get("preStageStatus") in ("SIGNED", "NOT_SIGNED") else "NOT_SIGNED"
            phys_s = red.get("physicsStatus") if red.get("physicsStatus") in ("ACCEPTED", "NOT_ACCEPTED") else "NOT_ACCEPTED"
            geo_s = red.get("geodesyStatus") if red.get("geodesyStatus") in ("SIGNED", "NOT_SIGNED", "NOT_REQUIRED") else "NOT_SIGNED"
            session.add(
                ExecutiveDoc(
                    id=_safe_uuid(red.get("id"), f"execdoc:{matched_line.id}"),
                    line_id=matched_line.id,
                    priority=prio,
                    id_status=ed_status,
                    work_producer=str(red.get("workProducer") or "")[:255] or None,
                    pto_engineer=str(red.get("ptoEngineer") or "")[:255] or None,
                    pre_stage_status=pre_s,
                    physics_status=phys_s,
                    geodesy_status=geo_s,
                    note_text=str(red.get("noteText") or "") or None,
                    note_updated_at=_parse_datetime_safe(red.get("noteUpdatedAt"))
                    if red.get("noteUpdatedAt")
                    else None,
                    version=max(1, int(red.get("version") or 1)),
                    created_at=now,
                    updated_at=now,
                )
            )
            exec_docs_inserted += 1

    report_dict["incoming_control"] = ic_stats
    report_dict["responsible_foremen"] = {"inserted": foremen_inserted}
    report_dict["test_circuits"] = {"inserted": circuits_inserted}
    report_dict["lab_requests"] = {"inserted": lab_reqs_inserted}
    report_dict["executive_docs"] = {"inserted": exec_docs_inserted}


async def restore_full_backup_to_postgres(
    payload: dict[str, Any],
    session: AsyncSession,
) -> dict[str, Any]:
    """
    Replace operational domain tables in PostgreSQL with a ZAYCHICK_FULL_BACKUP_V1 archive.
    - Prefers lossless `serverDbSnapshot` when present (preserving all 33 domain tables,
      Incoming Control acts/items/scans/persons/commissions/header defaults, LRV batches,
      facility passports, executive docs, test circuits, lab cycle, foremen, welder/WPS docs).
    - Falls back cleanly to legacy JSON restore + supplementary sections for older/offline files.
    """
    fmt = payload.get("backupFormat")
    if fmt is not None and fmt != "ZAYCHICK_FULL_BACKUP_V1":
        raise ValueError(f"Неподдерживаемый формат резервной копии: {fmt}.")

    data = payload.get("data") if isinstance(payload.get("data"), dict) else payload
    if not isinstance(data, dict):
        raise ValueError("Некорректная структура JSON-бэкапа (отсутствует объект data).")

    existing_user_ids = set((await session.execute(select(User.id))).scalars().all())
    existing_station_ids = set((await session.execute(select(WeatherStation.id))).scalars().all())
    existing_audit_ids = set((await session.execute(select(AuditLog.id))).scalars().all())

    await clear_domain_tables_fk_safe(session)

    snapshot = data.get("serverDbSnapshot")
    if isinstance(snapshot, dict):
        return await _restore_from_server_snapshot(
            snapshot,
            session,
            existing_user_ids=existing_user_ids,
            existing_station_ids=existing_station_ids,
            existing_audit_ids=existing_audit_ids,
        )

    # Legacy / offline JSON backup path
    from app.legacy.sqlite_migrator import _restore_legacy_json_via_sqlite

    report_dict = await _restore_legacy_json_via_sqlite(data, session)
    await _restore_supplementary_json_sections(data, session, report_dict)
    await session.flush()
    return report_dict
