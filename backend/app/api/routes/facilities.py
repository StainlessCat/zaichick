from __future__ import annotations

import uuid
from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException, Query, Request, status
from sqlalchemy import func, or_, select, update
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload
from sqlalchemy.orm.attributes import flag_modified

from app.api.deps import (
    get_client_ip,
    get_current_user,
    get_db_session,
    require_dept_access,
)
from app.models.enums import DepartmentEnum, SystemRoleEnum
from app.models.facility import CustomWeatherStation, Facility, FacilityRdCode
from app.models.incoming_control import IncomingControlAct
from app.models.joint import WeldJoint
from app.models.lab_request import NdtLabRequestModel
from app.models.line import ProjectLine
from app.models.lrv import LrvItem
from app.models.user import User
from app.models.welding_tech import TechCard, Welder
from app.schemas.domain import (
    CustomWeatherStationIn,
    CustomWeatherStationOut,
    FacilityCreate,
    FacilityOrganizationsMap,
    FacilityOut,
    FacilityRdCodeOut,
    FacilitySvokUpdate,
    FacilityUpdate,
    PaginatedResponse,
)
from app.services.audit_service import extract_changed_fields, record_audit_log
from app.services.crud_helpers import (
    apply_patch_fields,
    enforce_optimistic_lock,
    orm_snapshot,
    raise_duplicate_error,
    raise_referential_integrity_error,
)
from app.services.event_bus import event_bus

router = APIRouter(prefix="/api/facilities", tags=["facilities"])


@router.get("", response_model=PaginatedResponse[FacilityOut])
async def list_facilities(
    search: str | None = Query(default=None),
    limit: int = Query(default=100, ge=1, le=500),
    offset: int = Query(default=0, ge=0),
    _: User = Depends(get_current_user),
    session: AsyncSession = Depends(get_db_session),
) -> PaginatedResponse[FacilityOut]:
    stmt = select(Facility).options(
        selectinload(Facility.rd_codes),
        selectinload(Facility.custom_weather_stations),
    )
    if search:
        pat = f"%{search.strip()}%"
        stmt = stmt.where(
            or_(
                Facility.name.ilike(pat),
                Facility.short_name.ilike(pat),
                Facility.full_name.ilike(pat),
                Facility.project_name.ilike(pat),
                Facility.object_full_name.ilike(pat),
                Facility.sub_object_name.ilike(pat),
                Facility.region.ilike(pat),
                Facility.address.ilike(pat),
            )
        )
    all_rows = list((await session.execute(stmt.order_by(Facility.name.asc()))).scalars().all())
    total = len(all_rows)
    page = all_rows[offset : offset + limit]
    return PaginatedResponse(
        items=[FacilityOut.model_validate(item) for item in page],
        total=total,
        limit=limit,
        offset=offset,
    )


@router.get("/{facility_id}", response_model=FacilityOut)
async def get_facility(
    facility_id: uuid.UUID,
    _: User = Depends(get_current_user),
    session: AsyncSession = Depends(get_db_session),
) -> FacilityOut:
    facility = (
        await session.execute(
            select(Facility)
            .options(
                selectinload(Facility.rd_codes),
                selectinload(Facility.custom_weather_stations),
            )
            .where(Facility.id == facility_id)
        )
    ).scalar_one_or_none()
    if facility is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Объект не найден.")
    return FacilityOut.model_validate(facility)


@router.post("", response_model=FacilityOut, status_code=status.HTTP_201_CREATED)
async def create_facility(
    payload: FacilityCreate,
    request: Request,
    current_user: User = Depends(require_dept_access((DepartmentEnum.PTO,), SystemRoleEnum.DEPT_ADMIN)),
    session: AsyncSession = Depends(get_db_session),
) -> FacilityOut:
    existing = (
        await session.execute(select(Facility).where(Facility.name == payload.name.strip()))
    ).scalar_one_or_none()
    if existing is not None:
        raise_duplicate_error(
            "DUPLICATE_FACILITY_NAME",
            f"Объект «{payload.name.strip()}» уже существует.",
        )

    orgs_dump = payload.organizations.model_dump(by_alias=True)
    has_passport_extras = bool(
        payload.full_name.strip()
        or payload.project_name.strip()
        or payload.object_full_name.strip()
        or payload.sub_object_name.strip()
        or any(
            str(v or "").strip()
            for org in orgs_dump.values()
            if isinstance(org, dict)
            for v in org.values()
        )
    )
    if has_passport_extras and current_user.role != SystemRoleEnum.SUPERADMIN:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Заполнение полного наименования и реквизитов организаций доступно только суперадмину.",
        )

    now = datetime.now(timezone.utc)
    fac_id = uuid.uuid4()
    facility = Facility(
        id=fac_id,
        external_id=payload.external_id,
        name=payload.name.strip(),
        short_name=payload.short_name.strip(),
        full_name=payload.full_name.strip(),
        project_name=payload.project_name.strip(),
        object_full_name=payload.object_full_name.strip(),
        sub_object_name=payload.sub_object_name.strip(),
        organizations=orgs_dump,
        region=payload.region.strip(),
        address=payload.address.strip(),
        latitude=payload.latitude,
        longitude=payload.longitude,
        weather_station=payload.weather_station,
        weather_station_id=payload.weather_station_id,
        weather_station_distance_km=payload.weather_station_distance_km,
        weather_station_source=payload.weather_station_source,
        weather_archive={},
        weather_observations={},
        version=1,
        created_at=now,
        updated_at=now,
    )
    facility.rd_codes = [
        FacilityRdCode(
            id=uuid.uuid4(),
            facility_id=fac_id,
            code=rd.code.strip(),
            title=rd.title.strip(),
            actual_revision=rd.actual_revision.strip(),
            sub_object_name=rd.sub_object_name.strip(),
            contours=list(rd.contours),
        )
        for rd in payload.rd_codes
    ]
    facility.custom_weather_stations = []

    session.add(facility)
    await session.flush()

    snapshot = orm_snapshot(facility, FacilityOut)
    await record_audit_log(
        session,
        action="CREATE",
        entity_type="facility",
        entity_id=str(facility.id),
        user=current_user,
        new_data=snapshot,
        ip_address=get_client_ip(request),
        summary=f"Создан объект «{facility.name}»",
    )
    await event_bus.emit_delta(
        session,
        event="facility.created",
        entity_type="facility",
        entity_id=facility.id,
        version=facility.version,
        updated_by=current_user.login,
        data=snapshot,
    )
    return FacilityOut.model_validate(facility)


_PASSPORT_PROTECTED_FIELDS = frozenset(
    {
        "name",
        "short_name",
        "full_name",
        "project_name",
        "object_full_name",
        "sub_object_name",
        "organizations",
    }
)


async def _cascade_rename_facility_object_name(
    session: AsyncSession,
    facility_id: uuid.UUID,
    old_name: str,
    new_name: str,
) -> None:
    await session.execute(
        update(ProjectLine)
        .where(or_(ProjectLine.facility_id == facility_id, ProjectLine.object_name == old_name))
        .values(object_name=new_name)
    )
    await session.execute(
        update(LrvItem)
        .where(or_(LrvItem.facility_id == facility_id, LrvItem.object_name == old_name))
        .values(object_name=new_name)
    )
    await session.execute(
        update(WeldJoint)
        .where(or_(WeldJoint.facility_id == facility_id, WeldJoint.object_name == old_name))
        .values(object_name=new_name)
    )
    await session.execute(
        update(IncomingControlAct)
        .where(
            or_(
                IncomingControlAct.facility_id == facility_id,
                IncomingControlAct.object_name == old_name,
            )
        )
        .values(object_name=new_name)
    )
    await session.execute(
        update(TechCard)
        .where(
            or_(TechCard.facility_id == facility_id, TechCard.object_name == old_name),
            TechCard.object_name.is_not(None),
            TechCard.object_name != "",
        )
        .values(object_name=new_name)
    )
    await session.execute(
        update(NdtLabRequestModel)
        .where(NdtLabRequestModel.object_name == old_name)
        .values(object_name=new_name)
    )
    welders = (
        await session.execute(select(Welder).where(Welder.admission_sheets.is_not(None)))
    ).scalars().all()
    for welder in welders:
        sheets = welder.admission_sheets
        if not isinstance(sheets, list):
            continue
        changed = False
        next_sheets: list[dict] = []
        for sheet in sheets:
            if isinstance(sheet, dict):
                copied = dict(sheet)
                if copied.get("object_name") == old_name:
                    copied["object_name"] = new_name
                    changed = True
                if copied.get("objectName") == old_name:
                    copied["objectName"] = new_name
                    changed = True
                next_sheets.append(copied)
            else:
                next_sheets.append(sheet)
        if changed:
            welder.admission_sheets = next_sheets
            flag_modified(welder, "admission_sheets")


@router.patch("/{facility_id}", response_model=FacilityOut)
async def update_facility(
    facility_id: uuid.UUID,
    payload: FacilityUpdate,
    request: Request,
    current_user: User = Depends(require_dept_access((DepartmentEnum.PTO,), SystemRoleEnum.DEPT_ADMIN)),
    session: AsyncSession = Depends(get_db_session),
) -> FacilityOut:
    facility = (
        await session.execute(
            select(Facility)
            .options(
                selectinload(Facility.rd_codes),
                selectinload(Facility.custom_weather_stations),
            )
            .where(Facility.id == facility_id)
        )
    ).scalar_one_or_none()
    if facility is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Объект не найден.")

    patch_data = payload.model_dump(exclude_unset=True)
    enforce_optimistic_lock(
        entity_type="facility",
        entity_obj=facility,
        expected_version=payload.version,
        patch_data=patch_data,
        schema_cls=FacilityOut,
    )

    # Check if protected passport fields are actually modified
    passport_changed = False
    for field_name in _PASSPORT_PROTECTED_FIELDS:
        if field_name not in patch_data:
            continue
        incoming_val = patch_data[field_name]
        current_val = getattr(facility, field_name, None)
        if field_name == "organizations":
            norm_inc = FacilityOrganizationsMap.model_validate(incoming_val or {}).model_dump()
            norm_cur = FacilityOrganizationsMap.model_validate(current_val or {}).model_dump()
            if norm_inc != norm_cur:
                passport_changed = True
                break
        elif isinstance(incoming_val, str) and isinstance(current_val, str):
            if incoming_val.strip() != current_val.strip():
                passport_changed = True
                break
        elif incoming_val != current_val:
            passport_changed = True
            break

    if passport_changed and current_user.role != SystemRoleEnum.SUPERADMIN:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Редактирование наименований объекта и реквизитов организаций доступно исключительно суперадмину.",
        )

    for str_field in ("name", "short_name", "full_name", "project_name", "object_full_name", "sub_object_name", "address"):
        if str_field in patch_data and isinstance(patch_data[str_field], str):
            patch_data[str_field] = patch_data[str_field].strip()

    old_name = facility.name
    new_name = patch_data.get("name")
    if "name" in patch_data:
        if not new_name:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail="Рабочее наименование объекта не может быть пустым.",
            )
        if new_name.lower() != old_name.strip().lower():
            duplicate = (
                await session.execute(
                    select(Facility).where(
                        func.lower(func.trim(Facility.name)) == new_name.lower(),
                        Facility.id != facility.id,
                    )
                )
            ).scalar_one_or_none()
            if duplicate is not None:
                raise_duplicate_error(
                    "DUPLICATE_FACILITY_NAME",
                    f"Объект «{new_name}» уже существует.",
                )

    if "organizations" in patch_data:
        patch_data["organizations"] = FacilityOrganizationsMap.model_validate(
            patch_data["organizations"] or {}
        ).model_dump(by_alias=True)

    old_snap = orm_snapshot(facility, FacilityOut)
    apply_patch_fields(facility, patch_data, skip={"rd_codes"})

    if new_name and new_name != old_name:
        await _cascade_rename_facility_object_name(session, facility.id, old_name, new_name)

    if payload.rd_codes is not None:
        existing_by_code = {rc.code.strip(): rc for rc in facility.rd_codes}
        next_rd_codes: list[FacilityRdCode] = []
        for rd in payload.rd_codes:
            code_clean = rd.code.strip()
            existing_rc = existing_by_code.get(code_clean)
            if existing_rc is not None:
                existing_rc.code = code_clean
                existing_rc.title = rd.title.strip()
                if rd.actual_revision:
                    existing_rc.actual_revision = rd.actual_revision.strip()
                existing_rc.sub_object_name = rd.sub_object_name.strip()
                existing_rc.contours = list(rd.contours)
                next_rd_codes.append(existing_rc)
            else:
                next_rd_codes.append(
                    FacilityRdCode(
                        id=uuid.uuid4(),
                        facility_id=facility.id,
                        code=code_clean,
                        title=rd.title.strip(),
                        actual_revision=rd.actual_revision.strip() if rd.actual_revision else "",
                        sub_object_name=rd.sub_object_name.strip(),
                        contours=list(rd.contours),
                    )
                )
        kept_ids = {rc.id for rc in next_rd_codes}
        for old_rc in list(facility.rd_codes):
            if old_rc.id not in kept_ids:
                facility.rd_codes.remove(old_rc)
        await session.flush()
        facility.rd_codes = next_rd_codes
    facility.updated_at = datetime.now(timezone.utc)
    await session.flush()

    new_snap = orm_snapshot(facility, FacilityOut)
    old_diff, new_diff = extract_changed_fields(old_snap, new_snap)
    await record_audit_log(
        session,
        action="UPDATE",
        entity_type="facility",
        entity_id=str(facility.id),
        user=current_user,
        old_data=old_diff,
        new_data=new_diff,
        ip_address=get_client_ip(request),
        summary=(
            f"Переименован объект «{old_name}» → «{facility.name}» (v{facility.version})"
            if new_name and new_name != old_name
            else f"Обновлён паспорт объекта «{facility.name}» (v{facility.version})"
            if passport_changed
            else f"Обновлён объект «{facility.name}» (v{facility.version})"
        ),
    )
    await event_bus.emit_delta(
        session,
        event="facility.updated",
        entity_type="facility",
        entity_id=facility.id,
        version=facility.version,
        updated_by=current_user.login,
        data=new_snap,
    )
    return FacilityOut.model_validate(facility)


@router.get("/{facility_id}/svok", response_model=list[FacilityRdCodeOut])
async def get_facility_svok(
    facility_id: uuid.UUID,
    _: User = Depends(require_dept_access((DepartmentEnum.PTO,), SystemRoleEnum.DEPT_ADMIN)),
    session: AsyncSession = Depends(get_db_session),
) -> list[FacilityRdCodeOut]:
    facility = (
        await session.execute(
            select(Facility)
            .options(selectinload(Facility.rd_codes))
            .where(Facility.id == facility_id)
        )
    ).scalar_one_or_none()
    if facility is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Объект не найден.")
    return [FacilityRdCodeOut.model_validate(rc) for rc in facility.rd_codes]


@router.put("/{facility_id}/svok", response_model=FacilityOut)
async def update_facility_svok(
    facility_id: uuid.UUID,
    payload: FacilitySvokUpdate,
    request: Request,
    current_user: User = Depends(require_dept_access((DepartmentEnum.PTO,), SystemRoleEnum.DEPT_ADMIN)),
    session: AsyncSession = Depends(get_db_session),
) -> FacilityOut:
    facility = (
        await session.execute(
            select(Facility)
            .options(
                selectinload(Facility.rd_codes),
                selectinload(Facility.custom_weather_stations),
            )
            .where(Facility.id == facility_id)
        )
    ).scalar_one_or_none()
    if facility is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Объект не найден.")

    enforce_optimistic_lock(
        entity_type="facility",
        entity_obj=facility,
        expected_version=payload.version,
        patch_data={"rd_codes": [item.model_dump() for item in payload.items]},
        schema_cls=FacilityOut,
    )

    seen_codes: set[str] = set()
    normalized_items: list[tuple[str, str | None, str, str, str]] = []
    for item in payload.items:
        code_clean = item.code.strip()
        if not code_clean:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail="Шифр РД не может быть пустым.",
            )
        norm_key = code_clean.lower()
        if norm_key in seen_codes:
            raise_duplicate_error(
                "DUPLICATE_RD_CODE",
                f"Дублирующийся шифр РД «{code_clean}» в СВОК объекта «{facility.name}».",
            )
        seen_codes.add(norm_key)
        prev_clean = item.previous_code.strip() if item.previous_code else None
        normalized_items.append(
            (
                code_clean,
                prev_clean,
                item.title.strip(),
                item.actual_revision.strip(),
                item.sub_object_name.strip(),
            )
        )

    existing_by_code = {rc.code.strip(): rc for rc in facility.rd_codes}
    kept_old_codes: set[str] = set()
    renames: list[tuple[str, str]] = []
    new_rd_codes: list[FacilityRdCode] = []

    for code_clean, prev_clean, title_clean, rev_clean, sub_obj_clean in normalized_items:
        source_rc = None
        if prev_clean and prev_clean in existing_by_code:
            source_rc = existing_by_code[prev_clean]
            kept_old_codes.add(prev_clean)
            if prev_clean != code_clean:
                renames.append((prev_clean, code_clean))
        elif code_clean in existing_by_code:
            source_rc = existing_by_code[code_clean]
            kept_old_codes.add(code_clean)

        if source_rc is not None:
            source_rc.code = code_clean
            source_rc.title = title_clean
            source_rc.actual_revision = rev_clean
            source_rc.sub_object_name = sub_obj_clean
            new_rd_codes.append(source_rc)
        else:
            new_rd_codes.append(
                FacilityRdCode(
                    id=uuid.uuid4(),
                    facility_id=facility.id,
                    code=code_clean,
                    title=title_clean,
                    actual_revision=rev_clean,
                    sub_object_name=sub_obj_clean,
                    contours=[],
                )
            )

    # Check referential integrity for removed RD codes
    removed_codes = [c for c in existing_by_code if c not in kept_old_codes]
    for rem_code in removed_codes:
        lines_cnt = (
            await session.execute(
                select(func.count())
                .select_from(ProjectLine)
                .where(ProjectLine.facility_id == facility_id, ProjectLine.rd_code == rem_code)
            )
        ).scalar_one()
        lrv_cnt = (
            await session.execute(
                select(func.count())
                .select_from(LrvItem)
                .where(LrvItem.facility_id == facility_id, LrvItem.rd_code == rem_code)
            )
        ).scalar_one()
        joints_cnt = (
            await session.execute(
                select(func.count())
                .select_from(WeldJoint)
                .where(WeldJoint.facility_id == facility_id, WeldJoint.rd_code == rem_code)
            )
        ).scalar_one()
        acts_cnt = (
            await session.execute(
                select(func.count())
                .select_from(IncomingControlAct)
                .where(
                    IncomingControlAct.facility_id == facility_id,
                    IncomingControlAct.rd_code == rem_code,
                )
            )
        ).scalar_one()
        total_refs = int(lines_cnt or 0) + int(lrv_cnt or 0) + int(joints_cnt or 0) + int(acts_cnt or 0)
        if total_refs > 0:
            raise_referential_integrity_error(
                "rd_code",
                (
                    f"Невозможно удалить шифр РД «{rem_code}» из СВОК: "
                    f"на него ссылаются линии ({lines_cnt}), ЛРВ ({lrv_cnt}), стыки ({joints_cnt}) и акты ВК ({acts_cnt})."
                ),
                references_count=total_refs,
            )

    old_snap = orm_snapshot(facility, FacilityOut)

    # Cascade renames of rd_code within this facility
    for old_code, new_code in renames:
        await session.execute(
            update(ProjectLine)
            .where(ProjectLine.facility_id == facility_id, ProjectLine.rd_code == old_code)
            .values(rd_code=new_code)
        )
        await session.execute(
            update(LrvItem)
            .where(LrvItem.facility_id == facility_id, LrvItem.rd_code == old_code)
            .values(rd_code=new_code)
        )
        await session.execute(
            update(WeldJoint)
            .where(WeldJoint.facility_id == facility_id, WeldJoint.rd_code == old_code)
            .values(rd_code=new_code)
        )
        await session.execute(
            update(IncomingControlAct)
            .where(
                IncomingControlAct.facility_id == facility_id,
                IncomingControlAct.rd_code == old_code,
            )
            .values(rd_code=new_code)
        )

    kept_ids = {rc.id for rc in new_rd_codes}
    for old_rc in list(facility.rd_codes):
        if old_rc.id not in kept_ids:
            facility.rd_codes.remove(old_rc)
    await session.flush()
    facility.rd_codes = new_rd_codes
    facility.version += 1
    facility.updated_at = datetime.now(timezone.utc)
    await session.flush()

    new_snap = orm_snapshot(facility, FacilityOut)
    old_diff, new_diff = extract_changed_fields(old_snap, new_snap)
    await record_audit_log(
        session,
        action="UPDATE",
        entity_type="facility_svok",
        entity_id=str(facility.id),
        user=current_user,
        old_data=old_diff,
        new_data=new_diff,
        ip_address=get_client_ip(request),
        summary=f"Обновлён реестр СВОК объекта «{facility.name}» ({len(new_rd_codes)} компл. РД)",
    )
    await event_bus.emit_delta(
        session,
        event="facility.updated",
        entity_type="facility",
        entity_id=facility.id,
        version=facility.version,
        updated_by=current_user.login,
        data=new_snap,
    )
    return FacilityOut.model_validate(facility)


@router.post(
    "/{facility_id}/weather-stations",
    response_model=CustomWeatherStationOut,
    status_code=status.HTTP_201_CREATED,
)
async def add_custom_weather_station(
    facility_id: uuid.UUID,
    payload: CustomWeatherStationIn,
    request: Request,
    current_user: User = Depends(require_dept_access((DepartmentEnum.PTO,), SystemRoleEnum.DEPT_ADMIN)),
    session: AsyncSession = Depends(get_db_session),
) -> CustomWeatherStationOut:
    facility = (
        await session.execute(select(Facility).where(Facility.id == facility_id))
    ).scalar_one_or_none()
    if facility is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Объект не найден.")

    station = CustomWeatherStation(
        id=uuid.uuid4(),
        facility_id=facility_id,
        station_code=payload.station_code.strip(),
        name=payload.name.strip(),
        region=payload.region.strip(),
        latitude=payload.latitude,
        longitude=payload.longitude,
        elevation_m=payload.elevation_m,
        device_model=payload.device_model,
        verification_cert_number=payload.verification_cert_number,
        verification_valid_until=payload.verification_valid_until,
        is_verified=payload.is_verified,
        source=payload.source,
        created_by_id=current_user.id,
        created_at=datetime.now(timezone.utc),
    )
    session.add(station)
    await session.flush()

    await record_audit_log(
        session,
        action="CREATE",
        entity_type="custom_weather_station",
        entity_id=str(station.id),
        user=current_user,
        new_data=orm_snapshot(station),
        ip_address=get_client_ip(request),
        summary=f"Добавлена АМК «{station.name}» для объекта «{facility.name}»",
    )
    return CustomWeatherStationOut.model_validate(station)


@router.delete("/{facility_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_facility(
    facility_id: uuid.UUID,
    request: Request,
    current_user: User = Depends(require_dept_access((DepartmentEnum.PTO,), SystemRoleEnum.DEPT_ADMIN)),
    session: AsyncSession = Depends(get_db_session),
) -> None:
    facility = (
        await session.execute(select(Facility).where(Facility.id == facility_id))
    ).scalar_one_or_none()
    if facility is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Объект не найден.")

    lines_cnt = (
        await session.execute(
            select(func.count()).select_from(ProjectLine).where(ProjectLine.facility_id == facility_id)
        )
    ).scalar_one()
    lrv_cnt = (
        await session.execute(
            select(func.count()).select_from(LrvItem).where(LrvItem.facility_id == facility_id)
        )
    ).scalar_one()
    joints_cnt = (
        await session.execute(
            select(func.count()).select_from(WeldJoint).where(WeldJoint.facility_id == facility_id)
        )
    ).scalar_one()
    total_refs = int(lines_cnt or 0) + int(lrv_cnt or 0) + int(joints_cnt or 0)
    if total_refs > 0:
        raise_referential_integrity_error(
            "facility",
            (
                f"Невозможно удалить объект «{facility.name}»: на него ссылаются "
                f"линии ({lines_cnt}), позиции ЛРВ ({lrv_cnt}) и стыки ({joints_cnt})."
            ),
            references_count=total_refs,
        )

    old_snap = orm_snapshot(facility)
    await session.delete(facility)
    await record_audit_log(
        session,
        action="DELETE",
        entity_type="facility",
        entity_id=str(facility_id),
        user=current_user,
        old_data=old_snap,
        ip_address=get_client_ip(request),
        summary=f"Удалён объект «{facility.name}»",
    )
    await event_bus.emit_delta(
        session,
        event="facility.deleted",
        entity_type="facility",
        entity_id=facility_id,
        version=facility.version,
        updated_by=current_user.login,
        data={"id": str(facility_id)},
    )
