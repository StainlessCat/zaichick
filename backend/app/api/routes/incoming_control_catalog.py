from __future__ import annotations

import uuid
from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import get_current_user, get_db_session, require_dept_access
from app.models.enums import DepartmentEnum, SystemRoleEnum
from app.models.incoming_control import IncomingControlResponsiblePerson
from app.models.settings import AppSetting
from app.models.user import User
from app.schemas.incoming_control import (
    IncomingControlHeaderDefaults,
    ResponsiblePersonCreate,
    ResponsiblePersonOut,
    ResponsiblePersonUpdate,
)

router = APIRouter(prefix="/api/incoming-control", tags=["incoming-control-catalog"])
IC_ALLOWED_DEPTS = (DepartmentEnum.VK, DepartmentEnum.OMTO)


def _assert_ic_section_read(user: User) -> None:
    if user.role == SystemRoleEnum.SUPERADMIN or user.department in IC_ALLOWED_DEPTS:
        return
    raise HTTPException(
        status_code=status.HTTP_403_FORBIDDEN,
        detail="Доступ к справочнику ответственных лиц ВК разрешён только сотрудникам отделов ВК и ОМТО.",
    )


def _header_defaults_key(facility_id: uuid.UUID) -> str:
    return f"ic_header_defaults:{facility_id}"


# ---------------------------------------------------------------------------
# Responsible Persons Catalog (scoped per facility)
# ---------------------------------------------------------------------------
@router.get("/responsible-persons", response_model=list[ResponsiblePersonOut])
async def list_responsible_persons(
    facility_id: uuid.UUID | None = Query(default=None),
    current_user: User = Depends(get_current_user),
    session: AsyncSession = Depends(get_db_session),
) -> list[ResponsiblePersonOut]:
    _assert_ic_section_read(current_user)
    stmt = select(IncomingControlResponsiblePerson)
    if facility_id is not None:
        stmt = stmt.where(IncomingControlResponsiblePerson.facility_id == facility_id)
    rows = list(
        (
            await session.execute(
                stmt.order_by(
                    IncomingControlResponsiblePerson.organization.asc(),
                    IncomingControlResponsiblePerson.full_name.asc(),
                )
            )
        )
        .scalars()
        .all()
    )
    return [ResponsiblePersonOut.model_validate(r) for r in rows]


@router.post(
    "/responsible-persons",
    response_model=ResponsiblePersonOut,
    status_code=status.HTTP_201_CREATED,
)
async def create_responsible_person(
    payload: ResponsiblePersonCreate,
    current_user: User = Depends(require_dept_access(IC_ALLOWED_DEPTS, SystemRoleEnum.OPERATOR)),
    session: AsyncSession = Depends(get_db_session),
) -> ResponsiblePersonOut:
    now = datetime.now(timezone.utc)
    person = IncomingControlResponsiblePerson(
        id=uuid.uuid4(),
        facility_id=payload.facility_id,
        organization=payload.organization.strip(),
        position=payload.position.strip(),
        full_name=payload.full_name.strip(),
        role_label=(payload.role_label or "").strip(),
        created_by_id=current_user.id,
        created_at=now,
        updated_at=now,
    )
    session.add(person)
    await session.flush()
    return ResponsiblePersonOut.model_validate(person)


@router.patch("/responsible-persons/{person_id}", response_model=ResponsiblePersonOut)
async def update_responsible_person(
    person_id: uuid.UUID,
    payload: ResponsiblePersonUpdate,
    _: User = Depends(require_dept_access(IC_ALLOWED_DEPTS, SystemRoleEnum.OPERATOR)),
    session: AsyncSession = Depends(get_db_session),
) -> ResponsiblePersonOut:
    person = (
        await session.execute(
            select(IncomingControlResponsiblePerson).where(
                IncomingControlResponsiblePerson.id == person_id
            )
        )
    ).scalar_one_or_none()
    if person is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Запись ответственного лица не найдена.",
        )

    if payload.organization is not None:
        person.organization = payload.organization.strip()
    if payload.position is not None:
        person.position = payload.position.strip()
    if payload.full_name is not None:
        person.full_name = payload.full_name.strip()
    if payload.role_label is not None:
        person.role_label = payload.role_label.strip()
    person.updated_at = datetime.now(timezone.utc)
    await session.flush()
    return ResponsiblePersonOut.model_validate(person)


@router.delete("/responsible-persons/{person_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_responsible_person(
    person_id: uuid.UUID,
    _: User = Depends(require_dept_access(IC_ALLOWED_DEPTS, SystemRoleEnum.OPERATOR)),
    session: AsyncSession = Depends(get_db_session),
) -> None:
    person = (
        await session.execute(
            select(IncomingControlResponsiblePerson).where(
                IncomingControlResponsiblePerson.id == person_id
            )
        )
    ).scalar_one_or_none()
    if person is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Запись ответственного лица не найдена.",
        )
    await session.delete(person)
    await session.flush()


# ---------------------------------------------------------------------------
# Per-facility prefilled act header requisites
# ---------------------------------------------------------------------------
@router.get("/header-defaults", response_model=IncomingControlHeaderDefaults)
async def get_header_defaults(
    facility_id: uuid.UUID = Query(...),
    current_user: User = Depends(get_current_user),
    session: AsyncSession = Depends(get_db_session),
) -> IncomingControlHeaderDefaults:
    _assert_ic_section_read(current_user)
    setting = (
        await session.execute(
            select(AppSetting).where(AppSetting.key == _header_defaults_key(facility_id))
        )
    ).scalar_one_or_none()
    if setting is None or not isinstance(setting.value_json, dict):
        return IncomingControlHeaderDefaults()
    return IncomingControlHeaderDefaults.model_validate(setting.value_json)


@router.put("/header-defaults", response_model=IncomingControlHeaderDefaults)
async def save_header_defaults(
    payload: IncomingControlHeaderDefaults,
    facility_id: uuid.UUID = Query(...),
    _: User = Depends(require_dept_access(IC_ALLOWED_DEPTS, SystemRoleEnum.OPERATOR)),
    session: AsyncSession = Depends(get_db_session),
) -> IncomingControlHeaderDefaults:
    key = _header_defaults_key(facility_id)
    cleaned = IncomingControlHeaderDefaults(
        org_ministry=payload.org_ministry.strip(),
        org_trust=payload.org_trust.strip(),
        org_smu=payload.org_smu.strip(),
        org_site=payload.org_site.strip(),
        construction_project=payload.construction_project.strip(),
        construction_object=payload.construction_object.strip(),
        pipeline_binding=payload.pipeline_binding.strip(),
    )
    now = datetime.now(timezone.utc)
    existing = (
        await session.execute(select(AppSetting).where(AppSetting.key == key))
    ).scalar_one_or_none()
    if existing is None:
        session.add(
            AppSetting(
                key=key,
                value_json=cleaned.model_dump(mode="json"),
                updated_at=now,
            )
        )
    else:
        existing.value_json = cleaned.model_dump(mode="json")
        existing.updated_at = now
    await session.flush()
    return cleaned
