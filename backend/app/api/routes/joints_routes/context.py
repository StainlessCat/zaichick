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

router = APIRouter(prefix="/api/joints", tags=["joints"])

JOINT_CREATE_DELETE_DEPTS = (DepartmentEnum.PTO,)
JOINT_EDIT_DEPTS = (DepartmentEnum.PTO, DepartmentEnum.PIL, DepartmentEnum.SK)
JOINT_STATUS_DEPTS = (DepartmentEnum.PTO, DepartmentEnum.PIL, DepartmentEnum.SK)

_CIRCUIT_METRIC_AFFECTING_FIELDS = frozenset(
    {
        "test_circuit_id",
        "welding_date",
        "diameter_mm",
        "diameter_inch",
        "equiv_diameter_inch",
        "wall_thickness",
        "welder_stamp",
        "vik_result",
        "ndt_result",
        "dup_ndt_type",
        "dup_ndt_result",
        "repair_action",
        "repair_vik_result",
        "repair_ndt_type",
        "repair_ndt_result",
        "repair_dup_ndt_type",
        "repair_dup_ndt_result",
    }
)


async def _load_validation_context(
    session: AsyncSession,
    target_joints: list[Any] | None = None,
    extra_joint_ids: list[uuid.UUID] | None = None,
) -> dict[str, Any]:
    if not target_joints:
        all_joints = list((await session.execute(select(WeldJoint))).scalars().all())
        lines = list((await session.execute(select(ProjectLine))).scalars().all())
        lrv_catalog = list((await session.execute(select(LrvItem))).scalars().all())
        welders = list(
            (await session.execute(select(Welder).options(selectinload(Welder.naks_certs))))
            .scalars()
            .all()
        )
        tech_cards = list(
            (await session.execute(select(TechCard).options(selectinload(TechCard.preheat_rules))))
            .scalars()
            .all()
        )
        welding_materials = list((await session.execute(select(WeldingMaterial))).scalars().all())
        return {
            "all_joints": all_joints,
            "lines": lines,
            "lrv_catalog": lrv_catalog,
            "welders": welders,
            "tech_cards": tech_cards,
            "welding_materials": welding_materials,
        }

    line_ids: set[uuid.UUID] = set()
    unique_line_ids: set[str] = set()
    lrv_codes: set[str] = set()
    factory_nums_lower: set[str] = set()
    tc_numbers: set[str] = set()
    tc_ids: set[uuid.UUID] = set()
    wm_names: set[str] = set()
    has_welder_stamps = False
    joint_ids: set[uuid.UUID] = set(extra_joint_ids or [])

    for j in target_joints:
        jid = getattr(j, "id", None)
        if isinstance(jid, uuid.UUID):
            joint_ids.add(jid)
        lid = getattr(j, "line_id", None)
        if isinstance(lid, uuid.UUID):
            line_ids.add(lid)
        uid = (getattr(j, "unique_line_id", None) or "").strip()
        if uid:
            unique_line_ids.add(uid)
        for attr in ("lrv1_code", "lrv2_code"):
            code = (getattr(j, attr, None) or "").strip()
            if code:
                lrv_codes.add(code)
        for attr in ("elem1_factory_number", "elem2_factory_number"):
            fnum = (getattr(j, attr, None) or "").strip()
            if fnum and fnum != "—" and fnum.lower() != "б/н":
                factory_nums_lower.add(fnum.lower())
        tcn = (getattr(j, "tech_card_number", None) or "").strip()
        if tcn:
            tc_numbers.add(tcn)
        tcid = getattr(j, "tech_card_id", None)
        if isinstance(tcid, uuid.UUID):
            tc_ids.add(tcid)
        wm = (getattr(j, "welding_materials", None) or "").strip()
        if wm:
            wm_names.add(wm)
        if (getattr(j, "welder_stamp", None) or "").strip() or getattr(j, "welder_stamps_list", None):
            has_welder_stamps = True

    # 1. Load only matching ProjectLine rows
    line_filters = []
    if line_ids:
        line_filters.append(ProjectLine.id.in_(line_ids))
    if unique_line_ids:
        line_filters.append(ProjectLine.unique_line_id.in_(unique_line_ids))
    if line_filters:
        lines = list(
            (await session.execute(select(ProjectLine).where(or_(*line_filters)))).scalars().all()
        )
    else:
        lines = []

    for line in lines:
        line_ids.add(line.id)
        if line.unique_line_id:
            unique_line_ids.add(line.unique_line_id)

    # 2. Load only referenced LRV catalog items
    if lrv_codes:
        lrv_catalog = list(
            (await session.execute(select(LrvItem).where(LrvItem.lrv_code.in_(lrv_codes))))
            .scalars()
            .all()
        )
    else:
        lrv_catalog = []

    # 3. Load only WeldJoint rows that can affect validation (same line, same LRV code, or same factory number)
    joint_filters = []
    if joint_ids:
        joint_filters.append(WeldJoint.id.in_(joint_ids))
    if line_ids:
        joint_filters.append(WeldJoint.line_id.in_(line_ids))
    if unique_line_ids:
        joint_filters.append(WeldJoint.unique_line_id.in_(unique_line_ids))
    if lrv_codes:
        joint_filters.append(WeldJoint.lrv1_code.in_(lrv_codes))
        joint_filters.append(WeldJoint.lrv2_code.in_(lrv_codes))
    if factory_nums_lower:
        joint_filters.append(
            func.lower(func.btrim(WeldJoint.elem1_factory_number)).in_(factory_nums_lower)
        )
        joint_filters.append(
            func.lower(func.btrim(WeldJoint.elem2_factory_number)).in_(factory_nums_lower)
        )

    if joint_filters:
        all_joints = list(
            (await session.execute(select(WeldJoint).where(or_(*joint_filters)))).scalars().all()
        )
    else:
        all_joints = []

    # 4. Load welders (only when stamps are present on the joint(s))
    if has_welder_stamps:
        welders = list(
            (await session.execute(select(Welder).options(selectinload(Welder.naks_certs))))
            .scalars()
            .all()
        )
    else:
        welders = []

    # 5. Load only referenced TechCard rows
    tc_filters = []
    if tc_numbers:
        tc_filters.append(TechCard.number.in_(tc_numbers))
    if tc_ids:
        tc_filters.append(TechCard.id.in_(tc_ids))
    if tc_filters:
        tech_cards = list(
            (
                await session.execute(
                    select(TechCard)
                    .where(or_(*tc_filters))
                    .options(selectinload(TechCard.preheat_rules))
                )
            )
            .scalars()
            .all()
        )
    else:
        tech_cards = []

    # 6. Load only referenced WeldingMaterial rows
    if wm_names:
        welding_materials = list(
            (
                await session.execute(
                    select(WeldingMaterial).where(WeldingMaterial.brand_and_diameter.in_(wm_names))
                )
            )
            .scalars()
            .all()
        )
    else:
        welding_materials = []

    return {
        "all_joints": all_joints,
        "lines": lines,
        "lrv_catalog": lrv_catalog,
        "welders": welders,
        "tech_cards": tech_cards,
        "welding_materials": welding_materials,
    }


def _find_matching_line(
    joint_like: Any,
    lines: list[ProjectLine],
) -> ProjectLine | None:
    line_id = getattr(joint_like, "line_id", None)
    if line_id is not None:
        for line in lines:
            if line.id == line_id:
                return line
    uid = (getattr(joint_like, "unique_line_id", "") or "").strip()
    if uid:
        for line in lines:
            if line.unique_line_id == uid:
                return line
    return None


def _build_joint_orm(
    payload: WeldJointCreate,
    matched_line: ProjectLine,
    user: User,
) -> WeldJoint:
    now = datetime.now(timezone.utc)
    rd_code = payload.rd_code.strip() or matched_line.rd_code
    line_number = payload.line_number.strip() or matched_line.line_number
    unique_line_id = (
        payload.unique_line_id.strip()
        or matched_line.unique_line_id
        or build_unique_line_id(rd_code, line_number)
    )
    diameter_inch = payload.diameter_inch.strip() or mm_to_inch_diameter(payload.diameter_mm)
    equiv_dia = payload.equiv_diameter_inch
    if equiv_dia is None and payload.diameter_mm > 0:
        equiv_dia = calculate_equivalent_dia_inch(diameter_inch or payload.diameter_mm, payload.wall_thickness)

    return WeldJoint(
        id=uuid.uuid4(),
        legacy_id=payload.legacy_id,
        line_id=matched_line.id,
        facility_id=payload.facility_id or matched_line.facility_id,
        test_circuit_id=payload.test_circuit_id,
        lrv1_item_id=payload.lrv1_item_id,
        lrv2_item_id=payload.lrv2_item_id,
        tech_card_id=payload.tech_card_id,
        created_by_id=user.id,
        updated_by_id=user.id,
        record_status=RecordStatusEnum.DRAFT,
        object_name=payload.object_name.strip() or matched_line.object_name,
        rd_code=rd_code,
        contour=payload.contour.strip() or matched_line.test_contour,
        line_number=line_number,
        unique_line_id=unique_line_id,
        joint_number=payload.joint_number.strip(),
        is_supplementary=payload.is_supplementary,
        joint_kind=payload.joint_kind,
        joint_type=payload.joint_type,
        diameter_mm=payload.diameter_mm,
        diameter_inch=diameter_inch,
        equiv_diameter_inch=equiv_dia,
        wall_thickness=payload.wall_thickness,
        lrv1_code=payload.lrv1_code.strip(),
        elem1_name=payload.elem1_name,
        elem1_material=payload.elem1_material,
        elem1_ntd=payload.elem1_ntd,
        elem1_diameter_mm=payload.elem1_diameter_mm,
        elem1_wall_thickness=payload.elem1_wall_thickness,
        elem1_factory_number=payload.elem1_factory_number,
        elem1_manufacturer=payload.elem1_manufacturer,
        elem1_length=payload.elem1_length,
        elem1_cert_number=payload.elem1_cert_number,
        elem1_heat_number=payload.elem1_heat_number,
        elem1_batch_number=payload.elem1_batch_number,
        lrv2_code=payload.lrv2_code.strip(),
        elem2_name=payload.elem2_name,
        elem2_material=payload.elem2_material,
        elem2_ntd=payload.elem2_ntd,
        elem2_diameter_mm=payload.elem2_diameter_mm,
        elem2_wall_thickness=payload.elem2_wall_thickness,
        elem2_factory_number=payload.elem2_factory_number,
        elem2_manufacturer=payload.elem2_manufacturer,
        elem2_length=payload.elem2_length,
        elem2_cert_number=payload.elem2_cert_number,
        elem2_heat_number=payload.elem2_heat_number,
        elem2_batch_number=payload.elem2_batch_number,
        welding_type=payload.welding_type.strip(),
        gost_joint_type=payload.gost_joint_type,
        welding_position=payload.welding_position,
        welding_date=payload.welding_date,
        welder_stamp=payload.welder_stamp.strip(),
        welder_stamps_list=list(payload.welder_stamps_list) if payload.welder_stamps_list is not None else None,
        brigade_stamp=payload.brigade_stamp,
        welding_materials=payload.welding_materials,
        ambient_temp_c=payload.ambient_temp_c,
        weather_source=payload.weather_source,
        preheat_temp=payload.preheat_temp,
        responsible_person=payload.responsible_person,
        welder_full_name=payload.welder_full_name,
        welder_cert_number=payload.welder_cert_number,
        tech_card_number=payload.tech_card_number.strip(),
        vik_result=payload.vik_result,
        vik_date=payload.vik_date,
        vik_inspector=payload.vik_inspector,
        vik_report_number=payload.vik_report_number,
        ndt_type=payload.ndt_type,
        ndt_date=payload.ndt_date,
        ndt_result=payload.ndt_result,
        ndt_inspector=payload.ndt_inspector,
        ndt_report_number=payload.ndt_report_number,
        dup_ndt_type=payload.dup_ndt_type,
        dup_ndt_date=payload.dup_ndt_date,
        dup_ndt_result=payload.dup_ndt_result,
        dup_ndt_inspector=payload.dup_ndt_inspector,
        dup_ndt_report_number=payload.dup_ndt_report_number,
        root_weld_control=payload.root_weld_control,
        steeloscopy_info=payload.steeloscopy_info,
        heat_treat_operator=payload.heat_treat_operator,
        heat_treat_diagram_number=payload.heat_treat_diagram_number,
        hardness_test_info=payload.hardness_test_info,
        ferrite_phase_info=payload.ferrite_phase_info,
        repair_action=payload.repair_action,
        repair_date=payload.repair_date,
        repair_tech_card=payload.repair_tech_card,
        repair_welder_stamp=payload.repair_welder_stamp,
        repair_foreman=payload.repair_foreman,
        repair_length_mm=payload.repair_length_mm,
        repair_defect_type=payload.repair_defect_type,
        repair_count=payload.repair_count,
        repair_vik_number=payload.repair_vik_number,
        repair_vik_date=payload.repair_vik_date,
        repair_vik_result=payload.repair_vik_result,
        repair_vik_inspector=payload.repair_vik_inspector,
        repair_ndt_type=payload.repair_ndt_type,
        repair_ndt_number=payload.repair_ndt_number,
        repair_ndt_date=payload.repair_ndt_date,
        repair_ndt_result=payload.repair_ndt_result,
        repair_ndt_inspector=payload.repair_ndt_inspector,
        repair_dup_ndt_type=payload.repair_dup_ndt_type,
        repair_dup_ndt_number=payload.repair_dup_ndt_number,
        repair_dup_ndt_date=payload.repair_dup_ndt_date,
        repair_dup_ndt_result=payload.repair_dup_ndt_result,
        repair_dup_ndt_inspector=payload.repair_dup_ndt_inspector,
        sort_order=payload.sort_order,
        version=1,
        updated_by=user.login,
        created_at=now,
        updated_at=now,
    )


def _make_candidate_namespace(joint: WeldJoint, patch_data: dict[str, Any]) -> SimpleNamespace:
    snap = {
        col.key: getattr(joint, col.key)
        for col in joint.__class__.__mapper__.column_attrs
    }
    for k, v in patch_data.items():
        if k in ("id", "version", "created_at", "updated_at", "updated_by", "updated_by_id"):
            continue
        if k in snap:
            snap[k] = v
    return SimpleNamespace(**snap)


def _check_duplicate_joint_number(
    *,
    line_id: uuid.UUID,
    joint_number: str,
    all_joints: list[WeldJoint],
    exclude_id: uuid.UUID | None = None,
) -> None:
    norm = joint_number.strip().lower()
    if not norm:
        return
    for other in all_joints:
        if exclude_id is not None and other.id == exclude_id:
            continue
        if other.line_id == line_id and (other.joint_number or "").strip().lower() == norm:
            raise_duplicate_error(
                "DUPLICATE_JOINT_NUMBER",
                f"Стык № «{joint_number.strip()}» уже существует на данной линии.",
                details={
                    "line_id": str(line_id),
                    "joint_number": joint_number.strip(),
                    "existing_joint_id": str(other.id),
                },
            )


def _run_validation_for_joint(
    joint_like: Any,
    ctx: dict[str, Any],
) -> JointValidationSummary:
    matched_line = _find_matching_line(joint_like, ctx["lines"])
    return validate_weld_joint_comprehensive(
        joint=joint_like,
        all_joints=ctx["all_joints"],
        matched_line=matched_line,
        lrv_catalog=ctx["lrv_catalog"],
        welders=ctx["welders"],
        tech_cards=ctx["tech_cards"],
        welding_materials=ctx["welding_materials"],
    )


def _to_joint_out(joint: WeldJoint, summary: JointValidationSummary | None = None) -> WeldJointOut:
    out = WeldJointOut.model_validate(joint)
    if summary is not None:
        out.warnings = [ValidationIssueOut(**issue_to_dict(w)) for w in summary.warnings]
    return out




def _apply_joint_patch_and_validate(
    *,
    joint: WeldJoint,
    patch_data: dict[str, Any],
    expected_version: int,
    user: User,
    ctx: dict[str, Any],
) -> tuple[dict[str, Any], JointValidationSummary]:
    assert_can_mutate_record(
        user=user,
        record=joint,
        allowed_departments=JOINT_EDIT_DEPTS,
        operation="update",
    )
    existing_raw = {
        col.key: getattr(joint, col.key)
        for col in joint.__class__.__mapper__.column_attrs
    }
    forbidden = find_forbidden_joint_fields(
        user.role,
        user.department,
        patch_data,
        existing_values=existing_raw,
        is_create=False,
    )
    if forbidden:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail={
                "code": "FIELD_RBAC_FORBIDDEN",
                "message": (
                    f"Роль {user.role.value}/{user.department.value} не имеет права изменять поля: "
                    f"{', '.join(forbidden)}."
                ),
                "forbidden_fields": forbidden,
            },
        )

    enforce_optimistic_lock(
        entity_type="weld_joint",
        entity_obj=joint,
        expected_version=expected_version,
        patch_data=patch_data,
        schema_cls=WeldJointOut,
    )

    if "joint_number" in patch_data and patch_data["joint_number"] is not None:
        _check_duplicate_joint_number(
            line_id=joint.line_id,
            joint_number=patch_data["joint_number"],
            all_joints=ctx["all_joints"],
            exclude_id=joint.id,
        )

    old_snap = orm_snapshot(joint, WeldJointOut)
    candidate = _make_candidate_namespace(joint, patch_data)
    if ("diameter_mm" in patch_data or "wall_thickness" in patch_data) and "equiv_diameter_inch" not in patch_data:
        if "diameter_mm" in patch_data and "diameter_inch" not in patch_data:
            candidate.diameter_inch = mm_to_inch_diameter(candidate.diameter_mm)
        if candidate.diameter_mm and candidate.diameter_mm > 0:
            candidate.equiv_diameter_inch = calculate_equivalent_dia_inch(
                candidate.diameter_inch or candidate.diameter_mm,
                candidate.wall_thickness or 0.0,
            )

    summary = _run_validation_for_joint(candidate, ctx)
    if not summary.is_valid_to_save:
        raise_domain_validation_error(summary)

    apply_patch_fields(joint, patch_data)
    if "diameter_mm" in patch_data and "diameter_inch" not in patch_data:
        joint.diameter_inch = candidate.diameter_inch
    if ("diameter_mm" in patch_data or "wall_thickness" in patch_data) and "equiv_diameter_inch" not in patch_data:
        joint.equiv_diameter_inch = candidate.equiv_diameter_inch
    joint.updated_by = user.login
    joint.updated_by_id = user.id
    joint.updated_at = datetime.now(timezone.utc)
    return old_snap, summary


