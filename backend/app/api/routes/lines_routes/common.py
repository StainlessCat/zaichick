from __future__ import annotations

import dataclasses
import uuid
from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException, Query, Request, status
from sqlalchemy import func, or_, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import load_only, selectinload

from app.api.deps import (
    get_client_ip,
    get_current_user,
    get_db_session,
    require_dept_access,
)
from app.models.enums import DepartmentEnum, RecordStatusEnum, SystemRoleEnum
from app.models.executive_doc import ExecutiveDoc
from app.models.joint import WeldJoint
from app.models.line import ProjectLine
from app.models.user import User
from app.schemas.auth import RecordStatusChangeRequest
from app.schemas.domain import (
    LineCompletionStatusOut,
    LineNdtProgressOut,
    PaginatedResponse,
    ProjectLineBatchDeleteRequest,
    ProjectLineBatchDeleteResponse,
    ProjectLineBatchImportRequest,
    ProjectLineBatchImportResponse,
    ProjectLineBatchUpdateRequest,
    ProjectLineBatchUpdateResponse,
    ProjectLineCreate,
    ProjectLineOut,
    ProjectLineUpdate,
)
from app.schemas.executive_doc import ExecutiveDocOut
from app.services.audit_service import extract_changed_fields, record_audit_log
from app.services.crud_helpers import (
    apply_patch_fields,
    enforce_optimistic_lock,
    orm_snapshot,
    raise_duplicate_error,
    raise_referential_integrity_error,
)
from app.services.domain_validation import build_unique_line_id
from app.services.event_bus import event_bus
from app.services.rbac import (
    assert_can_mutate_record,
    assert_can_transition_record_status,
)
from app.services.readiness_service import (
    calculate_line_ndt_progress,
    compute_line_list_item_status,
)

router = APIRouter(prefix="/api/lines", tags=["lines"])
LINE_ALLOWED_DEPTS = (DepartmentEnum.PTO,)

# Облегчённая проекция колонок WeldJoint для расчёта статуса готовности и квот НК линии:
# исключает ~50 тяжёлых текстовых полей материалов, сертификатов, температур и журналов.
LINE_STATUS_JOINT_PROJECTION = load_only(
    WeldJoint.id,
    WeldJoint.line_id,
    WeldJoint.unique_line_id,
    WeldJoint.diameter_mm,
    WeldJoint.diameter_inch,
    WeldJoint.equiv_diameter_inch,
    WeldJoint.wall_thickness,
    WeldJoint.welding_date,
    WeldJoint.welder_stamp,
    WeldJoint.welder_stamps_list,
    WeldJoint.vik_result,
    WeldJoint.ndt_type,
    WeldJoint.ndt_result,
    WeldJoint.dup_ndt_type,
    WeldJoint.dup_ndt_result,
    WeldJoint.repair_action,
    WeldJoint.repair_vik_result,
    WeldJoint.repair_ndt_type,
    WeldJoint.repair_ndt_result,
    WeldJoint.repair_dup_ndt_type,
    WeldJoint.repair_dup_ndt_result,
)



def _line_to_out(line: ProjectLine, line_joints: list[WeldJoint]) -> ProjectLineOut:
    status_dc = compute_line_list_item_status(line, line_joints)
    out = ProjectLineOut.model_validate(line)
    out.computed_status = LineCompletionStatusOut(
        is_completed=status_dc.is_completed,
        total_joints=status_dc.total_joints,
        welded_joints=status_dc.welded_joints,
        controlled_joints=status_dc.controlled_joints,
        joints_readiness_pct=status_dc.joints_readiness_pct,
        total_edi=status_dc.total_edi,
        welded_edi=status_dc.welded_edi,
        edi_readiness_pct=status_dc.edi_readiness_pct,
        status_label=status_dc.status_label,
        ndt_status=status_dc.ndt_status,
        ndt_status_badge=status_dc.ndt_status_badge,
        rk_required=status_dc.rk_required,
        rk_controlled=status_dc.rk_controlled,
        uzk_required=status_dc.uzk_required,
        uzk_controlled=status_dc.uzk_controlled,
        welder_ndt_deficits=list(status_dc.welder_ndt_deficits),
    )
    return out




async def _sync_executive_doc_from_line(
    session: AsyncSession,
    line: ProjectLine,
    *,
    current_user: User,
    now: datetime,
) -> None:
    existing_doc = (
        await session.execute(
            select(ExecutiveDoc).where(ExecutiveDoc.line_id == line.id)
        )
    ).scalar_one_or_none()
    if existing_doc is None:
        return
    doc_changed = False
    if existing_doc.id_status != line.id_status:
        existing_doc.id_status = line.id_status
        doc_changed = True
    next_pto = (line.responsible_pto or "").strip() or None
    if ((existing_doc.pto_engineer or "").strip() or None) != next_pto:
        existing_doc.pto_engineer = next_pto
        doc_changed = True
    if not doc_changed:
        return
    existing_doc.version = int(existing_doc.version) + 1
    existing_doc.updated_by_id = current_user.id
    existing_doc.updated_at = now
    await session.flush()
    doc_snap = orm_snapshot(existing_doc, ExecutiveDocOut)
    await event_bus.emit_delta(
        session,
        event="executive_doc.updated",
        entity_type="executive_doc",
        entity_id=existing_doc.line_id,
        version=existing_doc.version,
        updated_by=current_user.login,
        data=doc_snap,
    )


