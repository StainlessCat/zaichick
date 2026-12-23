from __future__ import annotations

import uuid
from datetime import datetime, timezone

from fastapi import HTTPException, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.aosr import AosrAct
from app.models.enums import DepartmentEnum
from app.models.line import ProjectLine
from app.models.user import User
from app.schemas.aosr import AosrActOut, AosrActUpsert
from app.services.audit_service import record_audit_log
from app.services.crud_helpers import enforce_optimistic_lock
from app.services.event_bus import publish_domain_event

AOSR_ALLOWED_DEPTS: tuple[DepartmentEnum, ...] = (
    DepartmentEnum.PTO,
    DepartmentEnum.SK,
    DepartmentEnum.OGS,
)


async def get_aosr_by_line(
    session: AsyncSession,
    line_id: uuid.UUID,
) -> AosrActOut | None:
    record = (
        await session.execute(select(AosrAct).where(AosrAct.line_id == line_id))
    ).scalar_one_or_none()
    if record is None:
        return None
    return AosrActOut.model_validate(record)


async def upsert_aosr_by_line(
    session: AsyncSession,
    line_id: uuid.UUID,
    payload: AosrActUpsert,
    *,
    user: User,
    ip_address: str | None = None,
) -> AosrActOut:
    line = (
        await session.execute(select(ProjectLine).where(ProjectLine.id == line_id))
    ).scalar_one_or_none()
    if line is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Технологическая линия не найдена",
        )

    existing = (
        await session.execute(select(AosrAct).where(AosrAct.line_id == line_id))
    ).scalar_one_or_none()
    now = datetime.now(timezone.utc)

    if existing is None:
        action = "CREATE"
        old_data = None
        record = AosrAct(
            line_id=line_id,
            act_number=payload.act_number.strip(),
            act_date=payload.act_date.strip(),
            work_mode=payload.work_mode,
            payload_json=payload.payload_json or {},
            version=1,
            updated_by_id=user.id,
            created_at=now,
            updated_at=now,
        )
        session.add(record)
        await session.flush()
    else:
        action = "UPDATE"
        if payload.version is not None:
            enforce_optimistic_lock(
                entity_type="aosr_act",
                entity_obj=existing,
                expected_version=payload.version,
                patch_data=payload.model_dump(mode="json"),
                schema_cls=AosrActOut,
            )
        old_data = {
            "act_number": existing.act_number,
            "act_date": existing.act_date,
            "work_mode": existing.work_mode,
            "version": existing.version,
        }
        record = existing
        record.act_number = payload.act_number.strip()
        record.act_date = payload.act_date.strip()
        record.work_mode = payload.work_mode
        record.payload_json = payload.payload_json or {}
        record.version = int(existing.version) + 1
        record.updated_by_id = user.id
        record.updated_at = now
        await session.flush()

    await record_audit_log(
        session,
        action=action,
        entity_type="aosr_act",
        entity_id=str(record.id),
        user=user,
        old_data=old_data,
        new_data={
            "line_id": str(line_id),
            "act_number": record.act_number,
            "act_date": record.act_date,
            "work_mode": record.work_mode,
            "version": record.version,
        },
        ip_address=ip_address,
        summary=f"АОСР № {record.act_number or 'б/н'} по линии «{line.line_number}»",
    )

    out = AosrActOut.model_validate(record)
    await publish_domain_event(
        session,
        event="aosr.updated",
        entity_type="aosr_act",
        entity_id=record.id,
        data=out.model_dump(mode="json"),
        version=record.version,
        updated_by=user.login,
    )
    return out
