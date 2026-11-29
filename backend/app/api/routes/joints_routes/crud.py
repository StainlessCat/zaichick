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


@router.get("", response_model=PaginatedResponse[WeldJointOut])
async def list_joints(
    line_id: uuid.UUID | None = Query(default=None),
    facility_id: uuid.UUID | None = Query(default=None),
    unique_line_id: str | None = Query(default=None),
    object_name: str | None = Query(default=None),
    rd_code: str | None = Query(default=None),
    welder_stamp: str | None = Query(default=None),
    vik_result: ControlResultEnum | None = Query(default=None),
    ndt_result: ControlResultEnum | None = Query(default=None),
    date_from: date | None = Query(default=None),
    date_to: date | None = Query(default=None),
    only_active_repairs: bool = Query(default=False),
    search: str | None = Query(default=None),
    limit: int = Query(default=100, ge=1, le=2000),
    offset: int = Query(default=0, ge=0),
    _: User = Depends(get_current_user),
    session: AsyncSession = Depends(get_db_session),
) -> PaginatedResponse[WeldJointOut]:
    stmt = select(WeldJoint)
    if line_id is not None:
        stmt = stmt.where(WeldJoint.line_id == line_id)
    if facility_id is not None:
        stmt = stmt.where(WeldJoint.facility_id == facility_id)
    if unique_line_id:
        stmt = stmt.where(WeldJoint.unique_line_id == unique_line_id.strip())
    if object_name and object_name.strip().upper() != "ALL":
        stmt = stmt.where(WeldJoint.object_name == object_name.strip())
    if rd_code and rd_code.strip().upper() != "ALL":
        stmt = stmt.where(WeldJoint.rd_code == rd_code.strip())
    if welder_stamp:
        stmt = stmt.where(WeldJoint.welder_stamp.ilike(f"%{welder_stamp.strip()}%"))
    if vik_result is not None:
        stmt = stmt.where(WeldJoint.vik_result == vik_result)
    if ndt_result is not None:
        stmt = stmt.where(WeldJoint.ndt_result == ndt_result)
    if date_from is not None:
        stmt = stmt.where(WeldJoint.welding_date >= date_from)
    if date_to is not None:
        stmt = stmt.where(WeldJoint.welding_date <= date_to)
    if only_active_repairs:
        defect_outcomes = (ControlResultEnum.REPAIR, ControlResultEnum.CUT_OUT)
        stmt = stmt.where(
            or_(
                WeldJoint.vik_result.in_(defect_outcomes),
                WeldJoint.ndt_result.in_(defect_outcomes),
                WeldJoint.dup_ndt_result.in_(defect_outcomes),
            )
        )
    if search:
        pat = f"%{search.strip()}%"
        stmt = stmt.where(
            or_(
                WeldJoint.joint_number.ilike(pat),
                WeldJoint.line_number.ilike(pat),
                WeldJoint.welder_stamp.ilike(pat),
                WeldJoint.tech_card_number.ilike(pat),
                WeldJoint.elem1_factory_number.ilike(pat),
                WeldJoint.elem2_factory_number.ilike(pat),
            )
        )
    count_stmt = select(func.count()).select_from(stmt.subquery())
    total = (await session.execute(count_stmt)).scalar_one()

    paged_stmt = (
        stmt.order_by(WeldJoint.sort_order.asc(), WeldJoint.joint_number.asc())
        .limit(limit)
        .offset(offset)
    )
    page = list((await session.execute(paged_stmt)).scalars().all())
    return PaginatedResponse(
        items=[WeldJointOut.model_validate(j) for j in page],
        total=total,
        limit=limit,
        offset=offset,
    )


@router.get("/{joint_id}", response_model=WeldJointOut)
async def get_joint(
    joint_id: uuid.UUID,
    _: User = Depends(get_current_user),
    session: AsyncSession = Depends(get_db_session),
) -> WeldJointOut:
    joint = (await session.execute(select(WeldJoint).where(WeldJoint.id == joint_id))).scalar_one_or_none()
    if joint is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Стык не найден.")
    return WeldJointOut.model_validate(joint)


@router.post("/validate", response_model=JointValidationResultOut)
async def validate_joint_payload(
    payload: WeldJointValidateRequest,
    _: User = Depends(get_current_user),
    session: AsyncSession = Depends(get_db_session),
) -> JointValidationResultOut:
    extra_ids = [payload.joint_id] if payload.joint_id is not None else None
    ctx = await _load_validation_context(
        session,
        target_joints=[payload.joint],
        extra_joint_ids=extra_ids,
    )
    matched_line = _find_matching_line(payload.joint, ctx["lines"])
    if matched_line is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Линия лайнлиста (line_id) не найдена.",
        )
    dummy_user = SimpleNamespace(id=uuid.uuid4(), login="validator")
    candidate = _build_joint_orm(payload.joint, matched_line, dummy_user)  # type: ignore[arg-type]
    if payload.joint_id is not None:
        candidate.id = payload.joint_id
    summary = validate_weld_joint_comprehensive(
        joint=candidate,
        all_joints=ctx["all_joints"],
        matched_line=matched_line,
        lrv_catalog=ctx["lrv_catalog"],
        welders=ctx["welders"],
        tech_cards=ctx["tech_cards"],
        welding_materials=ctx["welding_materials"],
    )
    return JointValidationResultOut(
        is_valid_to_save=summary.is_valid_to_save,
        errors=[ValidationIssueOut(**issue_to_dict(e)) for e in summary.errors],
        warnings=[ValidationIssueOut(**issue_to_dict(w)) for w in summary.warnings],
    )


@router.post("", response_model=WeldJointOut, status_code=status.HTTP_201_CREATED)
async def create_joint(
    payload: WeldJointCreate,
    request: Request,
    current_user: User = Depends(require_dept_access(JOINT_CREATE_DELETE_DEPTS, SystemRoleEnum.OPERATOR)),
    session: AsyncSession = Depends(get_db_session),
) -> WeldJointOut:
    assert_can_mutate_record(
        user=current_user,
        record=None,
        allowed_departments=JOINT_CREATE_DELETE_DEPTS,
        operation="create",
    )
    ctx = await _load_validation_context(session, target_joints=[payload])
    matched_line = _find_matching_line(payload, ctx["lines"])
    if matched_line is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Указанная линия лайнлиста не найдена.",
        )

    _check_duplicate_joint_number(
        line_id=matched_line.id,
        joint_number=payload.joint_number,
        all_joints=ctx["all_joints"],
    )

    candidate = _build_joint_orm(payload, matched_line, current_user)
    affected_circuits: set[uuid.UUID] = set()
    if payload.test_circuit_id is not None:
        candidate.test_circuit_id = None
        synced_contour, affected_circuits = await validate_and_sync_joint_circuit_change(
            session,
            joint=candidate,
            new_circuit_id=payload.test_circuit_id,
            user=current_user,
        )
        candidate.test_circuit_id = payload.test_circuit_id
        if synced_contour is not None:
            candidate.contour = synced_contour

    summary = validate_weld_joint_comprehensive(
        joint=candidate,
        all_joints=ctx["all_joints"],
        matched_line=matched_line,
        lrv_catalog=ctx["lrv_catalog"],
        welders=ctx["welders"],
        tech_cards=ctx["tech_cards"],
        welding_materials=ctx["welding_materials"],
    )
    if not summary.is_valid_to_save:
        raise_domain_validation_error(summary)

    session.add(candidate)
    await session.flush()

    snapshot = orm_snapshot(candidate, WeldJointOut)
    await record_audit_log(
        session,
        action="CREATE",
        entity_type="weld_joint",
        entity_id=str(candidate.id),
        user=current_user,
        new_data=snapshot,
        ip_address=get_client_ip(request),
        joint_number=candidate.joint_number,
        unique_line_id=candidate.unique_line_id,
        rd_code=candidate.rd_code,
        summary=f"Создан стык № {candidate.joint_number} на линии {candidate.unique_line_id}",
    )
    await event_bus.emit_delta(
        session,
        event="joint.created",
        entity_type="weld_joint",
        entity_id=candidate.id,
        version=candidate.version,
        updated_by=current_user.login,
        data=snapshot,
    )
    for cid in affected_circuits:
        await publish_domain_event(
            session,
            event="circuit_updated",
            entity_type="test_circuit",
            entity_id=cid,
            updated_by=current_user.login,
            data={"action": "joint_created", "circuit_id": str(cid)},
        )
    return _to_joint_out(candidate, summary)


