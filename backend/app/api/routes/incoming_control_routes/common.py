from __future__ import annotations

import uuid

from fastapi import APIRouter, HTTPException, status
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import defer, selectinload

from app.models.enums import DepartmentEnum, SystemRoleEnum
from app.models.incoming_control import (
    IncomingControlAct,
    IncomingControlActDocLink,
    IncomingControlActItem,
    IncomingControlDocument,
)
from app.models.lrv import LrvItem
from app.models.user import User
from app.schemas.incoming_control import (
    IncomingControlActItemIn,
    IncomingControlActOut,
    IncomingControlDocumentOut,
)
from app.schemas.lines_and_lrv import LrvItemOut
from app.services.crud_helpers import (
    orm_snapshot,
)
from app.services.event_bus import event_bus

router = APIRouter(prefix="/api/incoming-control", tags=["incoming-control"])
IC_ALLOWED_DEPTS = (DepartmentEnum.VK, DepartmentEnum.OMTO)


def _assert_ic_section_read(user: User) -> None:
    """Only VK, OMTO, and SUPERADMIN may access the full Incoming Control registry."""
    if user.role == SystemRoleEnum.SUPERADMIN:
        return
    if user.department in IC_ALLOWED_DEPTS:
        return
    raise HTTPException(
        status_code=status.HTTP_403_FORBIDDEN,
        detail="Доступ к разделу «Входной контроль» разрешён только сотрудникам отделов ВК и ОМТО.",
    )


async def _load_act_with_relations(
    session: AsyncSession, act_id: uuid.UUID
) -> IncomingControlAct | None:
    stmt = (
        select(IncomingControlAct)
        .options(
            selectinload(IncomingControlAct.items),
            selectinload(IncomingControlAct.doc_links)
            .selectinload(IncomingControlActDocLink.document)
            .options(defer(IncomingControlDocument.file_data)),
        )
        .where(IncomingControlAct.id == act_id)
    )
    return (await session.execute(stmt)).scalar_one_or_none()


async def _serialize_act_out(
    session: AsyncSession, act: IncomingControlAct
) -> IncomingControlActOut:
    docs: list[IncomingControlDocumentOut] = []
    doc_ids = [link.document_id for link in (act.doc_links or []) if link.document is not None]
    counts_map: dict[uuid.UUID, int] = {}
    if doc_ids:
        rows = (
            await session.execute(
                select(
                    IncomingControlActDocLink.document_id,
                    func.count(IncomingControlActDocLink.act_id),
                )
                .where(IncomingControlActDocLink.document_id.in_(doc_ids))
                .group_by(IncomingControlActDocLink.document_id)
            )
        ).all()
        counts_map = {row[0]: int(row[1]) for row in rows}

    for link in sorted(act.doc_links or [], key=lambda lnk: lnk.sort_order):
        if link.document is None:
            continue
        doc_out = IncomingControlDocumentOut.model_validate(link.document)
        doc_out.linked_acts_count = counts_map.get(link.document_id, 1)
        docs.append(doc_out)

    base = IncomingControlActOut.model_validate(act)
    base.documents = docs
    return base


async def _emit_touched_lrvs(
    session: AsyncSession,
    touched_lrvs: list[LrvItem],
    actor_login: str,
) -> None:
    for lrv in touched_lrvs:
        lrv_snap = orm_snapshot(lrv, LrvItemOut)
        await event_bus.emit_delta(
            session,
            event="lrv.updated",
            entity_type="lrv_item",
            entity_id=lrv.id,
            version=lrv.version,
            updated_by=actor_login,
            data=lrv_snap,
        )


def _build_act_item_orm(
    act_id: uuid.UUID, item_in: IncomingControlActItemIn, idx: int
) -> IncomingControlActItem:
    return IncomingControlActItem(
        id=uuid.uuid4(),
        act_id=act_id,
        lrv_item_id=item_in.lrv_item_id,
        lrv_code=item_in.lrv_code.strip(),
        rd_code=item_in.rd_code.strip(),
        product_name=item_in.product_name.strip(),
        geometry=item_in.geometry.strip() if item_in.geometry else None,
        quantity=float(item_in.quantity),
        unit=item_in.unit,
        secondary_qty_note=item_in.secondary_qty_note.strip()
        if item_in.secondary_qty_note
        else None,
        certificate_title=item_in.certificate_title.strip()
        if item_in.certificate_title
        else None,
        certificate_number=item_in.certificate_number.strip(),
        certificate_date=item_in.certificate_date,
        manufacturing_ntd=item_in.manufacturing_ntd.strip(),
        manufacturing_ntd_2=item_in.manufacturing_ntd_2.strip()
        if item_in.manufacturing_ntd_2
        else None,
        manufacturer=item_in.manufacturer.strip() if item_in.manufacturer else None,
        heat_number=item_in.heat_number.strip() if item_in.heat_number else None,
        batch_number=item_in.batch_number.strip() if item_in.batch_number else None,
        bundle_number=item_in.bundle_number.strip() if item_in.bundle_number else None,
        serial_numbers=[s.strip() for s in (item_in.serial_numbers or []) if s and s.strip()],
        verdict=item_in.verdict,
        rejection_reason=item_in.rejection_reason.strip() if item_in.rejection_reason else None,
        notes=item_in.notes.strip() if item_in.notes else None,
        sort_order=idx,
    )


