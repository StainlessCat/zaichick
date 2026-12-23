from __future__ import annotations

import uuid

from fastapi import APIRouter, Depends, Request
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import (
    get_client_ip,
    get_current_user,
    get_db_session,
    require_dept_access,
)
from app.models.enums import SystemRoleEnum
from app.models.user import User
from app.schemas.aosr import AosrActOut, AosrActUpsert
from app.services.aosr_service import (
    AOSR_ALLOWED_DEPTS,
    get_aosr_by_line,
    upsert_aosr_by_line,
)

router = APIRouter(prefix="/api/aosr", tags=["aosr"])


@router.get("/{line_id}", response_model=AosrActOut | None)
async def api_get_aosr(
    line_id: uuid.UUID,
    _: User = Depends(get_current_user),
    session: AsyncSession = Depends(get_db_session),
) -> AosrActOut | None:
    return await get_aosr_by_line(session, line_id)


@router.put("/{line_id}", response_model=AosrActOut)
async def api_upsert_aosr(
    line_id: uuid.UUID,
    payload: AosrActUpsert,
    request: Request,
    current_user: User = Depends(
        require_dept_access(AOSR_ALLOWED_DEPTS, SystemRoleEnum.OPERATOR)
    ),
    session: AsyncSession = Depends(get_db_session),
) -> AosrActOut:
    return await upsert_aosr_by_line(
        session,
        line_id,
        payload,
        user=current_user,
        ip_address=get_client_ip(request),
    )
