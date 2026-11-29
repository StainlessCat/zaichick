from __future__ import annotations

import uuid
from datetime import date, datetime, timezone
from types import SimpleNamespace
from typing import Any

from fastapi import APIRouter, Depends, HTTPException, Query, Request, status
from sqlalchemy import func, or_, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.api.deps import (
    get_client_ip,
    get_current_user,
    get_db_session,
    require_dept_access,
)
from app.models.enums import ControlResultEnum, DepartmentEnum, RecordStatusEnum, SystemRoleEnum
from app.models.joint import WeldJoint
from app.models.line import ProjectLine
from app.models.lrv import LrvItem
from app.models.user import User
from app.models.welding_tech import TechCard, Welder, WeldingMaterial
from app.schemas.auth import RecordStatusChangeRequest
from app.schemas.domain import (
    JointValidationResultOut,
    PaginatedResponse,
    ValidationIssueOut,
    WeldJointBulkUpdateRequest,
    WeldJointCreate,
    WeldJointOut,
    WeldJointUpdate,
    WeldJointValidateRequest,
)
from app.services.audit_service import extract_changed_fields, record_audit_log
from app.services.crud_helpers import (
    apply_patch_fields,
    enforce_optimistic_lock,
    issue_to_dict,
    orm_snapshot,
    raise_domain_validation_error,
    raise_duplicate_error,
)
from app.services.domain_validation import (
    JointValidationSummary,
    build_unique_line_id,
    validate_weld_joint_comprehensive,
)
from app.services.event_bus import event_bus, publish_domain_event
from app.services.lab_conclusions import sync_lab_conclusions_to_joint_patch
from app.services.pipe_calc import calculate_equivalent_dia_inch, mm_to_inch_diameter
from app.services.rbac import (
    assert_can_mutate_record,
    assert_can_transition_record_status,
    find_forbidden_joint_fields,
)
from app.services.test_circuit_service import (
    CIRCUIT_ALLOWED_DEPTS,
    validate_and_sync_joint_circuit_change,
)
from app.models.test_circuit import TestCircuit


from .context import (  # noqa: F401
    JOINT_CREATE_DELETE_DEPTS,
    JOINT_EDIT_DEPTS,
    JOINT_STATUS_DEPTS,
    _CIRCUIT_METRIC_AFFECTING_FIELDS,
    _apply_joint_patch_and_validate,
    _build_joint_orm,
    _check_duplicate_joint_number,
    _find_matching_line,
    _load_validation_context,
    _make_candidate_namespace,
    _run_validation_for_joint,
    _to_joint_out,
    router,
)


@router.patch("/{joint_id}", response_model=WeldJointOut)
async def update_joint(
    joint_id: uuid.UUID,
    payload: WeldJointUpdate,
    request: Request,
    current_user: User = Depends(require_dept_access(JOINT_EDIT_DEPTS, SystemRoleEnum.OPERATOR)),
    session: AsyncSession = Depends(get_db_session),
) -> WeldJointOut:
    joint = (await session.execute(select(WeldJoint).where(WeldJoint.id == joint_id))).scalar_one_or_none()
    if joint is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Стык не найден.")

    patch_data = payload.model_dump(exclude_unset=True)
    sync_lab_conclusions_to_joint_patch(patch_data)
    affected_circuits: set[uuid.UUID] = set()
    if "test_circuit_id" in patch_data:
        synced_contour, circuit_ids = await validate_and_sync_joint_circuit_change(
            session,
            joint=joint,
            new_circuit_id=patch_data["test_circuit_id"],
            user=current_user,
        )
        affected_circuits.update(circuit_ids)
        if synced_contour is not None and "contour" not in patch_data:
            patch_data["contour"] = synced_contour
    elif joint.test_circuit_id is not None and (
        set(patch_data.keys()) & _CIRCUIT_METRIC_AFFECTING_FIELDS
    ):
        affected_circuits.add(joint.test_circuit_id)

    candidate_preview = _make_candidate_namespace(joint, patch_data)
    ctx = await _load_validation_context(session, target_joints=[joint, candidate_preview])
    old_snap, summary = _apply_joint_patch_and_validate(
        joint=joint,
        patch_data=patch_data,
        expected_version=payload.version,
        user=current_user,
        ctx=ctx,
    )
    await session.flush()

    new_snap = orm_snapshot(joint, WeldJointOut)
    old_diff, new_diff = extract_changed_fields(old_snap, new_snap)
    await record_audit_log(
        session,
        action="UPDATE",
        entity_type="weld_joint",
        entity_id=str(joint.id),
        user=current_user,
        old_data=old_diff,
        new_data=new_diff,
        ip_address=get_client_ip(request),
        joint_number=joint.joint_number,
        unique_line_id=joint.unique_line_id,
        rd_code=joint.rd_code,
        summary=f"Обновлён стык № {joint.joint_number} (v{joint.version})",
    )
    await event_bus.emit_delta(
        session,
        event="joint.updated",
        entity_type="weld_joint",
        entity_id=joint.id,
        version=joint.version,
        updated_by=current_user.login,
        data=new_snap,
    )
    for cid in affected_circuits:
        await publish_domain_event(
            session,
            event="circuit_updated",
            entity_type="test_circuit",
            entity_id=cid,
            updated_by=current_user.login,
            data={"action": "joint_updated", "circuit_id": str(cid)},
        )
    return _to_joint_out(joint, summary)


@router.post("/bulk-update", response_model=list[WeldJointOut])
async def bulk_update_joints(
    payload: WeldJointBulkUpdateRequest,
    request: Request,
    current_user: User = Depends(require_dept_access(JOINT_EDIT_DEPTS, SystemRoleEnum.OPERATOR)),
    session: AsyncSession = Depends(get_db_session),
) -> list[WeldJointOut]:
    req_ids = [item.id for item in payload.items]
    existing_targets = (
        list(
            (await session.execute(select(WeldJoint).where(WeldJoint.id.in_(req_ids))))
            .scalars()
            .all()
        )
        if req_ids
        else []
    )
    target_map: dict[uuid.UUID, WeldJoint] = {j.id: j for j in existing_targets}
    target_and_candidates: list[Any] = list(existing_targets)
    for item in payload.items:
        joint = target_map.get(item.id)
        if joint is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail=f"Стык {item.id} не найден.",
            )
        p_data = item.model_dump(exclude_unset=True)
        p_data.pop("id", None)
        target_and_candidates.append(_make_candidate_namespace(joint, p_data))

    ctx = await _load_validation_context(
        session,
        target_joints=target_and_candidates,
        extra_joint_ids=req_ids,
    )
    joints_by_id: dict[uuid.UUID, WeldJoint] = {j.id: j for j in ctx["all_joints"]}
    joints_by_id.update(target_map)
    updated_results: list[tuple[WeldJoint, dict[str, Any], JointValidationSummary]] = []
    bulk_affected_circuits: set[uuid.UUID] = set()

    for item in payload.items:
        joint = joints_by_id.get(item.id)
        if joint is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail=f"Стык {item.id} не найден.",
            )
        patch_data = item.model_dump(exclude_unset=True)
        patch_data.pop("id", None)
        if "test_circuit_id" in patch_data:
            synced_contour, circuit_ids = await validate_and_sync_joint_circuit_change(
                session,
                joint=joint,
                new_circuit_id=patch_data["test_circuit_id"],
                user=current_user,
            )
            bulk_affected_circuits.update(circuit_ids)
            if synced_contour is not None and "contour" not in patch_data:
                patch_data["contour"] = synced_contour
        elif joint.test_circuit_id is not None and (
            set(patch_data.keys()) & _CIRCUIT_METRIC_AFFECTING_FIELDS
        ):
            bulk_affected_circuits.add(joint.test_circuit_id)

        old_snap, summary = _apply_joint_patch_and_validate(
            joint=joint,
            patch_data=patch_data,
            expected_version=item.version,
            user=current_user,
            ctx=ctx,
        )
        updated_results.append((joint, old_snap, summary))

    await session.flush()

    out_items: list[WeldJointOut] = []
    client_ip = get_client_ip(request)
    for joint, old_snap, summary in updated_results:
        new_snap = orm_snapshot(joint, WeldJointOut)
        old_diff, new_diff = extract_changed_fields(old_snap, new_snap)
        await record_audit_log(
            session,
            action="UPDATE",
            entity_type="weld_joint",
            entity_id=str(joint.id),
            user=current_user,
            old_data=old_diff,
            new_data=new_diff,
            ip_address=client_ip,
            joint_number=joint.joint_number,
            unique_line_id=joint.unique_line_id,
            rd_code=joint.rd_code,
            summary=f"Массовое обновление стыка № {joint.joint_number} (v{joint.version})",
        )
        await event_bus.emit_delta(
            session,
            event="joint.updated",
            entity_type="weld_joint",
            entity_id=joint.id,
            version=joint.version,
            updated_by=current_user.login,
            data=new_snap,
        )
        out_items.append(_to_joint_out(joint, summary))

    for cid in bulk_affected_circuits:
        await publish_domain_event(
            session,
            event="circuit_updated",
            entity_type="test_circuit",
            entity_id=cid,
            updated_by=current_user.login,
            data={"action": "bulk_joint_updated", "circuit_id": str(cid)},
        )

    return out_items


@router.patch("/{joint_id}/status", response_model=WeldJointOut)
async def change_joint_record_status(
    joint_id: uuid.UUID,
    payload: RecordStatusChangeRequest,
    request: Request,
    current_user: User = Depends(get_current_user),
    session: AsyncSession = Depends(get_db_session),
) -> WeldJointOut:
    joint = (
        await session.execute(select(WeldJoint).where(WeldJoint.id == joint_id))
    ).scalar_one_or_none()
    if joint is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Стык не найден.")

    assert_can_transition_record_status(
        user=current_user,
        record=joint,
        target_status=payload.record_status,
        allowed_departments=JOINT_STATUS_DEPTS,
        reason=payload.reason,
    )
    if payload.version is not None:
        enforce_optimistic_lock(
            entity_type="weld_joint",
            entity_obj=joint,
            expected_version=payload.version,
            patch_data={"record_status": payload.record_status.value},
            schema_cls=WeldJointOut,
        )

    old_status = joint.record_status.value
    is_unlock = (
        joint.record_status == RecordStatusEnum.LOCKED
        and payload.record_status != RecordStatusEnum.LOCKED
    )
    joint.record_status = payload.record_status
    joint.version += 1
    joint.updated_by = current_user.login
    joint.updated_by_id = current_user.id
    joint.updated_at = datetime.now(timezone.utc)
    await session.flush()

    new_snap = orm_snapshot(joint, WeldJointOut)
    await record_audit_log(
        session,
        action="RECORD_UNLOCKED" if is_unlock else "RECORD_STATUS_CHANGED",
        entity_type="weld_joint",
        entity_id=str(joint.id),
        user=current_user,
        old_data={"record_status": old_status},
        new_data={
            "record_status": joint.record_status.value,
            **({"reason": payload.reason.strip()} if payload.reason and payload.reason.strip() else {}),
        },
        ip_address=get_client_ip(request),
        joint_number=joint.joint_number,
        unique_line_id=joint.unique_line_id,
        rd_code=joint.rd_code,
        summary=(
            f"Снята блокировка стыка № {joint.joint_number} ({old_status} -> {joint.record_status.value}): {payload.reason}"
            if is_unlock
            else f"Изменён статус стыка № {joint.joint_number}: {old_status} -> {joint.record_status.value}"
        ),
    )
    await event_bus.emit_delta(
        session,
        event="joint.updated",
        entity_type="weld_joint",
        entity_id=joint.id,
        version=joint.version,
        updated_by=current_user.login,
        data=new_snap,
    )
    return WeldJointOut.model_validate(joint)


@router.delete("/{joint_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_joint(
    joint_id: uuid.UUID,
    request: Request,
    expected_version: int | None = Query(default=None, alias="version"),
    current_user: User = Depends(require_dept_access(JOINT_CREATE_DELETE_DEPTS, SystemRoleEnum.OPERATOR)),
    session: AsyncSession = Depends(get_db_session),
) -> None:
    joint = (await session.execute(select(WeldJoint).where(WeldJoint.id == joint_id))).scalar_one_or_none()
    if joint is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Стык не найден.")

    assert_can_mutate_record(
        user=current_user,
        record=joint,
        allowed_departments=JOINT_CREATE_DELETE_DEPTS,
        operation="delete",
    )

    if joint.test_circuit_id is not None:
        bound_circuit = (
            await session.execute(
                select(TestCircuit).where(TestCircuit.id == joint.test_circuit_id)
            )
        ).scalar_one_or_none()
        if bound_circuit is not None:
            assert_can_mutate_record(
                user=current_user,
                record=bound_circuit,
                allowed_departments=CIRCUIT_ALLOWED_DEPTS,
                operation="update",
            )

    if expected_version is not None:
        enforce_optimistic_lock(
            entity_type="weld_joint",
            entity_obj=joint,
            expected_version=expected_version,
            patch_data={},
            schema_cls=WeldJointOut,
        )

    old_circuit_id = joint.test_circuit_id
    old_snap = orm_snapshot(joint, WeldJointOut)
    await session.delete(joint)
    await record_audit_log(
        session,
        action="DELETE",
        entity_type="weld_joint",
        entity_id=str(joint_id),
        user=current_user,
        old_data=old_snap,
        ip_address=get_client_ip(request),
        joint_number=joint.joint_number,
        unique_line_id=joint.unique_line_id,
        rd_code=joint.rd_code,
        summary=f"Удалён стык № {joint.joint_number} с линии {joint.unique_line_id}",
    )
    await event_bus.emit_delta(
        session,
        event="joint.deleted",
        entity_type="weld_joint",
        entity_id=joint_id,
        version=joint.version,
        updated_by=current_user.login,
        data={"id": str(joint_id)},
    )
    if old_circuit_id is not None:
        await publish_domain_event(
            session,
            event="circuit_updated",
            entity_type="test_circuit",
            entity_id=old_circuit_id,
            updated_by=current_user.login,
            data={"action": "joint_deleted", "circuit_id": str(old_circuit_id)},
        )
