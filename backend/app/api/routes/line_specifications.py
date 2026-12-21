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
from app.schemas.line_specification import LineSpecificationOut, LineSpecificationUpsert
from app.services.line_specification_service import (
    LINE_SPEC_ALLOWED_DEPTS,
    get_line_specification,
    upsert_line_specification,
)

router = APIRouter(prefix="/api/line-specifications", tags=["line-specifications"])


@router.get("/{line_id}", response_model=LineSpecificationOut | None)
async def api_get_line_specification(
    line_id: uuid.UUID,
    _: User = Depends(get_current_user),
    session: AsyncSession = Depends(get_db_session),
) -> LineSpecificationOut | None:
    return await get_line_specification(session, line_id)


@router.put("/{line_id}", response_model=LineSpecificationOut)
async def api_upsert_line_specification(
    line_id: uuid.UUID,
    payload: LineSpecificationUpsert,
    request: Request,
    current_user: User = Depends(
        require_dept_access(LINE_SPEC_ALLOWED_DEPTS, SystemRoleEnum.OPERATOR)
    ),
    session: AsyncSession = Depends(get_db_session),
) -> LineSpecificationOut:
    return await upsert_line_specification(
        session,
        line_id,
        payload,
        user=current_user,
        ip_address=get_client_ip(request),
    )
