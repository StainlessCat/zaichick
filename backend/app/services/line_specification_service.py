from __future__ import annotations

import uuid
from datetime import datetime, timezone

from fastapi import HTTPException, status
from sqlalchemy import delete, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.models.enums import DepartmentEnum
from app.models.line import ProjectLine
from app.models.line_specification import LineSpecification, LineSpecificationItem
from app.models.user import User
from app.schemas.line_specification import LineSpecificationOut, LineSpecificationUpsert
from app.services.audit_service import record_audit_log
from app.services.crud_helpers import enforce_optimistic_lock
from app.services.event_bus import publish_domain_event

LINE_SPEC_ALLOWED_DEPTS: tuple[DepartmentEnum, ...] = (
    DepartmentEnum.PTO,
    DepartmentEnum.SK,
    DepartmentEnum.VK,
    DepartmentEnum.OMTO,
)


async def get_line_specification(
    session: AsyncSession,
    line_id: uuid.UUID,
) -> LineSpecificationOut | None:
    stmt = (
        select(LineSpecification)
        .options(selectinload(LineSpecification.items))
        .where(LineSpecification.line_id == line_id)
    )
    record = (await session.execute(stmt)).scalar_one_or_none()
    if record is None:
        return None
    return LineSpecificationOut.model_validate(record)


async def upsert_line_specification(
    session: AsyncSession,
    line_id: uuid.UUID,
    payload: LineSpecificationUpsert,
    *,
    user: User,
    ip_address: str | None = None,
) -> LineSpecificationOut:
    line = (
        await session.execute(select(ProjectLine).where(ProjectLine.id == line_id))
    ).scalar_one_or_none()
    if line is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Технологическая линия не найдена",
        )

    stmt = (
        select(LineSpecification)
        .options(selectinload(LineSpecification.items))
        .where(LineSpecification.line_id == line_id)
    )
    existing = (await session.execute(stmt)).scalar_one_or_none()
    now = datetime.now(timezone.utc)

    if existing is None:
        action = "CREATE"
        old_value = None
        record = LineSpecification(
            line_id=line_id,
            mounting_lead_name=payload.mounting_lead_name.strip(),
            version=1,
            updated_by_id=user.id,
        )
        session.add(record)
        await session.flush()
    else:
        action = "UPDATE"
        if payload.version is not None:
            enforce_optimistic_lock(
                entity_type="line_specification",
                entity_obj=existing,
                expected_version=payload.version,
                patch_data=payload.model_dump(mode="json"),
                schema_cls=LineSpecificationOut,
            )
        old_value = {
            "mounting_lead_name": existing.mounting_lead_name,
            "items_count": len(existing.items),
            "version": existing.version,
        }
        record = existing
        record.mounting_lead_name = payload.mounting_lead_name.strip()
        record.version = int(record.version) + 1
        record.updated_by_id = user.id
        record.updated_at = now
        await session.execute(
            delete(LineSpecificationItem).where(
                LineSpecificationItem.specification_id == record.id
            )
        )
        await session.flush()

    for idx, item_in in enumerate(payload.items):
        session.add(
            LineSpecificationItem(
                specification_id=record.id,
                section_no=item_in.section_no,
                position_number=item_in.position_number.strip(),
                lrv_code=(item_in.lrv_code or "").strip() or None,
                name=item_in.name.strip(),
                size_text=item_in.size_text.strip(),
                pn_text=item_in.pn_text.strip(),
                material_ntd=item_in.material_ntd.strip(),
                quantity_text=item_in.quantity_text.strip(),
                sort_order=item_in.sort_order if item_in.sort_order >= 0 else idx,
            )
        )

    await session.flush()
    reloaded = (
        await session.execute(
            select(LineSpecification)
            .options(selectinload(LineSpecification.items))
            .where(LineSpecification.id == record.id)
        )
    ).scalar_one()

    out = LineSpecificationOut.model_validate(reloaded)
    await record_audit_log(
        session,
        user=user,
        action=action,
        entity_type="line_specification",
        entity_id=str(reloaded.id),
        old_data=old_value,
        new_data={
            "line_id": str(line_id),
            "mounting_lead_name": reloaded.mounting_lead_name,
            "items_count": len(reloaded.items),
            "version": reloaded.version,
        },
        ip_address=ip_address,
        unique_line_id=line.unique_line_id,
        rd_code=line.rd_code,
    )

    await publish_domain_event(
        session,
        event="line_specification.updated",
        entity_type="line_specification",
        entity_id=reloaded.id,
        data=out.model_dump(mode="json"),
        version=reloaded.version,
        updated_by=user.login,
    )
    await session.commit()
    return out
