from __future__ import annotations

import uuid
from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException, Query, Request, status
from sqlalchemy import or_, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import defer, selectinload

from app.api.deps import (
    get_client_ip,
    get_current_user,
    get_db_session,
    require_dept_access,
)
from app.models.enums import DepartmentEnum, ElementCombinationEnum, RecordStatusEnum, SystemRoleEnum
from app.models.facility import Facility
from app.models.joint import WeldJoint
from app.models.user import User
from app.models.welding_tech import TechCard, TechCardDocument, TechCardPreheatRule
from app.schemas.auth import RecordStatusChangeRequest
from app.schemas.domain import PaginatedResponse, TechCardCreate, TechCardOut, TechCardUpdate
from app.services.audit_service import extract_changed_fields, record_audit_log
from app.services.crud_helpers import (
    apply_patch_fields,
    enforce_optimistic_lock,
    orm_snapshot,
    raise_duplicate_error,
    raise_referential_integrity_error,
)
from app.services.event_bus import event_bus
from app.services.rbac import (
    assert_can_mutate_record,
    assert_can_transition_record_status,
)

router = APIRouter(prefix="/api/wps", tags=["wps"])
WPS_ALLOWED_DEPTS = (DepartmentEnum.OGS,)


def _tech_card_load_options():
    return (
        selectinload(TechCard.preheat_rules),
        selectinload(TechCard.documents).options(defer(TechCardDocument.file_data)),
    )


def _normalize_element_combinations(
    primary: ElementCombinationEnum,
    combinations: list[ElementCombinationEnum] | list[str] | None,
) -> tuple[ElementCombinationEnum, list[str]]:
    seen: list[str] = []
    if combinations:
        for item in combinations:
            val = item.value if isinstance(item, ElementCombinationEnum) else str(item)
            if val and val not in seen:
                seen.append(val)
    if not seen:
        seen = [primary.value]
    primary_out = primary
    if primary.value not in seen:
        try:
            primary_out = ElementCombinationEnum(seen[0])
        except ValueError:
            seen.insert(0, primary.value)
    return primary_out, seen


def _validate_tech_card_ranges(
    min_d: float,
    max_d: float,
    min_s: float,
    max_s: float,
    preheat_rules: list | None = None,
    max_joined_s: float | None = None,
    thermal_weather_regime: dict | None = None,
    elem1_min_d: float | None = None,
    elem1_max_d: float | None = None,
    elem1_min_s: float | None = None,
    elem1_max_s: float | None = None,
    elem2_min_d: float | None = None,
    elem2_max_d: float | None = None,
    elem2_min_s: float | None = None,
    elem2_max_s: float | None = None,
    min_electrode_d: float | None = None,
    max_electrode_d: float | None = None,
) -> None:
    if min_d > max_d:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Минимальный диаметр не может превышать максимальный диаметр.",
        )
    if min_s > max_s:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Минимальная толщина стенки не может превышать максимальную толщину.",
        )
    if elem1_min_d is not None and elem1_max_d is not None and elem1_min_d > elem1_max_d:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Минимальный диаметр Элемента 1 не может превышать максимальный.",
        )
    if elem1_min_s is not None and elem1_max_s is not None and elem1_min_s > elem1_max_s:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Минимальная толщина стенки Элемента 1 не может превышать максимальную.",
        )
    if elem2_min_d is not None and elem2_max_d is not None and elem2_min_d > elem2_max_d:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Минимальный диаметр Элемента 2 не может превышать максимальный.",
        )
    if elem2_min_s is not None and elem2_max_s is not None and elem2_min_s > elem2_max_s:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Минимальная толщина стенки Элемента 2 не может превышать максимальную.",
        )
    if (
        min_electrode_d is not None
        and max_electrode_d is not None
        and min_electrode_d > max_electrode_d
    ):
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Минимальный диаметр электродов не может превышать максимальный.",
        )
    if max_joined_s is not None and max_joined_s < min_s:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Предельная номинальная толщина присоединяемого элемента не может быть меньше минимальной толщины стенки.",
        )
    if thermal_weather_regime:
        ip_min = thermal_weather_regime.get("interpass_min_temp_c")
        ip_max = thermal_weather_regime.get("interpass_max_temp_c")
        if ip_min is not None and ip_max is not None and ip_min > ip_max:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail="Минимальная межслойная температура не может превышать максимальную.",
            )
    if preheat_rules:
        for rule in preheat_rules:
            if rule.ambient_min_c is not None and rule.ambient_min_c > rule.ambient_max_c:
                raise HTTPException(
                    status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                    detail="В режиме подогрева нижний предел температуры воздуха не может превышать верхний.",
                )
            if (
                rule.max_preheat_temp_c is not None
                and rule.max_preheat_temp_c < rule.min_preheat_temp_c
            ):
                raise HTTPException(
                    status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                    detail="Максимальная температура подогрева не может быть ниже минимальной.",
                )


async def _resolve_tech_card_facility_scope(
    session: AsyncSession,
    facility_id: uuid.UUID | None,
    object_name: str | None,
) -> tuple[uuid.UUID | None, str | None]:
    clean_name = object_name.strip() if object_name and object_name.strip() else None
    if facility_id is not None:
        fac = (
            await session.execute(select(Facility).where(Facility.id == facility_id))
        ).scalar_one_or_none()
        if fac is not None:
            return fac.id, clean_name or fac.name
        return None, clean_name
    if clean_name is not None:
        fac = (
            await session.execute(
                select(Facility).where(
                    or_(
                        Facility.name == clean_name,
                        Facility.short_name == clean_name,
                    )
                )
            )
        ).scalar_one_or_none()
        if fac is not None:
            return fac.id, fac.name
    return None, clean_name


@router.get("", response_model=PaginatedResponse[TechCardOut])
async def list_tech_cards(
    search: str | None = Query(default=None),
    facility_id: uuid.UUID | None = Query(default=None),
    object_name: str | None = Query(default=None),
    limit: int = Query(default=100, ge=1, le=500),
    offset: int = Query(default=0, ge=0),
    _: User = Depends(get_current_user),
    session: AsyncSession = Depends(get_db_session),
) -> PaginatedResponse[TechCardOut]:
    stmt = select(TechCard).options(*_tech_card_load_options())
    if facility_id is not None and object_name and object_name.strip():
        clean_obj = object_name.strip()
        stmt = stmt.where(
            or_(
                TechCard.facility_id == facility_id,
                TechCard.object_name.ilike(clean_obj),
            )
        )
    elif facility_id is not None:
        stmt = stmt.where(TechCard.facility_id == facility_id)
    elif object_name and object_name.strip() and object_name.strip().upper() != "ALL":
        stmt = stmt.where(TechCard.object_name.ilike(object_name.strip()))
    if search:
        pat = f"%{search.strip()}%"
        stmt = stmt.where(
            or_(
                TechCard.number.ilike(pat),
                TechCard.title.ilike(pat),
                TechCard.ntd.ilike(pat),
                TechCard.document_code.ilike(pat),
            )
        )
    all_rows = list(
        (await session.execute(stmt.order_by(TechCard.sort_order.asc(), TechCard.number.asc())))
        .scalars()
        .all()
    )
    total = len(all_rows)
    page = all_rows[offset : offset + limit]
    return PaginatedResponse(
        items=[TechCardOut.model_validate(tc) for tc in page],
        total=total,
        limit=limit,
        offset=offset,
    )


@router.post("", response_model=TechCardOut, status_code=status.HTTP_201_CREATED)
async def create_tech_card(
    payload: TechCardCreate,
    request: Request,
    current_user: User = Depends(require_dept_access(WPS_ALLOWED_DEPTS, SystemRoleEnum.DEPT_ADMIN)),
    session: AsyncSession = Depends(get_db_session),
) -> TechCardOut:
    assert_can_mutate_record(
        user=current_user,
        record=None,
        allowed_departments=WPS_ALLOWED_DEPTS,
        operation="create",
        is_directory=True,
    )
    existing = (
        await session.execute(select(TechCard).where(TechCard.number == payload.number.strip()))
    ).scalar_one_or_none()
    if existing is not None:
        raise_duplicate_error(
            "DUPLICATE_TECH_CARD",
            f"Техкарта «{payload.number.strip()}» уже существует.",
        )

    thermal_dict = (
        payload.thermal_weather_regime.model_dump()
        if payload.thermal_weather_regime is not None
        else None
    )
    interruption_dict = (
        payload.interruption_policy.model_dump()
        if payload.interruption_policy is not None
        else None
    )
    _validate_tech_card_ranges(
        payload.min_diameter_mm,
        payload.max_diameter_mm,
        payload.min_wall_thickness_mm,
        payload.max_wall_thickness_mm,
        payload.preheat_rules,
        max_joined_s=payload.max_joined_wall_thickness_mm,
        thermal_weather_regime=thermal_dict,
        elem1_min_d=payload.elem1_min_diameter_mm,
        elem1_max_d=payload.elem1_max_diameter_mm,
        elem1_min_s=payload.elem1_min_wall_thickness_mm,
        elem1_max_s=payload.elem1_max_wall_thickness_mm,
        elem2_min_d=payload.elem2_min_diameter_mm,
        elem2_max_d=payload.elem2_max_diameter_mm,
        elem2_min_s=payload.elem2_min_wall_thickness_mm,
        elem2_max_s=payload.elem2_max_wall_thickness_mm,
        min_electrode_d=payload.min_electrode_diameter_mm,
        max_electrode_d=payload.max_electrode_diameter_mm,
    )

    primary_comb, comb_list = _normalize_element_combinations(
        payload.element_combination, payload.element_combinations
    )
    resolved_facility_id, resolved_object_name = await _resolve_tech_card_facility_scope(
        session, payload.facility_id, payload.object_name
    )

    now = datetime.now(timezone.utc)
    tc_id = uuid.uuid4()
    tc = TechCard(
        id=tc_id,
        legacy_id=payload.legacy_id,
        facility_id=resolved_facility_id,
        object_name=resolved_object_name,
        number=payload.number.strip(),
        title=payload.title.strip(),
        welding_type=payload.welding_type,
        joint_kind=payload.joint_kind,
        element_combination=primary_comb,
        element_combinations=comb_list,
        ntd=payload.ntd.strip(),
        steel_group=payload.steel_group.strip(),
        steel_strength_class=(
            payload.steel_strength_class.strip() if payload.steel_strength_class else None
        ),
        max_carbon_equivalent=payload.max_carbon_equivalent,
        min_diameter_mm=payload.min_diameter_mm,
        max_diameter_mm=payload.max_diameter_mm,
        min_wall_thickness_mm=payload.min_wall_thickness_mm,
        max_wall_thickness_mm=payload.max_wall_thickness_mm,
        max_joined_wall_thickness_mm=payload.max_joined_wall_thickness_mm,
        elem1_min_diameter_mm=payload.elem1_min_diameter_mm,
        elem1_max_diameter_mm=payload.elem1_max_diameter_mm,
        elem1_min_wall_thickness_mm=payload.elem1_min_wall_thickness_mm,
        elem1_max_wall_thickness_mm=payload.elem1_max_wall_thickness_mm,
        elem2_min_diameter_mm=payload.elem2_min_diameter_mm,
        elem2_max_diameter_mm=payload.elem2_max_diameter_mm,
        elem2_min_wall_thickness_mm=payload.elem2_min_wall_thickness_mm,
        elem2_max_wall_thickness_mm=payload.elem2_max_wall_thickness_mm,
        recommended_materials=payload.recommended_materials,
        root_pass_materials=(
            payload.root_pass_materials.strip()
            if payload.root_pass_materials and payload.root_pass_materials.strip()
            else None
        ),
        root_pass_electrode_diameter_mm=payload.root_pass_electrode_diameter_mm,
        fill_pass_materials=(
            payload.fill_pass_materials.strip()
            if payload.fill_pass_materials and payload.fill_pass_materials.strip()
            else None
        ),
        fill_pass_electrode_diameter_mm=payload.fill_pass_electrode_diameter_mm,
        cap_pass_materials=(
            payload.cap_pass_materials.strip()
            if payload.cap_pass_materials and payload.cap_pass_materials.strip()
            else None
        ),
        cap_pass_electrode_diameter_mm=payload.cap_pass_electrode_diameter_mm,
        min_electrode_diameter_mm=payload.min_electrode_diameter_mm,
        max_electrode_diameter_mm=payload.max_electrode_diameter_mm,
        min_welders_count=payload.min_welders_count,
        required_opo_groups=(
            [g.model_dump() for g in payload.required_opo_groups]
            if payload.required_opo_groups is not None
            else None
        ),
        required_supervisor_level=(
            payload.required_supervisor_level.strip()
            if payload.required_supervisor_level
            else None
        ),
        thermal_weather_regime=thermal_dict,
        interruption_policy=interruption_dict,
        document_code=payload.document_code.strip() if payload.document_code else None,
        revision=payload.revision.strip() if payload.revision else None,
        is_special_process=payload.is_special_process,
        approval_status=payload.approval_status,
        approved_date=payload.approved_date,
        approval_signatories=(
            [s.model_dump() for s in payload.approval_signatories]
            if payload.approval_signatories is not None
            else None
        ),
        sort_order=payload.sort_order,
        record_status=RecordStatusEnum.DRAFT,
        created_by_id=current_user.id,
        version=1,
        created_at=now,
        updated_at=now,
    )
    tc.preheat_rules = [
        TechCardPreheatRule(
            id=uuid.uuid4(),
            tech_card_id=tc_id,
            ambient_min_c=rule.ambient_min_c,
            ambient_max_c=rule.ambient_max_c,
            min_preheat_temp_c=rule.min_preheat_temp_c,
            max_preheat_temp_c=rule.max_preheat_temp_c,
            condition_label=rule.condition_label.strip(),
        )
        for rule in payload.preheat_rules
    ]
    tc.documents = []
    session.add(tc)
    await session.flush()

    snapshot = orm_snapshot(tc, TechCardOut)
    await record_audit_log(
        session,
        action="CREATE",
        entity_type="tech_card",
        entity_id=str(tc.id),
        user=current_user,
        new_data=snapshot,
        ip_address=get_client_ip(request),
        summary=f"Добавлена техкарта (WPS) «{tc.number}»",
    )
    await event_bus.emit_delta(
        session,
        event="wps.created",
        entity_type="tech_card",
        entity_id=tc.id,
        version=tc.version,
        updated_by=current_user.login,
        data=snapshot,
    )
    return TechCardOut.model_validate(tc)


@router.patch("/{tech_card_id}", response_model=TechCardOut)
async def update_tech_card(
    tech_card_id: uuid.UUID,
    payload: TechCardUpdate,
    request: Request,
    current_user: User = Depends(require_dept_access(WPS_ALLOWED_DEPTS, SystemRoleEnum.DEPT_ADMIN)),
    session: AsyncSession = Depends(get_db_session),
) -> TechCardOut:
    tc = (
        await session.execute(
            select(TechCard)
            .options(*_tech_card_load_options())
            .where(TechCard.id == tech_card_id)
        )
    ).scalar_one_or_none()
    if tc is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Техкарта не найдена.")

    assert_can_mutate_record(
        user=current_user,
        record=tc,
        allowed_departments=WPS_ALLOWED_DEPTS,
        operation="update",
        is_directory=True,
    )

    patch_data = payload.model_dump(exclude_unset=True)
    enforce_optimistic_lock(
        entity_type="tech_card",
        entity_obj=tc,
        expected_version=payload.version,
        patch_data=patch_data,
        schema_cls=TechCardOut,
    )

    old_snap = orm_snapshot(tc, TechCardOut)

    if "number" in patch_data and patch_data["number"] is not None:
        clean_num = str(patch_data["number"]).strip()
        if not clean_num:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail="Шифр технологической карты не может быть пустым.",
            )
        if clean_num != tc.number:
            dup = (
                await session.execute(
                    select(TechCard).where(TechCard.number == clean_num, TechCard.id != tc.id)
                )
            ).scalar_one_or_none()
            if dup is not None:
                raise_duplicate_error(
                    "DUPLICATE_TECH_CARD",
                    f"Техкарта «{clean_num}» уже существует.",
                )
        patch_data["number"] = clean_num

    next_min_d = (
        patch_data["min_diameter_mm"]
        if "min_diameter_mm" in patch_data and patch_data["min_diameter_mm"] is not None
        else tc.min_diameter_mm
    )
    next_max_d = (
        patch_data["max_diameter_mm"]
        if "max_diameter_mm" in patch_data and patch_data["max_diameter_mm"] is not None
        else tc.max_diameter_mm
    )
    next_min_s = (
        patch_data["min_wall_thickness_mm"]
        if "min_wall_thickness_mm" in patch_data and patch_data["min_wall_thickness_mm"] is not None
        else tc.min_wall_thickness_mm
    )
    next_max_s = (
        patch_data["max_wall_thickness_mm"]
        if "max_wall_thickness_mm" in patch_data and patch_data["max_wall_thickness_mm"] is not None
        else tc.max_wall_thickness_mm
    )
    next_max_joined_s = (
        patch_data["max_joined_wall_thickness_mm"]
        if "max_joined_wall_thickness_mm" in patch_data
        else tc.max_joined_wall_thickness_mm
    )
    next_thermal = (
        patch_data["thermal_weather_regime"]
        if "thermal_weather_regime" in patch_data
        else tc.thermal_weather_regime
    )
    _validate_tech_card_ranges(
        next_min_d,
        next_max_d,
        next_min_s,
        next_max_s,
        payload.preheat_rules,
        max_joined_s=next_max_joined_s,
        thermal_weather_regime=next_thermal,
        elem1_min_d=patch_data["elem1_min_diameter_mm"] if "elem1_min_diameter_mm" in patch_data else tc.elem1_min_diameter_mm,
        elem1_max_d=patch_data["elem1_max_diameter_mm"] if "elem1_max_diameter_mm" in patch_data else tc.elem1_max_diameter_mm,
        elem1_min_s=patch_data["elem1_min_wall_thickness_mm"] if "elem1_min_wall_thickness_mm" in patch_data else tc.elem1_min_wall_thickness_mm,
        elem1_max_s=patch_data["elem1_max_wall_thickness_mm"] if "elem1_max_wall_thickness_mm" in patch_data else tc.elem1_max_wall_thickness_mm,
        elem2_min_d=patch_data["elem2_min_diameter_mm"] if "elem2_min_diameter_mm" in patch_data else tc.elem2_min_diameter_mm,
        elem2_max_d=patch_data["elem2_max_diameter_mm"] if "elem2_max_diameter_mm" in patch_data else tc.elem2_max_diameter_mm,
        elem2_min_s=patch_data["elem2_min_wall_thickness_mm"] if "elem2_min_wall_thickness_mm" in patch_data else tc.elem2_min_wall_thickness_mm,
        elem2_max_s=patch_data["elem2_max_wall_thickness_mm"] if "elem2_max_wall_thickness_mm" in patch_data else tc.elem2_max_wall_thickness_mm,
        min_electrode_d=patch_data["min_electrode_diameter_mm"] if "min_electrode_diameter_mm" in patch_data else tc.min_electrode_diameter_mm,
        max_electrode_d=patch_data["max_electrode_diameter_mm"] if "max_electrode_diameter_mm" in patch_data else tc.max_electrode_diameter_mm,
    )

    if "element_combinations" in patch_data or "element_combination" in patch_data:
        eff_primary = patch_data.get("element_combination") or tc.element_combination
        eff_combs = (
            patch_data["element_combinations"]
            if "element_combinations" in patch_data
            else tc.element_combinations
        )
        primary_comb, comb_list = _normalize_element_combinations(eff_primary, eff_combs)
        patch_data["element_combination"] = primary_comb
        patch_data["element_combinations"] = comb_list

    if "facility_id" in patch_data or "object_name" in patch_data:
        next_fac_id = patch_data.get("facility_id") if "facility_id" in patch_data else tc.facility_id
        next_obj_name = patch_data.get("object_name") if "object_name" in patch_data else tc.object_name
        resolved_fac_id, resolved_obj_name = await _resolve_tech_card_facility_scope(
            session, next_fac_id, next_obj_name
        )
        patch_data["facility_id"] = resolved_fac_id
        patch_data["object_name"] = resolved_obj_name

    for layer_field in ("root_pass_materials", "fill_pass_materials", "cap_pass_materials"):
        if layer_field in patch_data:
            raw_val = patch_data[layer_field]
            patch_data[layer_field] = (
                str(raw_val).strip() if raw_val is not None and str(raw_val).strip() else None
            )

    apply_patch_fields(tc, patch_data, skip={"preheat_rules"})
    if payload.preheat_rules is not None:
        tc.preheat_rules = [
            TechCardPreheatRule(
                id=uuid.uuid4(),
                tech_card_id=tc.id,
                ambient_min_c=rule.ambient_min_c,
                ambient_max_c=rule.ambient_max_c,
                min_preheat_temp_c=rule.min_preheat_temp_c,
                max_preheat_temp_c=rule.max_preheat_temp_c,
                condition_label=rule.condition_label.strip(),
            )
            for rule in payload.preheat_rules
        ]
    tc.updated_at = datetime.now(timezone.utc)
    await session.flush()

    new_snap = orm_snapshot(tc, TechCardOut)
    old_diff, new_diff = extract_changed_fields(old_snap, new_snap)
    await record_audit_log(
        session,
        action="UPDATE",
        entity_type="tech_card",
        entity_id=str(tc.id),
        user=current_user,
        old_data=old_diff,
        new_data=new_diff,
        ip_address=get_client_ip(request),
        summary=f"Обновлена техкарта (WPS) «{tc.number}» (v{tc.version})",
    )
    await event_bus.emit_delta(
        session,
        event="wps.updated",
        entity_type="tech_card",
        entity_id=tc.id,
        version=tc.version,
        updated_by=current_user.login,
        data=new_snap,
    )
    return TechCardOut.model_validate(tc)


@router.patch("/{tech_card_id}/status", response_model=TechCardOut)
async def change_tech_card_status(
    tech_card_id: uuid.UUID,
    payload: RecordStatusChangeRequest,
    request: Request,
    current_user: User = Depends(get_current_user),
    session: AsyncSession = Depends(get_db_session),
) -> TechCardOut:
    tc = (
        await session.execute(
            select(TechCard)
            .options(*_tech_card_load_options())
            .where(TechCard.id == tech_card_id)
        )
    ).scalar_one_or_none()
    if tc is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Техкарта не найдена.")

    assert_can_transition_record_status(
        user=current_user,
        record=tc,
        target_status=payload.record_status,
        allowed_departments=WPS_ALLOWED_DEPTS,
        reason=payload.reason,
    )
    old_status = tc.record_status.value
    is_unlock = (
        tc.record_status == RecordStatusEnum.LOCKED
        and payload.record_status != RecordStatusEnum.LOCKED
    )
    tc.record_status = payload.record_status
    tc.version += 1
    tc.updated_at = datetime.now(timezone.utc)
    await session.flush()

    await record_audit_log(
        session,
        action="RECORD_UNLOCKED" if is_unlock else "RECORD_STATUS_CHANGED",
        entity_type="tech_card",
        entity_id=str(tc.id),
        user=current_user,
        old_data={"record_status": old_status},
        new_data={
            "record_status": tc.record_status.value,
            **({"reason": payload.reason.strip()} if payload.reason and payload.reason.strip() else {}),
        },
        ip_address=get_client_ip(request),
        summary=f"Изменён статус техкарты «{tc.number}»: {old_status} -> {tc.record_status.value}",
    )
    return TechCardOut.model_validate(tc)


@router.delete("/{tech_card_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_tech_card(
    tech_card_id: uuid.UUID,
    request: Request,
    current_user: User = Depends(require_dept_access(WPS_ALLOWED_DEPTS, SystemRoleEnum.DEPT_ADMIN)),
    session: AsyncSession = Depends(get_db_session),
) -> None:
    tc = (
        await session.execute(select(TechCard).where(TechCard.id == tech_card_id))
    ).scalar_one_or_none()
    if tc is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Техкарта не найдена.")

    assert_can_mutate_record(
        user=current_user,
        record=tc,
        allowed_departments=WPS_ALLOWED_DEPTS,
        operation="delete",
        is_directory=True,
    )

    linked_joints = list(
        (
            await session.execute(
                select(WeldJoint).where(
                    or_(
                        WeldJoint.tech_card_id == tc.id,
                        WeldJoint.tech_card_number == tc.number,
                        WeldJoint.repair_tech_card == tc.number,
                    )
                )
            )
        )
        .scalars()
        .all()
    )
    if linked_joints:
        raise_referential_integrity_error(
            "tech_card",
            f"Невозможно удалить техкарту «{tc.number}»: она указана в {len(linked_joints)} стыках.",
            references_count=len(linked_joints),
        )

    old_snap = orm_snapshot(tc)
    await session.delete(tc)
    await record_audit_log(
        session,
        action="DELETE",
        entity_type="tech_card",
        entity_id=str(tech_card_id),
        user=current_user,
        old_data=old_snap,
        ip_address=get_client_ip(request),
        summary=f"Удалена техкарта «{tc.number}»",
    )
    await event_bus.emit_delta(
        session,
        event="wps.deleted",
        entity_type="tech_card",
        entity_id=tech_card_id,
        version=tc.version,
        updated_by=current_user.login,
        data={"id": str(tech_card_id)},
    )
