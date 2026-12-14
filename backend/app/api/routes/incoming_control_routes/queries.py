from __future__ import annotations

import uuid
from datetime import date

from fastapi import Depends, HTTPException, Query, status
from sqlalchemy import and_, or_, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import defer, selectinload

from app.api.deps import (
    get_current_user,
    get_db_session,
)
from app.models.enums import RecordStatusEnum
from app.models.incoming_control import (
    IncomingControlAct,
    IncomingControlActDocLink,
    IncomingControlActItem,
    IncomingControlDocument,
)
from app.models.lrv import LrvItem
from app.models.user import User
from app.schemas.common import PaginatedResponse
from app.schemas.incoming_control import (
    IncomingControlActOut,
    IncomingControlDocumentOut,
    LrvLinkedIncomingControlOut,
    NextActNumberOut,
)
from app.services.incoming_control_sync import (
    suggest_next_act_number,
)


from .common import (
    _assert_ic_section_read,
    _load_act_with_relations,
    _serialize_act_out,
    router,
)


@router.get("/next-number", response_model=NextActNumberOut)
async def get_next_act_number(
    facility_id: uuid.UUID = Query(...),
    current_user: User = Depends(get_current_user),
    session: AsyncSession = Depends(get_db_session),
) -> NextActNumberOut:
    _assert_ic_section_read(current_user)
    suggested, last_num = await suggest_next_act_number(session, facility_id)
    return NextActNumberOut(
        facility_id=facility_id,
        suggested_number=suggested,
        last_number=last_num,
    )


@router.get("/acts", response_model=PaginatedResponse[IncomingControlActOut])
async def list_incoming_control_acts(
    facility_id: uuid.UUID | None = Query(default=None),
    form_type: str | None = Query(default=None),
    record_status: RecordStatusEnum | None = Query(default=None),
    date_from: date | None = Query(default=None),
    date_to: date | None = Query(default=None),
    search: str | None = Query(default=None),
    limit: int = Query(default=200, ge=1, le=1000),
    offset: int = Query(default=0, ge=0),
    current_user: User = Depends(get_current_user),
    session: AsyncSession = Depends(get_db_session),
) -> PaginatedResponse[IncomingControlActOut]:
    _assert_ic_section_read(current_user)

    stmt = select(IncomingControlAct).options(
        selectinload(IncomingControlAct.items),
        selectinload(IncomingControlAct.doc_links)
        .selectinload(IncomingControlActDocLink.document)
        .options(defer(IncomingControlDocument.file_data)),
    )
    if facility_id is not None:
        stmt = stmt.where(IncomingControlAct.facility_id == facility_id)
    if form_type:
        stmt = stmt.where(IncomingControlAct.form_type == form_type.strip().upper())
    if record_status is not None:
        stmt = stmt.where(IncomingControlAct.record_status == record_status)
    if date_from is not None:
        stmt = stmt.where(IncomingControlAct.act_date >= date_from)
    if date_to is not None:
        stmt = stmt.where(IncomingControlAct.act_date <= date_to)
    if search:
        pat = f"%{search.strip()}%"
        item_match = (
            select(IncomingControlActItem.act_id)
            .where(
                or_(
                    IncomingControlActItem.lrv_code.ilike(pat),
                    IncomingControlActItem.rd_code.ilike(pat),
                    IncomingControlActItem.product_name.ilike(pat),
                    IncomingControlActItem.geometry.ilike(pat),
                    IncomingControlActItem.certificate_number.ilike(pat),
                    IncomingControlActItem.manufacturer.ilike(pat),
                    IncomingControlActItem.heat_number.ilike(pat),
                    IncomingControlActItem.batch_number.ilike(pat),
                )
            )
        )
        stmt = stmt.where(
            or_(
                IncomingControlAct.act_number.ilike(pat),
                IncomingControlAct.object_name.ilike(pat),
                IncomingControlAct.rd_code.ilike(pat),
                IncomingControlAct.supplier_name.ilike(pat),
                IncomingControlAct.otk_codes.ilike(pat),
                IncomingControlAct.id.in_(item_match),
            )
        )

    rows = list(
        (
            await session.execute(
                stmt.order_by(
                    IncomingControlAct.act_date.desc(),
                    IncomingControlAct.created_at.desc(),
                )
            )
        )
        .scalars()
        .all()
    )
    total = len(rows)
    page = rows[offset : offset + limit]
    serialized = [await _serialize_act_out(session, act) for act in page]
    return PaginatedResponse(items=serialized, total=total, limit=limit, offset=offset)


@router.get("/acts/{act_id}", response_model=IncomingControlActOut)
async def get_incoming_control_act(
    act_id: uuid.UUID,
    current_user: User = Depends(get_current_user),
    session: AsyncSession = Depends(get_db_session),
) -> IncomingControlActOut:
    _assert_ic_section_read(current_user)
    act = await _load_act_with_relations(session, act_id)
    if act is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Акт входного контроля не найден."
        )
    return await _serialize_act_out(session, act)


@router.get("/by-lrv/{lrv_item_id}", response_model=list[LrvLinkedIncomingControlOut])
async def list_acts_and_docs_for_lrv_item(
    lrv_item_id: uuid.UUID,
    _: User = Depends(get_current_user),
    session: AsyncSession = Depends(get_db_session),
) -> list[LrvLinkedIncomingControlOut]:
    """Read-only lookup for PTO/OGS/PIL/SK/VIEWER to inspect VK acts and open PDF scans from LRV or Joint Passport."""
    lrv = (
        await session.execute(select(LrvItem).where(LrvItem.id == lrv_item_id))
    ).scalar_one_or_none()
    if lrv is None:
        return []

    act_ids_subq = (
        select(IncomingControlActItem.act_id)
        .where(
            or_(
                IncomingControlActItem.lrv_item_id == lrv.id,
                and_(
                    IncomingControlActItem.lrv_code == lrv.lrv_code,
                    IncomingControlActItem.rd_code == lrv.rd_code,
                ),
            )
        )
        .distinct()
    )
    acts = list(
        (
            await session.execute(
                select(IncomingControlAct)
                .options(
                    selectinload(IncomingControlAct.doc_links)
                    .selectinload(IncomingControlActDocLink.document)
                    .options(defer(IncomingControlDocument.file_data)),
                )
                .where(IncomingControlAct.id.in_(act_ids_subq))
                .order_by(IncomingControlAct.act_date.desc())
            )
        )
        .scalars()
        .all()
    )

    result: list[LrvLinkedIncomingControlOut] = []
    for act in acts:
        docs = [
            IncomingControlDocumentOut.model_validate(link.document)
            for link in sorted(act.doc_links or [], key=lambda lnk: lnk.sort_order)
            if link.document is not None
        ]
        result.append(
            LrvLinkedIncomingControlOut(
                act_id=act.id,
                act_number=act.act_number,
                act_date=act.act_date,
                form_type=act.form_type,
                record_status=act.record_status,
                object_name=act.object_name,
                documents=docs,
            )
        )
    return result


@router.get("/by-lrv-code", response_model=list[LrvLinkedIncomingControlOut])
async def list_acts_and_docs_by_lrv_code(
    lrv_code: str = Query(..., min_length=1),
    rd_code: str | None = Query(default=None),
    _: User = Depends(get_current_user),
    session: AsyncSession = Depends(get_db_session),
) -> list[LrvLinkedIncomingControlOut]:
    """Read-only lookup by LRV code (and optional RD code) for Joint Passport & Welding Materials PDF viewing."""
    cond = IncomingControlActItem.lrv_code == lrv_code.strip()
    if rd_code and rd_code.strip():
        cond = and_(cond, IncomingControlActItem.rd_code == rd_code.strip())

    act_ids_subq = select(IncomingControlActItem.act_id).where(cond).distinct()
    acts = list(
        (
            await session.execute(
                select(IncomingControlAct)
                .options(
                    selectinload(IncomingControlAct.doc_links)
                    .selectinload(IncomingControlActDocLink.document)
                    .options(defer(IncomingControlDocument.file_data)),
                )
                .where(IncomingControlAct.id.in_(act_ids_subq))
                .order_by(IncomingControlAct.act_date.desc())
            )
        )
        .scalars()
        .all()
    )

    result: list[LrvLinkedIncomingControlOut] = []
    for act in acts:
        docs = [
            IncomingControlDocumentOut.model_validate(link.document)
            for link in sorted(act.doc_links or [], key=lambda lnk: lnk.sort_order)
            if link.document is not None
        ]
        result.append(
            LrvLinkedIncomingControlOut(
                act_id=act.id,
                act_number=act.act_number,
                act_date=act.act_date,
                form_type=act.form_type,
                record_status=act.record_status,
                object_name=act.object_name,
                documents=docs,
            )
        )
    return result


