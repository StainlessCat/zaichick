from __future__ import annotations

import uuid
from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException, Query, Request, status
from sqlalchemy import or_, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import (
    get_client_ip,
    get_current_user,
    get_db_session,
    require_dept_access,
)
from app.models.enums import DepartmentEnum, RecordStatusEnum, SystemRoleEnum
from app.models.user import User
from app.models.welding_tech import ResponsibleForeman
from app.schemas.domain import (
    PaginatedResponse,
    ResponsibleForemanCreate,
    ResponsibleForemanOut,
    ResponsibleForemanUpdate,
)
from app.services.audit_service import extract_changed_fields, record_audit_log
from app.services.crud_helpers import (
    apply_patch_fields,
    enforce_optimistic_lock,
    orm_snapshot,
)
from app.services.event_bus import event_bus

router = APIRouter(prefix="/api/responsible-foremen", tags=["responsible-foremen"])
FOREMEN_ALLOWED_DEPTS = (DepartmentEnum.OGS, DepartmentEnum.PTO)


@router.get("", response_model=PaginatedResponse[ResponsibleForemanOut])
async def list_responsible_foremen(
    search: str | None = Query(default=None),
    limit: int = Query(default=200, ge=1, le=500),
    offset: int = Query(default=0, ge=0),
    _: User = Depends(get_current_user),
    session: AsyncSession = Depends(get_db_session),
) -> PaginatedResponse[ResponsibleForemanOut]:
    stmt = select(ResponsibleForeman)
    if search:
        pat = f"%{search.strip()}%"
        stmt = stmt.where(
            or_(
                ResponsibleForeman.full_name.ilike(pat),
                ResponsibleForeman.position.ilike(pat),
                ResponsibleForeman.naks_level.ilike(pat),
                ResponsibleForeman.cert_number.ilike(pat),
            )
        )
    all_rows = list(
        (await session.execute(stmt.order_by(ResponsibleForeman.full_name.asc())))
        .scalars()
        .all()
    )
    total = len(all_rows)
    page = all_rows[offset : offset + limit]
    return PaginatedResponse(
        items=[ResponsibleForemanOut.model_validate(item) for item in page],
        total=total,
        limit=limit,
        offset=offset,
    )


@router.post("", response_model=ResponsibleForemanOut, status_code=status.HTTP_201_CREATED)
async def create_responsible_foreman(
    payload: ResponsibleForemanCreate,
    request: Request,
    current_user: User = Depends(require_dept_access(FOREMEN_ALLOWED_DEPTS, SystemRoleEnum.OPERATOR)),
    session: AsyncSession = Depends(get_db_session),
) -> ResponsibleForemanOut:
    clean_name = payload.full_name.strip()
    if not clean_name:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Укажите Фамилию Имя Отчество ответственного лица.",
        )
    now = datetime.now(timezone.utc)
    clean_opo = (
        [
            {"group": g.group.strip().upper(), "points": [p.strip() for p in g.points if p.strip()]}
            for g in payload.opo_groups
            if g.group and g.group.strip()
        ]
        if payload.opo_groups
        else None
    )
    foreman = ResponsibleForeman(
        id=uuid.uuid4(),
        full_name=clean_name,
        position=payload.position.strip(),
        naks_level=payload.naks_level.strip(),
        cert_number=payload.cert_number.strip(),
        cert_date=payload.cert_date,
        naks_expiry_date=payload.naks_expiry_date,
        opo_groups=clean_opo or None,
        record_status=RecordStatusEnum.DRAFT,
        created_by_id=current_user.id,
        version=1,
        created_at=now,
        updated_at=now,
    )
    session.add(foreman)
    await session.flush()

    snapshot = orm_snapshot(foreman, ResponsibleForemanOut)
    await record_audit_log(
        session,
        action="CREATE",
        entity_type="responsible_foreman",
        entity_id=str(foreman.id),
        user=current_user,
        new_data=snapshot,
        ip_address=get_client_ip(request),
        summary=f"Добавлено ответственное лицо «{foreman.full_name}»",
    )
    await event_bus.emit_delta(
        session,
        event="foreman.created",
        entity_type="responsible_foreman",
        entity_id=foreman.id,
        version=foreman.version,
        updated_by=current_user.login,
        data=snapshot,
    )
    return ResponsibleForemanOut.model_validate(foreman)


@router.patch("/{foreman_id}", response_model=ResponsibleForemanOut)
async def update_responsible_foreman(
    foreman_id: uuid.UUID,
    payload: ResponsibleForemanUpdate,
    request: Request,
    current_user: User = Depends(require_dept_access(FOREMEN_ALLOWED_DEPTS, SystemRoleEnum.OPERATOR)),
    session: AsyncSession = Depends(get_db_session),
) -> ResponsibleForemanOut:
    foreman = (
        await session.execute(
            select(ResponsibleForeman).where(ResponsibleForeman.id == foreman_id)
        )
    ).scalar_one_or_none()
    if foreman is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Ответственное лицо не найдено.",
        )

    patch_data = payload.model_dump(exclude_unset=True)
    enforce_optimistic_lock(
        entity_type="responsible_foreman",
        entity_obj=foreman,
        expected_version=payload.version,
        patch_data=patch_data,
        schema_cls=ResponsibleForemanOut,
    )

    for str_field in ("full_name", "position", "naks_level", "cert_number"):
        if str_field in patch_data and isinstance(patch_data[str_field], str):
            patch_data[str_field] = patch_data[str_field].strip()

    if "opo_groups" in patch_data:
        raw_opo = patch_data["opo_groups"]
        if isinstance(raw_opo, list):
            cleaned_opo = [
                {
                    "group": str(g.get("group", "")).strip().upper(),
                    "points": [str(p).strip() for p in (g.get("points") or []) if str(p).strip()],
                }
                for g in raw_opo
                if isinstance(g, dict) and str(g.get("group", "")).strip()
            ]
            patch_data["opo_groups"] = cleaned_opo or None
        else:
            patch_data["opo_groups"] = None

    if "full_name" in patch_data and not patch_data["full_name"]:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Фамилия Имя Отчество не могут быть пустыми.",
        )

    old_snap = orm_snapshot(foreman, ResponsibleForemanOut)
    apply_patch_fields(foreman, patch_data)
    foreman.updated_at = datetime.now(timezone.utc)
    await session.flush()

    new_snap = orm_snapshot(foreman, ResponsibleForemanOut)
    old_diff, new_diff = extract_changed_fields(old_snap, new_snap)
    await record_audit_log(
        session,
        action="UPDATE",
        entity_type="responsible_foreman",
        entity_id=str(foreman.id),
        user=current_user,
        old_data=old_diff,
        new_data=new_diff,
        ip_address=get_client_ip(request),
        summary=f"Обновлено ответственное лицо «{foreman.full_name}» (v{foreman.version})",
    )
    await event_bus.emit_delta(
        session,
        event="foreman.updated",
        entity_type="responsible_foreman",
        entity_id=foreman.id,
        version=foreman.version,
        updated_by=current_user.login,
        data=new_snap,
    )
    return ResponsibleForemanOut.model_validate(foreman)


@router.delete("/{foreman_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_responsible_foreman(
    foreman_id: uuid.UUID,
    request: Request,
    current_user: User = Depends(require_dept_access(FOREMEN_ALLOWED_DEPTS, SystemRoleEnum.OPERATOR)),
    session: AsyncSession = Depends(get_db_session),
) -> None:
    foreman = (
        await session.execute(
            select(ResponsibleForeman).where(ResponsibleForeman.id == foreman_id)
        )
    ).scalar_one_or_none()
    if foreman is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Ответственное лицо не найдено.",
        )

    old_snap = orm_snapshot(foreman)
    await session.delete(foreman)
    await record_audit_log(
        session,
        action="DELETE",
        entity_type="responsible_foreman",
        entity_id=str(foreman_id),
        user=current_user,
        old_data=old_snap,
        ip_address=get_client_ip(request),
        summary=f"Удалено ответственное лицо «{foreman.full_name}»",
    )
    await event_bus.emit_delta(
        session,
        event="foreman.deleted",
        entity_type="responsible_foreman",
        entity_id=foreman_id,
        version=foreman.version,
        updated_by=current_user.login,
        data={"id": str(foreman_id)},
    )
