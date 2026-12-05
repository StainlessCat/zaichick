from __future__ import annotations

import uuid
from datetime import date, datetime, timezone

from fastapi import APIRouter, Depends, HTTPException, Query, Request, status
from sqlalchemy import and_, or_, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import defer, selectinload

from app.api.deps import (
    get_client_ip,
    get_current_user,
    get_db_session,
    require_dept_access,
)
from app.models.enums import ControlResultEnum, DepartmentEnum, RecordStatusEnum, SystemRoleEnum
from app.models.joint import WeldJoint
from app.models.lab_cycle import (
    LabConclusionDocLinkModel,
    LabConclusionModel,
    LabDocumentModel,
)
from app.models.lab_request import NdtLabRequestModel
from app.models.user import User
from app.schemas.lab_cycle import (
    LabAttachDocumentRequest,
    LabConclusionDocLinkOut,
    LabConclusionOut,
    LabConclusionUpsert,
    LabDocumentOut,
)
from app.services.audit_service import extract_changed_fields, record_audit_log
from app.services.crud_helpers import enforce_optimistic_lock, orm_snapshot
from app.services.event_bus import event_bus
from app.services.lab_conclusions import (
    CANONICAL_LAB_METHODS,
    normalize_method_token,
    sync_detailed_conclusion_to_joint,
)
from app.services.rbac import assert_can_mutate_record

router = APIRouter(prefix="/api/lab/conclusions", tags=["lab-conclusions"])
PIL_DEPTS = (DepartmentEnum.PIL,)
HIGH_STRENGTH_STEEL_TOKENS = ("К60", "K60", "К65", "K65", "X70", "X80", "10Г2ФБЮ")


def _serialize_conclusion(item: LabConclusionModel) -> LabConclusionOut:
    doc_links: list[LabConclusionDocLinkOut] = []
    documents: list[LabDocumentOut] = []
    for link in item.doc_links or []:
        doc_out = LabDocumentOut.model_validate(link.document) if link.document is not None else None
        if doc_out is not None:
            documents.append(doc_out)
        doc_links.append(
            LabConclusionDocLinkOut(
                id=link.id,
                document_id=link.document_id,
                role=link.role,
                sort_order=link.sort_order,
                document=doc_out,
            )
        )
    out = LabConclusionOut.model_validate(item)
    out.documents = documents
    out.doc_links = doc_links
    return out


def _conclusion_load_options():
    return (
        selectinload(LabConclusionModel.doc_links)
        .selectinload(LabConclusionDocLinkModel.document)
        .options(defer(LabDocumentModel.file_bytes))
    )


def _check_prior_vik_ok(joint: WeldJoint, payload: LabConclusionUpsert) -> bool:
    if payload.prior_vik_number and payload.prior_vik_number.strip():
        return True
    concl_map = joint.lab_conclusions if isinstance(joint.lab_conclusions, dict) else {}
    vik_entry = concl_map.get("ВИК") if isinstance(concl_map, dict) else None
    if isinstance(vik_entry, dict) and vik_entry.get("result") == ControlResultEnum.FIT.value:
        return True
    return joint.vik_result == ControlResultEnum.FIT


def _check_cold_hold_ok(joint: WeldJoint, report_date: date) -> tuple[bool, int, int]:
    """
    СТО Газпром 15-1.3-004-2023 п. 7.3.1:
    при температуре окружающего воздуха <= -30 °C физический контроль проводится
    не ранее чем через 48 ч (для сталей >= K60 — 72 ч) после окончания сварки.
    """
    if joint.ambient_temp_c is None or joint.ambient_temp_c > -30.0 or joint.welding_date is None:
        return True, 0, 0
    mats = f"{joint.elem1_material or ''} {joint.elem2_material or ''}".upper()
    req_hours = 72 if any(tok in mats for tok in HIGH_STRENGTH_STEEL_TOKENS) else 48
    elapsed_days = (report_date - joint.welding_date).days
    elapsed_hours = max(0, elapsed_days * 24)
    return elapsed_hours >= req_hours, elapsed_hours, req_hours


@router.get("", response_model=list[LabConclusionOut])
async def list_lab_conclusions(
    facility_id: uuid.UUID | None = Query(default=None),
    joint_id: uuid.UUID | None = Query(default=None),
    request_id: uuid.UUID | None = Query(default=None),
    method: str | None = Query(default=None),
    stage: str | None = Query(default=None),
    result: str | None = Query(default=None),
    report_number: str | None = Query(default=None),
    search: str | None = Query(default=None),
    _: User = Depends(get_current_user),
    session: AsyncSession = Depends(get_db_session),
) -> list[LabConclusionOut]:
    stmt = select(LabConclusionModel).options(_conclusion_load_options())
    if facility_id is not None:
        stmt = stmt.where(LabConclusionModel.facility_id == facility_id)
    if joint_id is not None:
        stmt = stmt.where(LabConclusionModel.joint_id == joint_id)
    if request_id is not None:
        stmt = stmt.where(LabConclusionModel.request_id == request_id)
    if method:
        stmt = stmt.where(LabConclusionModel.method == normalize_method_token(method))
    if stage:
        stmt = stmt.where(LabConclusionModel.stage == stage.strip().lower())
    if result:
        stmt = stmt.where(LabConclusionModel.result == result.strip())
    if report_number:
        stmt = stmt.where(LabConclusionModel.report_number == report_number.strip())
    if search:
        pat = f"%{search.strip()}%"
        stmt = stmt.where(
            or_(
                LabConclusionModel.report_number.ilike(pat),
                LabConclusionModel.conducted_by_name.ilike(pat),
                LabConclusionModel.issued_by_name.ilike(pat),
                LabConclusionModel.otk_code.ilike(pat),
            )
        )

    rows = (
        await session.execute(
            stmt.order_by(
                LabConclusionModel.report_date.desc(),
                LabConclusionModel.created_at.desc(),
            )
        )
    ).scalars().all()
    return [_serialize_conclusion(r) for r in rows]


@router.get("/{conclusion_id}", response_model=LabConclusionOut)
async def get_lab_conclusion(
    conclusion_id: uuid.UUID,
    _: User = Depends(get_current_user),
    session: AsyncSession = Depends(get_db_session),
) -> LabConclusionOut:
    item = (
        await session.execute(
            select(LabConclusionModel)
            .options(_conclusion_load_options())
            .where(LabConclusionModel.id == conclusion_id)
        )
    ).scalar_one_or_none()
    if item is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Заключение ЛНК не найдено.")
    return _serialize_conclusion(item)


@router.put("", response_model=LabConclusionOut)
async def upsert_lab_conclusion(
    payload: LabConclusionUpsert,
    request: Request,
    current_user: User = Depends(require_dept_access(PIL_DEPTS, SystemRoleEnum.OPERATOR)),
    session: AsyncSession = Depends(get_db_session),
) -> LabConclusionOut:
    """
    Create or update a detailed NDT conclusion (1 joint x 1 method x stage x repair_seq).
    Enforces prior-VIK presence, -30 °C cold-hold duration, defect+sketch checks for Ремонт/Вырезать,
    and synchronizes summary values back to WeldJoint and NdtLabRequest.
    """
    method = normalize_method_token(payload.method)
    if method not in CANONICAL_LAB_METHODS:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail=f"Неподдерживаемый метод контроля: «{payload.method}».",
        )

    stage = payload.stage.strip().lower()
    if stage not in ("primary", "repair", "duplicate"):
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Недопустимый этап контроля. Допустимы: primary, repair, duplicate.",
        )

    joint = (
        await session.execute(select(WeldJoint).where(WeldJoint.id == payload.joint_id))
    ).scalar_one_or_none()
    if joint is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Сварной стык не найден.")

    if joint.facility_id is not None and joint.facility_id != payload.facility_id:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Стык принадлежит другому объекту строительства.",
        )

    # Prior-VIK rule for physical NDT methods
    if method != "ВИК" and not payload.bypass_vik_check:
        if not _check_prior_vik_ok(joint, payload):
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail={
                    "code": "PRIOR_VIK_REQUIRED",
                    "message": (
                        f"Перед выполнением {method} требуется подтверждённый ВИК с результатом «Годен» "
                        "или номер предшествующего заключения ВИК (СТО Газпром 15-1.3-004-2023)."
                    ),
                },
            )

    # Cold weather -30 °C hold duration rule
    if method != "ВИК" and not payload.bypass_cold_hold:
        ok_hold, elapsed_h, req_h = _check_cold_hold_ok(joint, payload.report_date)
        if not ok_hold:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail={
                    "code": "COLD_HOLD_VIOLATION",
                    "message": (
                        f"Стык сварен при {joint.ambient_temp_c} °C (≤ -30 °C). "
                        f"Требуемая выдержка до {method}: {req_h} ч (прошло ~{elapsed_h} ч)."
                    ),
                },
            )

    # Mandatory defect coordinates or sketch markers/photo when result is Ремонт / Вырезать
    if payload.result in (ControlResultEnum.REPAIR.value, ControlResultEnum.CUT_OUT.value):
        markers = (payload.sketch_data or {}).get("markers") or []
        photos = (payload.sketch_data or {}).get("photo_doc_ids") or []
        has_defects = len(payload.defects or []) > 0
        has_sketch = len(markers) > 0 or len(photos) > 0
        if not has_defects and not has_sketch:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail={
                    "code": "DEFECT_AND_SKETCH_REQUIRED",
                    "message": (
                        f"Для заключения «{payload.result}» необходимо указать дефекты "
                        "или отметить зоны дефектов на эскизе развёртки / приложить скан эскиза."
                    ),
                },
            )

    existing = (
        await session.execute(
            select(LabConclusionModel)
            .options(_conclusion_load_options())
            .where(
                and_(
                    LabConclusionModel.joint_id == payload.joint_id,
                    LabConclusionModel.method == method,
                    LabConclusionModel.stage == stage,
                    LabConclusionModel.repair_seq == payload.repair_seq,
                )
            )
        )
    ).scalar_one_or_none()

    now = datetime.now(timezone.utc)
    if existing is None:
        concl = LabConclusionModel(
            id=uuid.uuid4(),
            facility_id=payload.facility_id,
            joint_id=payload.joint_id,
            request_id=payload.request_id,
            method=method,
            stage=stage,
            repair_seq=payload.repair_seq,
            report_number=payload.report_number.strip(),
            report_date=payload.report_date,
            result=payload.result.strip(),
            is_dno=payload.is_dno,
            quality_level=payload.quality_level.strip() or "А",
            control_volume_pct=payload.control_volume_pct,
            otk_card_id=payload.otk_card_id,
            otk_code=payload.otk_code.strip() if payload.otk_code else None,
            prior_vik_number=payload.prior_vik_number.strip() if payload.prior_vik_number else None,
            prior_vik_date=payload.prior_vik_date,
            conducted_by_id=payload.conducted_by_id,
            conducted_by_name=payload.conducted_by_name.strip(),
            conducted_by_level=payload.conducted_by_level.strip(),
            conducted_by_cert=payload.conducted_by_cert.strip(),
            issued_by_id=payload.issued_by_id,
            issued_by_name=payload.issued_by_name.strip(),
            issued_by_level=payload.issued_by_level.strip(),
            issued_by_cert=payload.issued_by_cert.strip(),
            equipment_snapshot=dict(payload.equipment_snapshot or {}),
            method_params=dict(payload.method_params or {}),
            defects=list(payload.defects or []),
            sketch_data=dict(payload.sketch_data or {}),
            notes=payload.notes.strip() if payload.notes else None,
            record_status=RecordStatusEnum.DRAFT,
            created_by_id=current_user.id,
            version=1,
            created_at=now,
            updated_at=now,
        )
        session.add(concl)
        await session.flush()
        action = "CREATE"
        old_snap = None
    else:
        assert_can_mutate_record(
            user=current_user,
            record=existing,
            allowed_departments=PIL_DEPTS,
            operation="update",
        )
        if payload.version is not None:
            enforce_optimistic_lock(
                entity_type="lab_conclusion",
                entity_obj=existing,
                expected_version=payload.version,
                patch_data=payload.model_dump(exclude_unset=True),
                schema_cls=LabConclusionOut,
            )
        old_snap = orm_snapshot(existing)
        existing.request_id = payload.request_id
        existing.report_number = payload.report_number.strip()
        existing.report_date = payload.report_date
        existing.result = payload.result.strip()
        existing.is_dno = payload.is_dno
        existing.quality_level = payload.quality_level.strip() or "А"
        existing.control_volume_pct = payload.control_volume_pct
        existing.otk_card_id = payload.otk_card_id
        existing.otk_code = payload.otk_code.strip() if payload.otk_code else None
        existing.prior_vik_number = payload.prior_vik_number.strip() if payload.prior_vik_number else None
        existing.prior_vik_date = payload.prior_vik_date
        existing.conducted_by_id = payload.conducted_by_id
        existing.conducted_by_name = payload.conducted_by_name.strip()
        existing.conducted_by_level = payload.conducted_by_level.strip()
        existing.conducted_by_cert = payload.conducted_by_cert.strip()
        existing.issued_by_id = payload.issued_by_id
        existing.issued_by_name = payload.issued_by_name.strip()
        existing.issued_by_level = payload.issued_by_level.strip()
        existing.issued_by_cert = payload.issued_by_cert.strip()
        existing.equipment_snapshot = dict(payload.equipment_snapshot or {})
        existing.method_params = dict(payload.method_params or {})
        existing.defects = list(payload.defects or [])
        existing.sketch_data = dict(payload.sketch_data or {})
        existing.notes = payload.notes.strip() if payload.notes else None
        existing.version += 1
        existing.updated_at = now
        concl = existing
        action = "UPDATE"
        await session.flush()

    # Sync attached documents if provided
    if payload.attached_docs:
        existing_links = {
            link.document_id: link
            for link in (
                await session.execute(
                    select(LabConclusionDocLinkModel).where(
                        LabConclusionDocLinkModel.conclusion_id == concl.id
                    )
                )
            ).scalars().all()
        }
        for idx, doc_req in enumerate(payload.attached_docs):
            if doc_req.document_id not in existing_links:
                doc_exists = (
                    await session.execute(
                        select(LabDocumentModel.id).where(LabDocumentModel.id == doc_req.document_id)
                    )
                ).scalar_one_or_none()
                if doc_exists is not None:
                    session.add(
                        LabConclusionDocLinkModel(
                            id=uuid.uuid4(),
                            conclusion_id=concl.id,
                            document_id=doc_req.document_id,
                            role=doc_req.role.strip().upper() or "SIGNED_SCAN",
                            sort_order=idx,
                        )
                    )
        await session.flush()

    # Synchronize detailed conclusion back into WeldJoint flat fields + lab_conclusions JSONB
    sync_detailed_conclusion_to_joint(joint, concl)
    joint.version += 1
    joint.updated_at = now
    joint.updated_by = current_user.full_name or current_user.login
    joint.updated_by_id = current_user.id

    # Move associated request from 'Подана ПТО' -> 'В работе ЛНК' when first conclusion saved
    if payload.request_id is not None:
        lab_req = (
            await session.execute(
                select(NdtLabRequestModel).where(NdtLabRequestModel.id == payload.request_id)
            )
        ).scalar_one_or_none()
        if lab_req is not None and lab_req.status in ("Подана ПТО", "Новая"):
            lab_req.status = "В работе ЛНК"
            lab_req.accepted_at = lab_req.accepted_at or now
            lab_req.accepted_by = lab_req.accepted_by or (current_user.full_name or current_user.login)
            lab_req.version += 1
            lab_req.updated_at = now

    await session.flush()
    reloaded = (
        await session.execute(
            select(LabConclusionModel)
            .options(_conclusion_load_options())
            .where(LabConclusionModel.id == concl.id)
        )
    ).scalar_one()

    if action == "CREATE":
        await record_audit_log(
            session,
            user=current_user,
            entity_type="lab_conclusion",
            entity_id=reloaded.id,
            action="CREATE",
            new_data=orm_snapshot(reloaded),
            ip_address=get_client_ip(request),
            unique_line_id=joint.unique_line_id,
            rd_code=joint.rd_code,
            summary=f"Оформлено заключение {reloaded.method} №{reloaded.report_number} на стык {joint.joint_number}",
        )
    else:
        diff_old, diff_new = extract_changed_fields(old_snap or {}, orm_snapshot(reloaded))
        if diff_old or diff_new:
            await record_audit_log(
                session,
                user=current_user,
                entity_type="lab_conclusion",
                entity_id=reloaded.id,
                action="UPDATE",
                old_data=diff_old,
                new_data=diff_new,
                ip_address=get_client_ip(request),
                unique_line_id=joint.unique_line_id,
                rd_code=joint.rd_code,
                summary=f"Обновлено заключение {reloaded.method} №{reloaded.report_number} на стык {joint.joint_number}",
            )

    out = _serialize_conclusion(reloaded)
    await event_bus.emit_delta(
        session,
        event="lab_conclusion.updated",
        entity_type="lab_conclusion",
        entity_id=str(reloaded.id),
        version=reloaded.version,
        updated_by=current_user.full_name or current_user.login,
        data=out.model_dump(mode="json"),
    )
    return out


@router.post("/{conclusion_id}/documents", status_code=status.HTTP_204_NO_CONTENT)
async def attach_doc_to_conclusion(
    conclusion_id: uuid.UUID,
    payload: LabAttachDocumentRequest,
    current_user: User = Depends(require_dept_access(PIL_DEPTS, SystemRoleEnum.OPERATOR)),
    session: AsyncSession = Depends(get_db_session),
) -> None:
    concl = (
        await session.execute(select(LabConclusionModel).where(LabConclusionModel.id == conclusion_id))
    ).scalar_one_or_none()
    if concl is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Заключение ЛНК не найдено.")
    assert_can_mutate_record(
        user=current_user,
        record=concl,
        allowed_departments=PIL_DEPTS,
        operation="update",
    )
    doc_exists = (
        await session.execute(select(LabDocumentModel.id).where(LabDocumentModel.id == payload.document_id))
    ).scalar_one_or_none()
    if doc_exists is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Документ ЛНК не найден.")

    existing = (
        await session.execute(
            select(LabConclusionDocLinkModel.id).where(
                and_(
                    LabConclusionDocLinkModel.conclusion_id == conclusion_id,
                    LabConclusionDocLinkModel.document_id == payload.document_id,
                )
            )
        )
    ).scalar_one_or_none()
    if existing is None:
        session.add(
            LabConclusionDocLinkModel(
                id=uuid.uuid4(),
                conclusion_id=conclusion_id,
                document_id=payload.document_id,
                role=payload.role.strip().upper() or "SIGNED_SCAN",
                sort_order=0,
            )
        )
        await session.flush()


@router.delete("/{conclusion_id}/documents/{doc_id}", status_code=status.HTTP_204_NO_CONTENT)
async def detach_doc_from_conclusion(
    conclusion_id: uuid.UUID,
    doc_id: uuid.UUID,
    current_user: User = Depends(require_dept_access(PIL_DEPTS, SystemRoleEnum.OPERATOR)),
    session: AsyncSession = Depends(get_db_session),
) -> None:
    concl = (
        await session.execute(select(LabConclusionModel).where(LabConclusionModel.id == conclusion_id))
    ).scalar_one_or_none()
    if concl is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Заключение ЛНК не найдено.")
    assert_can_mutate_record(
        user=current_user,
        record=concl,
        allowed_departments=PIL_DEPTS,
        operation="update",
    )
    link = (
        await session.execute(
            select(LabConclusionDocLinkModel).where(
                and_(
                    LabConclusionDocLinkModel.conclusion_id == conclusion_id,
                    LabConclusionDocLinkModel.document_id == doc_id,
                )
            )
        )
    ).scalar_one_or_none()
    if link is not None:
        await session.delete(link)
        await session.flush()


@router.delete("/{conclusion_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_lab_conclusion(
    conclusion_id: uuid.UUID,
    request: Request,
    current_user: User = Depends(require_dept_access(PIL_DEPTS, SystemRoleEnum.OPERATOR)),
    session: AsyncSession = Depends(get_db_session),
) -> None:
    concl = (
        await session.execute(select(LabConclusionModel).where(LabConclusionModel.id == conclusion_id))
    ).scalar_one_or_none()
    if concl is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Заключение ЛНК не найдено.")
    assert_can_mutate_record(
        user=current_user,
        record=concl,
        allowed_departments=PIL_DEPTS,
        operation="delete",
    )
    old_snap = orm_snapshot(concl)
    rep_num = concl.report_number
    method = concl.method
    await session.delete(concl)
    await session.flush()
    await record_audit_log(
        session,
        user=current_user,
        entity_type="lab_conclusion",
        entity_id=conclusion_id,
        action="DELETE",
        old_data=old_snap,
        ip_address=get_client_ip(request),
        summary=f"Удалено заключение {method} №{rep_num}",
    )
    await event_bus.emit_delta(
        session,
        event="lab_conclusion.deleted",
        entity_type="lab_conclusion",
        entity_id=str(conclusion_id),
        version=1,
        updated_by=current_user.full_name or current_user.login,
        data={"deleted": True},
    )
