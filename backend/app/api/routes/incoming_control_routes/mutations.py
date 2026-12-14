from __future__ import annotations

import uuid
from datetime import datetime, timezone

from fastapi import Depends, HTTPException, Request, status
from sqlalchemy import and_, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import (
    get_client_ip,
    get_db_session,
    require_dept_access,
)
from app.models.enums import RecordStatusEnum, SystemRoleEnum
from app.models.incoming_control import (
    IncomingControlAct,
    IncomingControlActDocLink,
    IncomingControlDocument,
)
from app.models.user import User
from app.schemas.auth import RecordStatusChangeRequest
from app.schemas.incoming_control import (
    IncomingControlActCreate,
    IncomingControlActOut,
    IncomingControlActUpdate,
)
from app.services.audit_service import extract_changed_fields, record_audit_log
from app.services.crud_helpers import (
    enforce_optimistic_lock,
    raise_duplicate_error,
)
from app.services.event_bus import event_bus
from app.services.incoming_control_sync import (
    sync_act_to_lrv_and_welding_materials,
)
from app.services.rbac import (
    assert_can_mutate_record,
    assert_can_transition_record_status,
)


from .common import (
    IC_ALLOWED_DEPTS,
    _build_act_item_orm,
    _emit_touched_lrvs,
    _load_act_with_relations,
    _serialize_act_out,
    router,
)


@router.post("/acts", response_model=IncomingControlActOut, status_code=status.HTTP_201_CREATED)
async def create_incoming_control_act(
    payload: IncomingControlActCreate,
    request: Request,
    current_user: User = Depends(require_dept_access(IC_ALLOWED_DEPTS, SystemRoleEnum.OPERATOR)),
    session: AsyncSession = Depends(get_db_session),
) -> IncomingControlActOut:
    assert_can_mutate_record(
        user=current_user,
        record=None,
        allowed_departments=IC_ALLOWED_DEPTS,
        operation="create",
        is_directory=False,
    )

    clean_number = payload.act_number.strip()
    duplicate = (
        await session.execute(
            select(IncomingControlAct.id).where(
                and_(
                    IncomingControlAct.facility_id == payload.facility_id,
                    IncomingControlAct.act_number == clean_number,
                )
            )
        )
    ).scalar_one_or_none()
    if duplicate is not None:
        raise_duplicate_error(
            "DUPLICATE_IC_ACT_NUMBER",
            f"Акт входного контроля № {clean_number} уже зарегистрирован по выбранному объекту.",
        )

    now = datetime.now(timezone.utc)
    initial_status = (
        RecordStatusEnum.VERIFIED if payload.conduct_immediately else RecordStatusEnum.DRAFT
    )

    act = IncomingControlAct(
        id=uuid.uuid4(),
        facility_id=payload.facility_id,
        object_name=payload.object_name.strip(),
        act_number=clean_number,
        act_date=payload.act_date,
        form_type=payload.form_type,
        inspection_type=payload.inspection_type.strip(),
        rd_code=payload.rd_code.strip() if payload.rd_code else None,
        org_ministry=payload.org_ministry.strip() if payload.org_ministry else None,
        org_trust=payload.org_trust.strip() if payload.org_trust else None,
        org_smu=payload.org_smu.strip() if payload.org_smu else None,
        org_site=payload.org_site.strip() if payload.org_site else None,
        construction_project=payload.construction_project.strip()
        if payload.construction_project
        else None,
        construction_object=payload.construction_object.strip()
        if payload.construction_object
        else None,
        pipeline_binding=payload.pipeline_binding.strip() if payload.pipeline_binding else None,
        supporting_docs=[d.model_dump(mode="json") for d in payload.supporting_docs],
        supplier_name=payload.supplier_name.strip() if payload.supplier_name else None,
        contract_or_waybill=payload.contract_or_waybill.strip() if payload.contract_or_waybill else None,
        otk_codes=payload.otk_codes.strip() if payload.otk_codes else None,
        rd_spec_ref=payload.rd_spec_ref.strip() if payload.rd_spec_ref else None,
        commission_members=[m.model_dump(mode="json") for m in payload.commission_members],
        conclusion_text=payload.conclusion_text.strip() if payload.conclusion_text else None,
        notes=payload.notes.strip() if payload.notes else None,
        record_status=initial_status,
        created_by_id=current_user.id,
        created_by_name=current_user.full_name or current_user.login,
        version=1,
        created_at=now,
        updated_at=now,
    )
    session.add(act)
    await session.flush()

    for idx, item_in in enumerate(payload.items):
        session.add(_build_act_item_orm(act.id, item_in, idx))

    for idx, doc_id in enumerate(dict.fromkeys(payload.document_ids)):
        exists_doc = (
            await session.execute(
                select(IncomingControlDocument.id).where(IncomingControlDocument.id == doc_id)
            )
        ).scalar_one_or_none()
        if exists_doc is not None:
            session.add(
                IncomingControlActDocLink(
                    id=uuid.uuid4(),
                    act_id=act.id,
                    document_id=doc_id,
                    sort_order=idx,
                    created_at=now,
                )
            )

    await session.flush()
    loaded = await _load_act_with_relations(session, act.id)
    assert loaded is not None

    touched_lrvs = await sync_act_to_lrv_and_welding_materials(session, loaded)
    await session.flush()

    out = await _serialize_act_out(session, loaded)
    snapshot = out.model_dump(mode="json")
    await record_audit_log(
        session,
        action="CREATE",
        entity_type="incoming_control_act",
        entity_id=str(loaded.id),
        user=current_user,
        new_data=snapshot,
        ip_address=get_client_ip(request),
        summary=f"Оформлен акт ВК № {loaded.act_number} от {loaded.act_date.isoformat()} ({len(loaded.items)} поз.)",
    )
    await event_bus.emit_delta(
        session,
        event="incoming_control.act.created",
        entity_type="incoming_control_act",
        entity_id=loaded.id,
        version=loaded.version,
        updated_by=current_user.login,
        data=snapshot,
    )
    await _emit_touched_lrvs(session, touched_lrvs, current_user.login)
    return out


@router.patch("/acts/{act_id}", response_model=IncomingControlActOut)
async def update_incoming_control_act(
    act_id: uuid.UUID,
    payload: IncomingControlActUpdate,
    request: Request,
    current_user: User = Depends(require_dept_access(IC_ALLOWED_DEPTS, SystemRoleEnum.OPERATOR)),
    session: AsyncSession = Depends(get_db_session),
) -> IncomingControlActOut:
    act = await _load_act_with_relations(session, act_id)
    if act is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Акт входного контроля не найден."
        )

    assert_can_mutate_record(
        user=current_user,
        record=act,
        allowed_departments=IC_ALLOWED_DEPTS,
        operation="update",
        is_directory=False,
    )

    patch_data = payload.model_dump(exclude_unset=True)
    enforce_optimistic_lock(
        entity_type="incoming_control_act",
        entity_obj=act,
        expected_version=payload.version,
        patch_data=patch_data,
        schema_cls=IncomingControlActOut,
    )

    old_snap = (await _serialize_act_out(session, act)).model_dump(mode="json")

    next_facility_id = payload.facility_id or act.facility_id
    next_number = payload.act_number.strip() if payload.act_number is not None else act.act_number
    if next_facility_id != act.facility_id or next_number != act.act_number:
        duplicate = (
            await session.execute(
                select(IncomingControlAct.id).where(
                    and_(
                        IncomingControlAct.id != act.id,
                        IncomingControlAct.facility_id == next_facility_id,
                        IncomingControlAct.act_number == next_number,
                    )
                )
            )
        ).scalar_one_or_none()
        if duplicate is not None:
            raise_duplicate_error(
                "DUPLICATE_IC_ACT_NUMBER",
                f"Акт входного контроля № {next_number} уже зарегистрирован по выбранному объекту.",
            )

    if payload.facility_id is not None:
        act.facility_id = payload.facility_id
    if payload.object_name is not None:
        act.object_name = payload.object_name.strip()
    if payload.act_number is not None:
        act.act_number = next_number
    if payload.act_date is not None:
        act.act_date = payload.act_date
    if payload.form_type is not None:
        act.form_type = payload.form_type
    if payload.inspection_type is not None:
        act.inspection_type = payload.inspection_type.strip()
    if "rd_code" in patch_data:
        act.rd_code = payload.rd_code.strip() if payload.rd_code else None
    if "org_ministry" in patch_data:
        act.org_ministry = payload.org_ministry.strip() if payload.org_ministry else None
    if "org_trust" in patch_data:
        act.org_trust = payload.org_trust.strip() if payload.org_trust else None
    if "org_smu" in patch_data:
        act.org_smu = payload.org_smu.strip() if payload.org_smu else None
    if "org_site" in patch_data:
        act.org_site = payload.org_site.strip() if payload.org_site else None
    if "construction_project" in patch_data:
        act.construction_project = (
            payload.construction_project.strip() if payload.construction_project else None
        )
    if "construction_object" in patch_data:
        act.construction_object = (
            payload.construction_object.strip() if payload.construction_object else None
        )
    if "pipeline_binding" in patch_data:
        act.pipeline_binding = (
            payload.pipeline_binding.strip() if payload.pipeline_binding else None
        )
    if payload.supporting_docs is not None:
        act.supporting_docs = [d.model_dump(mode="json") for d in payload.supporting_docs]
    if "supplier_name" in patch_data:
        act.supplier_name = payload.supplier_name.strip() if payload.supplier_name else None
    if "contract_or_waybill" in patch_data:
        act.contract_or_waybill = (
            payload.contract_or_waybill.strip() if payload.contract_or_waybill else None
        )
    if "otk_codes" in patch_data:
        act.otk_codes = payload.otk_codes.strip() if payload.otk_codes else None
    if "rd_spec_ref" in patch_data:
        act.rd_spec_ref = payload.rd_spec_ref.strip() if payload.rd_spec_ref else None
    if payload.commission_members is not None:
        act.commission_members = [m.model_dump(mode="json") for m in payload.commission_members]
    if "conclusion_text" in patch_data:
        act.conclusion_text = payload.conclusion_text.strip() if payload.conclusion_text else None
    if "notes" in patch_data:
        act.notes = payload.notes.strip() if payload.notes else None

    if payload.items is not None:
        for old_item in list(act.items):
            await session.delete(old_item)
        await session.flush()
        for idx, item_in in enumerate(payload.items):
            session.add(_build_act_item_orm(act.id, item_in, idx))

    if payload.document_ids is not None:
        for old_link in list(act.doc_links):
            await session.delete(old_link)
        await session.flush()
        now_link = datetime.now(timezone.utc)
        for idx, doc_id in enumerate(dict.fromkeys(payload.document_ids)):
            exists_doc = (
                await session.execute(
                    select(IncomingControlDocument.id).where(IncomingControlDocument.id == doc_id)
                )
            ).scalar_one_or_none()
            if exists_doc is not None:
                session.add(
                    IncomingControlActDocLink(
                        id=uuid.uuid4(),
                        act_id=act.id,
                        document_id=doc_id,
                        sort_order=idx,
                        created_at=now_link,
                    )
                )

    act.version += 1
    act.updated_at = datetime.now(timezone.utc)
    await session.flush()

    session.expire(act, ["items", "doc_links"])
    reloaded = await _load_act_with_relations(session, act.id)
    assert reloaded is not None

    touched_lrvs = await sync_act_to_lrv_and_welding_materials(session, reloaded)
    await session.flush()

    out = await _serialize_act_out(session, reloaded)
    new_snap = out.model_dump(mode="json")
    old_diff, new_diff = extract_changed_fields(old_snap, new_snap)
    await record_audit_log(
        session,
        action="UPDATE",
        entity_type="incoming_control_act",
        entity_id=str(reloaded.id),
        user=current_user,
        old_data=old_diff,
        new_data=new_diff,
        ip_address=get_client_ip(request),
        summary=f"Обновлён акт ВК № {reloaded.act_number} (v{reloaded.version})",
    )
    await event_bus.emit_delta(
        session,
        event="incoming_control.act.updated",
        entity_type="incoming_control_act",
        entity_id=reloaded.id,
        version=reloaded.version,
        updated_by=current_user.login,
        data=new_snap,
    )
    await _emit_touched_lrvs(session, touched_lrvs, current_user.login)
    return out


@router.patch("/acts/{act_id}/status", response_model=IncomingControlActOut)
async def change_incoming_control_act_status(
    act_id: uuid.UUID,
    payload: RecordStatusChangeRequest,
    request: Request,
    current_user: User = Depends(require_dept_access(IC_ALLOWED_DEPTS, SystemRoleEnum.OPERATOR)),
    session: AsyncSession = Depends(get_db_session),
) -> IncomingControlActOut:
    act = await _load_act_with_relations(session, act_id)
    if act is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Акт входного контроля не найден."
        )

    # Allow VK/OMTO OPERATOR to conduct (DRAFT -> VERIFIED); LOCKED transitions follow strict RBAC
    if not (
        act.record_status == RecordStatusEnum.DRAFT
        and payload.record_status == RecordStatusEnum.VERIFIED
        and current_user.role == SystemRoleEnum.OPERATOR
        and current_user.department in IC_ALLOWED_DEPTS
    ):
        assert_can_transition_record_status(
            user=current_user,
            record=act,
            target_status=payload.record_status,
            allowed_departments=IC_ALLOWED_DEPTS,
            reason=payload.reason,
        )

    if payload.version is not None:
        enforce_optimistic_lock(
            entity_type="incoming_control_act",
            entity_obj=act,
            expected_version=payload.version,
            patch_data={"record_status": payload.record_status.value},
            schema_cls=IncomingControlActOut,
        )

    old_status = act.record_status.value
    is_unlock = (
        act.record_status == RecordStatusEnum.LOCKED
        and payload.record_status != RecordStatusEnum.LOCKED
    )
    act.record_status = payload.record_status
    act.version += 1
    act.updated_at = datetime.now(timezone.utc)
    await session.flush()

    touched_lrvs = await sync_act_to_lrv_and_welding_materials(session, act)
    await session.flush()

    out = await _serialize_act_out(session, act)
    new_snap = out.model_dump(mode="json")
    await record_audit_log(
        session,
        action="RECORD_UNLOCKED" if is_unlock else "RECORD_STATUS_CHANGED",
        entity_type="incoming_control_act",
        entity_id=str(act.id),
        user=current_user,
        old_data={"record_status": old_status},
        new_data={
            "record_status": act.record_status.value,
            **(
                {"reason": payload.reason.strip()}
                if payload.reason and payload.reason.strip()
                else {}
            ),
        },
        ip_address=get_client_ip(request),
        summary=f"Статус акта ВК № {act.act_number}: {old_status} -> {act.record_status.value}",
    )
    await event_bus.emit_delta(
        session,
        event="incoming_control.act.updated",
        entity_type="incoming_control_act",
        entity_id=act.id,
        version=act.version,
        updated_by=current_user.login,
        data=new_snap,
    )
    await _emit_touched_lrvs(session, touched_lrvs, current_user.login)
    return out


@router.delete("/acts/{act_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_incoming_control_act(
    act_id: uuid.UUID,
    request: Request,
    current_user: User = Depends(require_dept_access(IC_ALLOWED_DEPTS, SystemRoleEnum.OPERATOR)),
    session: AsyncSession = Depends(get_db_session),
) -> None:
    act = await _load_act_with_relations(session, act_id)
    if act is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Акт входного контроля не найден."
        )

    assert_can_mutate_record(
        user=current_user,
        record=act,
        allowed_departments=IC_ALLOWED_DEPTS,
        operation="delete",
        is_directory=False,
    )

    old_snap = (await _serialize_act_out(session, act)).model_dump(mode="json")
    touched_lrvs = await sync_act_to_lrv_and_welding_materials(session, act, remove_only=True)
    act_num = act.act_number
    act_ver = act.version
    await session.delete(act)
    await session.flush()

    await record_audit_log(
        session,
        action="DELETE",
        entity_type="incoming_control_act",
        entity_id=str(act_id),
        user=current_user,
        old_data=old_snap,
        ip_address=get_client_ip(request),
        summary=f"Удалён акт ВК № {act_num}",
    )
    await event_bus.emit_delta(
        session,
        event="incoming_control.act.deleted",
        entity_type="incoming_control_act",
        entity_id=act_id,
        version=act_ver,
        updated_by=current_user.login,
        data={"id": str(act_id)},
    )
    await _emit_touched_lrvs(session, touched_lrvs, current_user.login)
