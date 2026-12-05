from __future__ import annotations

import uuid
from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException, Query, Request, status
from sqlalchemy import and_, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import (
    get_client_ip,
    get_current_user,
    get_db_session,
    require_dept_access,
)
from app.models.enums import DepartmentEnum, SystemRoleEnum
from app.models.facility import Facility
from app.models.lab_cycle import (
    LabEquipmentItemModel,
    LabOtkCardModel,
    LabPersonnelModel,
    LabProfileModel,
)
from app.models.user import User
from app.schemas.lab_cycle import (
    LabEquipmentCreate,
    LabEquipmentOut,
    LabEquipmentUpdate,
    LabOtkCardCreate,
    LabOtkCardOut,
    LabOtkCardUpdate,
    LabPersonnelCreate,
    LabPersonnelOut,
    LabPersonnelUpdate,
    LabProfileOut,
    LabProfileUpsert,
)
from app.services.audit_service import extract_changed_fields, record_audit_log
from app.services.crud_helpers import orm_snapshot, raise_duplicate_error
from app.services.event_bus import event_bus
from app.services.lab_conclusions import CANONICAL_LAB_METHODS, normalize_method_token

router = APIRouter(prefix="/api/lab/resources", tags=["lab-resources"])
PIL_DEPTS = (DepartmentEnum.PIL,)


async def _ensure_facility_exists(session: AsyncSession, facility_id: uuid.UUID) -> None:
    found = (
        await session.execute(select(Facility.id).where(Facility.id == facility_id))
    ).scalar_one_or_none()
    if found is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Объект строительства {facility_id} не найден.",
        )


def _normalize_methods_list(methods: list[str] | None) -> list[str]:
    if not methods:
        return []
    res: list[str] = []
    seen: set[str] = set()
    for raw in methods:
        m = normalize_method_token(raw)
        if m in CANONICAL_LAB_METHODS and m not in seen:
            seen.add(m)
            res.append(m)
    return res


# ---------------------------------------------------------------------------
# Lab Profile (Паспорт ЛНК и реквизиты Заказчик/Подрядчик)
# ---------------------------------------------------------------------------
@router.get("/profile", response_model=LabProfileOut | None)
async def get_lab_profile(
    facility_id: uuid.UUID = Query(...),
    _: User = Depends(get_current_user),
    session: AsyncSession = Depends(get_db_session),
) -> LabProfileOut | None:
    profile = (
        await session.execute(
            select(LabProfileModel).where(LabProfileModel.facility_id == facility_id)
        )
    ).scalar_one_or_none()
    if profile is None:
        return None
    return LabProfileOut.model_validate(profile)


@router.put("/profile", response_model=LabProfileOut)
async def upsert_lab_profile(
    payload: LabProfileUpsert,
    request: Request,
    current_user: User = Depends(require_dept_access(PIL_DEPTS, SystemRoleEnum.OPERATOR)),
    session: AsyncSession = Depends(get_db_session),
) -> LabProfileOut:
    await _ensure_facility_exists(session, payload.facility_id)
    now = datetime.now(timezone.utc)
    existing = (
        await session.execute(
            select(LabProfileModel).where(LabProfileModel.facility_id == payload.facility_id)
        )
    ).scalar_one_or_none()

    if existing is None:
        profile = LabProfileModel(
            id=uuid.uuid4(),
            facility_id=payload.facility_id,
            lab_name=payload.lab_name.strip(),
            attestation_number=payload.attestation_number.strip(),
            attestation_valid_until=payload.attestation_valid_until,
            lab_head=payload.lab_head.strip(),
            customer_name=payload.customer_name.strip(),
            contractor_name=payload.contractor_name.strip(),
            default_ntd=payload.default_ntd.strip() or "СТО Газпром 15-1.3-004-2023",
            notes=payload.notes.strip() if payload.notes else None,
            version=1,
            created_at=now,
            updated_at=now,
        )
        session.add(profile)
        await session.flush()
        await session.refresh(profile)
        out = LabProfileOut.model_validate(profile)
        await record_audit_log(
            session,
            user=current_user,
            entity_type="lab_profile",
            entity_id=profile.id,
            action="CREATE",
            old_data=None,
            new_data=orm_snapshot(profile),
            ip_address=get_client_ip(request),
            summary=f"Создан паспорт ЛНК «{profile.lab_name or profile.attestation_number}»",
        )
    else:
        old_snap = orm_snapshot(existing)
        existing.lab_name = payload.lab_name.strip()
        existing.attestation_number = payload.attestation_number.strip()
        existing.attestation_valid_until = payload.attestation_valid_until
        existing.lab_head = payload.lab_head.strip()
        existing.customer_name = payload.customer_name.strip()
        existing.contractor_name = payload.contractor_name.strip()
        existing.default_ntd = payload.default_ntd.strip() or "СТО Газпром 15-1.3-004-2023"
        existing.notes = payload.notes.strip() if payload.notes else None
        existing.version += 1
        existing.updated_at = now
        await session.flush()
        await session.refresh(existing)
        out = LabProfileOut.model_validate(existing)
        diff_old, diff_new = extract_changed_fields(old_snap, orm_snapshot(existing))
        if diff_old or diff_new:
            await record_audit_log(
                session,
                user=current_user,
                entity_type="lab_profile",
                entity_id=existing.id,
                action="UPDATE",
                old_data=diff_old,
                new_data=diff_new,
                ip_address=get_client_ip(request),
                summary=f"Обновлён паспорт ЛНК «{existing.lab_name or existing.attestation_number}»",
            )

    await event_bus.emit_delta(
        session,
        event="lab_resource.updated",
        entity_type="lab_profile",
        entity_id=str(out.id),
        version=out.version,
        updated_by=current_user.full_name or current_user.login,
        data=out.model_dump(mode="json"),
    )
    return out


# ---------------------------------------------------------------------------
# Lab Personnel (Аттестованные специалисты НК)
# ---------------------------------------------------------------------------
@router.get("/personnel", response_model=list[LabPersonnelOut])
async def list_lab_personnel(
    facility_id: uuid.UUID | None = Query(default=None),
    _: User = Depends(get_current_user),
    session: AsyncSession = Depends(get_db_session),
) -> list[LabPersonnelOut]:
    stmt = select(LabPersonnelModel)
    if facility_id is not None:
        stmt = stmt.where(LabPersonnelModel.facility_id == facility_id)
    rows = (await session.execute(stmt.order_by(LabPersonnelModel.full_name.asc()))).scalars().all()
    return [LabPersonnelOut.model_validate(r) for r in rows]


@router.post("/personnel", response_model=LabPersonnelOut, status_code=status.HTTP_201_CREATED)
async def create_lab_personnel(
    payload: LabPersonnelCreate,
    request: Request,
    current_user: User = Depends(require_dept_access(PIL_DEPTS, SystemRoleEnum.OPERATOR)),
    session: AsyncSession = Depends(get_db_session),
) -> LabPersonnelOut:
    await _ensure_facility_exists(session, payload.facility_id)
    now = datetime.now(timezone.utc)
    item = LabPersonnelModel(
        id=uuid.uuid4(),
        facility_id=payload.facility_id,
        full_name=payload.full_name.strip(),
        cert_level=payload.cert_level.strip() or "II",
        cert_number=payload.cert_number.strip(),
        cert_expiry=payload.cert_expiry,
        experience_years=payload.experience_years,
        allowed_methods=_normalize_methods_list(payload.allowed_methods),
        can_conduct=payload.can_conduct,
        can_issue_conclusion=payload.can_issue_conclusion,
        is_active=payload.is_active,
        notes=payload.notes.strip() if payload.notes else None,
        created_at=now,
        updated_at=now,
    )
    session.add(item)
    await session.flush()
    await session.refresh(item)
    out = LabPersonnelOut.model_validate(item)
    await record_audit_log(
        session,
        user=current_user,
        entity_type="lab_personnel",
        entity_id=item.id,
        action="CREATE",
        new_data=orm_snapshot(item),
        ip_address=get_client_ip(request),
        summary=f"Добавлен специалист ЛНК «{item.full_name}»",
    )
    await event_bus.emit_delta(
        session,
        event="lab_resource.updated",
        entity_type="lab_personnel",
        entity_id=str(item.id),
        version=1,
        updated_by=current_user.full_name or current_user.login,
        data=out.model_dump(mode="json"),
    )
    return out


@router.patch("/personnel/{person_id}", response_model=LabPersonnelOut)
async def update_lab_personnel(
    person_id: uuid.UUID,
    payload: LabPersonnelUpdate,
    request: Request,
    current_user: User = Depends(require_dept_access(PIL_DEPTS, SystemRoleEnum.OPERATOR)),
    session: AsyncSession = Depends(get_db_session),
) -> LabPersonnelOut:
    item = (
        await session.execute(select(LabPersonnelModel).where(LabPersonnelModel.id == person_id))
    ).scalar_one_or_none()
    if item is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Специалист ЛНК не найден.")

    old_snap = orm_snapshot(item)
    patch = payload.model_dump(exclude_unset=True)
    if "full_name" in patch and patch["full_name"] is not None:
        patch["full_name"] = patch["full_name"].strip()
    if "cert_number" in patch and patch["cert_number"] is not None:
        patch["cert_number"] = patch["cert_number"].strip()
    if "allowed_methods" in patch:
        patch["allowed_methods"] = _normalize_methods_list(patch["allowed_methods"])
    for k, v in patch.items():
        if hasattr(item, k):
            setattr(item, k, v)
    item.updated_at = datetime.now(timezone.utc)
    await session.flush()
    await session.refresh(item)

    out = LabPersonnelOut.model_validate(item)
    diff_old, diff_new = extract_changed_fields(old_snap, orm_snapshot(item))
    if diff_old or diff_new:
        await record_audit_log(
            session,
            user=current_user,
            entity_type="lab_personnel",
            entity_id=item.id,
            action="UPDATE",
            old_data=diff_old,
            new_data=diff_new,
            ip_address=get_client_ip(request),
            summary=f"Обновлён специалист ЛНК «{item.full_name}»",
        )
    await event_bus.emit_delta(
        session,
        event="lab_resource.updated",
        entity_type="lab_personnel",
        entity_id=str(item.id),
        version=1,
        updated_by=current_user.full_name or current_user.login,
        data=out.model_dump(mode="json"),
    )
    return out


@router.delete("/personnel/{person_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_lab_personnel(
    person_id: uuid.UUID,
    request: Request,
    current_user: User = Depends(require_dept_access(PIL_DEPTS, SystemRoleEnum.OPERATOR)),
    session: AsyncSession = Depends(get_db_session),
) -> None:
    item = (
        await session.execute(select(LabPersonnelModel).where(LabPersonnelModel.id == person_id))
    ).scalar_one_or_none()
    if item is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Специалист ЛНК не найден.")
    old_snap = orm_snapshot(item)
    name = item.full_name
    await session.delete(item)
    await session.flush()
    await record_audit_log(
        session,
        user=current_user,
        entity_type="lab_personnel",
        entity_id=person_id,
        action="DELETE",
        old_data=old_snap,
        ip_address=get_client_ip(request),
        summary=f"Удалён специалист ЛНК «{name}»",
    )
    await event_bus.emit_delta(
        session,
        event="lab_resource.deleted",
        entity_type="lab_personnel",
        entity_id=str(person_id),
        version=1,
        updated_by=current_user.full_name or current_user.login,
        data={"deleted": True},
    )


# ---------------------------------------------------------------------------
# Lab Equipment, Calibration Blocks (НО) & Consumables
# ---------------------------------------------------------------------------
@router.get("/equipment", response_model=list[LabEquipmentOut])
async def list_lab_equipment(
    facility_id: uuid.UUID | None = Query(default=None),
    method: str | None = Query(default=None),
    category: str | None = Query(default=None),
    _: User = Depends(get_current_user),
    session: AsyncSession = Depends(get_db_session),
) -> list[LabEquipmentOut]:
    stmt = select(LabEquipmentItemModel)
    if facility_id is not None:
        stmt = stmt.where(LabEquipmentItemModel.facility_id == facility_id)
    if method:
        stmt = stmt.where(LabEquipmentItemModel.method == normalize_method_token(method))
    if category:
        stmt = stmt.where(LabEquipmentItemModel.category == category.strip())
    rows = (
        await session.execute(
            stmt.order_by(LabEquipmentItemModel.method.asc(), LabEquipmentItemModel.name.asc())
        )
    ).scalars().all()
    return [LabEquipmentOut.model_validate(r) for r in rows]


@router.post("/equipment", response_model=LabEquipmentOut, status_code=status.HTTP_201_CREATED)
async def create_lab_equipment(
    payload: LabEquipmentCreate,
    request: Request,
    current_user: User = Depends(require_dept_access(PIL_DEPTS, SystemRoleEnum.OPERATOR)),
    session: AsyncSession = Depends(get_db_session),
) -> LabEquipmentOut:
    await _ensure_facility_exists(session, payload.facility_id)
    now = datetime.now(timezone.utc)
    item = LabEquipmentItemModel(
        id=uuid.uuid4(),
        facility_id=payload.facility_id,
        category=payload.category.strip(),
        method=normalize_method_token(payload.method),
        name=payload.name.strip(),
        serial_or_batch=payload.serial_or_batch.strip(),
        params_json=dict(payload.params_json or {}),
        calibration_date=payload.calibration_date,
        valid_until=payload.valid_until,
        temp_range=payload.temp_range.strip() if payload.temp_range else None,
        is_active=payload.is_active,
        notes=payload.notes.strip() if payload.notes else None,
        created_at=now,
        updated_at=now,
    )
    session.add(item)
    await session.flush()
    await session.refresh(item)
    out = LabEquipmentOut.model_validate(item)
    await record_audit_log(
        session,
        user=current_user,
        entity_type="lab_equipment",
        entity_id=item.id,
        action="CREATE",
        new_data=orm_snapshot(item),
        ip_address=get_client_ip(request),
        summary=f"Добавлено средство контроля ЛНК «{item.name}» ({item.method})",
    )
    await event_bus.emit_delta(
        session,
        event="lab_resource.updated",
        entity_type="lab_equipment",
        entity_id=str(item.id),
        version=1,
        updated_by=current_user.full_name or current_user.login,
        data=out.model_dump(mode="json"),
    )
    return out


@router.patch("/equipment/{item_id}", response_model=LabEquipmentOut)
async def update_lab_equipment(
    item_id: uuid.UUID,
    payload: LabEquipmentUpdate,
    request: Request,
    current_user: User = Depends(require_dept_access(PIL_DEPTS, SystemRoleEnum.OPERATOR)),
    session: AsyncSession = Depends(get_db_session),
) -> LabEquipmentOut:
    item = (
        await session.execute(select(LabEquipmentItemModel).where(LabEquipmentItemModel.id == item_id))
    ).scalar_one_or_none()
    if item is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Позиция оборудования ЛНК не найдена.")

    old_snap = orm_snapshot(item)
    patch = payload.model_dump(exclude_unset=True)
    if "method" in patch and patch["method"] is not None:
        patch["method"] = normalize_method_token(patch["method"])
    if "name" in patch and patch["name"] is not None:
        patch["name"] = patch["name"].strip()
    if "serial_or_batch" in patch and patch["serial_or_batch"] is not None:
        patch["serial_or_batch"] = patch["serial_or_batch"].strip()
    for k, v in patch.items():
        if hasattr(item, k):
            setattr(item, k, v)
    item.updated_at = datetime.now(timezone.utc)
    await session.flush()
    await session.refresh(item)
    out = LabEquipmentOut.model_validate(item)
    diff_old, diff_new = extract_changed_fields(old_snap, orm_snapshot(item))
    if diff_old or diff_new:
        await record_audit_log(
            session,
            user=current_user,
            entity_type="lab_equipment",
            entity_id=item.id,
            action="UPDATE",
            old_data=diff_old,
            new_data=diff_new,
            ip_address=get_client_ip(request),
            summary=f"Обновлено средство контроля ЛНК «{item.name}»",
        )
    await event_bus.emit_delta(
        session,
        event="lab_resource.updated",
        entity_type="lab_equipment",
        entity_id=str(item.id),
        version=1,
        updated_by=current_user.full_name or current_user.login,
        data=out.model_dump(mode="json"),
    )
    return out


@router.delete("/equipment/{item_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_lab_equipment(
    item_id: uuid.UUID,
    request: Request,
    current_user: User = Depends(require_dept_access(PIL_DEPTS, SystemRoleEnum.OPERATOR)),
    session: AsyncSession = Depends(get_db_session),
) -> None:
    item = (
        await session.execute(select(LabEquipmentItemModel).where(LabEquipmentItemModel.id == item_id))
    ).scalar_one_or_none()
    if item is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Позиция оборудования ЛНК не найдена.")
    old_snap = orm_snapshot(item)
    name = item.name
    await session.delete(item)
    await session.flush()
    await record_audit_log(
        session,
        user=current_user,
        entity_type="lab_equipment",
        entity_id=item_id,
        action="DELETE",
        old_data=old_snap,
        ip_address=get_client_ip(request),
        summary=f"Удалено средство контроля ЛНК «{name}»",
    )
    await event_bus.emit_delta(
        session,
        event="lab_resource.deleted",
        entity_type="lab_equipment",
        entity_id=str(item_id),
        version=1,
        updated_by=current_user.full_name or current_user.login,
        data={"deleted": True},
    )


# ---------------------------------------------------------------------------
# OTK NK Cards (Операционные технологические карты контроля)
# ---------------------------------------------------------------------------
@router.get("/otk-cards", response_model=list[LabOtkCardOut])
async def list_lab_otk_cards(
    facility_id: uuid.UUID | None = Query(default=None),
    method: str | None = Query(default=None),
    _: User = Depends(get_current_user),
    session: AsyncSession = Depends(get_db_session),
) -> list[LabOtkCardOut]:
    stmt = select(LabOtkCardModel)
    if facility_id is not None:
        stmt = stmt.where(LabOtkCardModel.facility_id == facility_id)
    if method:
        stmt = stmt.where(LabOtkCardModel.method == normalize_method_token(method))
    rows = (await session.execute(stmt.order_by(LabOtkCardModel.otk_code.asc()))).scalars().all()
    return [LabOtkCardOut.model_validate(r) for r in rows]


@router.post("/otk-cards", response_model=LabOtkCardOut, status_code=status.HTTP_201_CREATED)
async def create_lab_otk_card(
    payload: LabOtkCardCreate,
    request: Request,
    current_user: User = Depends(require_dept_access(PIL_DEPTS, SystemRoleEnum.OPERATOR)),
    session: AsyncSession = Depends(get_db_session),
) -> LabOtkCardOut:
    await _ensure_facility_exists(session, payload.facility_id)
    code = payload.otk_code.strip()
    dup = (
        await session.execute(
            select(LabOtkCardModel.id).where(
                and_(
                    LabOtkCardModel.facility_id == payload.facility_id,
                    LabOtkCardModel.otk_code == code,
                )
            )
        )
    ).scalar_one_or_none()
    if dup is not None:
        raise_duplicate_error("DUPLICATE_OTK_CODE", f"Карта ОТК НК с шифром «{code}» уже существует.")

    now = datetime.now(timezone.utc)
    card = LabOtkCardModel(
        id=uuid.uuid4(),
        facility_id=payload.facility_id,
        otk_code=code,
        title=payload.title.strip(),
        method=normalize_method_token(payload.method),
        quality_level=payload.quality_level.strip() or "А",
        min_diameter_mm=payload.min_diameter_mm,
        max_diameter_mm=payload.max_diameter_mm,
        min_wall_mm=payload.min_wall_mm,
        max_wall_mm=payload.max_wall_mm,
        steel_groups=payload.steel_groups.strip() if payload.steel_groups else None,
        welding_type=payload.welding_type.strip() if payload.welding_type else None,
        edge_prep=payload.edge_prep.strip() if payload.edge_prep else None,
        sensitivity_spec=payload.sensitivity_spec.strip() if payload.sensitivity_spec else None,
        default_equipment_ids=list(payload.default_equipment_ids or []),
        notes=payload.notes.strip() if payload.notes else None,
        created_at=now,
        updated_at=now,
    )
    session.add(card)
    await session.flush()
    await session.refresh(card)
    out = LabOtkCardOut.model_validate(card)
    await record_audit_log(
        session,
        user=current_user,
        entity_type="lab_otk_card",
        entity_id=card.id,
        action="CREATE",
        new_data=orm_snapshot(card),
        ip_address=get_client_ip(request),
        summary=f"Добавлена карта ОТК НК «{card.otk_code}» ({card.method})",
    )
    await event_bus.emit_delta(
        session,
        event="lab_resource.updated",
        entity_type="lab_otk_card",
        entity_id=str(card.id),
        version=1,
        updated_by=current_user.full_name or current_user.login,
        data=out.model_dump(mode="json"),
    )
    return out


@router.patch("/otk-cards/{card_id}", response_model=LabOtkCardOut)
async def update_lab_otk_card(
    card_id: uuid.UUID,
    payload: LabOtkCardUpdate,
    request: Request,
    current_user: User = Depends(require_dept_access(PIL_DEPTS, SystemRoleEnum.OPERATOR)),
    session: AsyncSession = Depends(get_db_session),
) -> LabOtkCardOut:
    card = (
        await session.execute(select(LabOtkCardModel).where(LabOtkCardModel.id == card_id))
    ).scalar_one_or_none()
    if card is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Карта ОТК НК не найдена.")

    old_snap = orm_snapshot(card)
    patch = payload.model_dump(exclude_unset=True)
    if "otk_code" in patch and patch["otk_code"] is not None:
        patch["otk_code"] = patch["otk_code"].strip()
    if "method" in patch and patch["method"] is not None:
        patch["method"] = normalize_method_token(patch["method"])
    for k, v in patch.items():
        if hasattr(card, k):
            setattr(card, k, v)
    card.updated_at = datetime.now(timezone.utc)
    await session.flush()
    await session.refresh(card)
    out = LabOtkCardOut.model_validate(card)
    diff_old, diff_new = extract_changed_fields(old_snap, orm_snapshot(card))
    if diff_old or diff_new:
        await record_audit_log(
            session,
            user=current_user,
            entity_type="lab_otk_card",
            entity_id=card.id,
            action="UPDATE",
            old_data=diff_old,
            new_data=diff_new,
            ip_address=get_client_ip(request),
            summary=f"Обновлена карта ОТК НК «{card.otk_code}»",
        )
    await event_bus.emit_delta(
        session,
        event="lab_resource.updated",
        entity_type="lab_otk_card",
        entity_id=str(card.id),
        version=1,
        updated_by=current_user.full_name or current_user.login,
        data=out.model_dump(mode="json"),
    )
    return out


@router.delete("/otk-cards/{card_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_lab_otk_card(
    card_id: uuid.UUID,
    request: Request,
    current_user: User = Depends(require_dept_access(PIL_DEPTS, SystemRoleEnum.OPERATOR)),
    session: AsyncSession = Depends(get_db_session),
) -> None:
    card = (
        await session.execute(select(LabOtkCardModel).where(LabOtkCardModel.id == card_id))
    ).scalar_one_or_none()
    if card is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Карта ОТК НК не найдена.")
    old_snap = orm_snapshot(card)
    code = card.otk_code
    await session.delete(card)
    await session.flush()
    await record_audit_log(
        session,
        user=current_user,
        entity_type="lab_otk_card",
        entity_id=card_id,
        action="DELETE",
        old_data=old_snap,
        ip_address=get_client_ip(request),
        summary=f"Удалена карта ОТК НК «{code}»",
    )
    await event_bus.emit_delta(
        session,
        event="lab_resource.deleted",
        entity_type="lab_otk_card",
        entity_id=str(card_id),
        version=1,
        updated_by=current_user.full_name or current_user.login,
        data={"deleted": True},
    )
