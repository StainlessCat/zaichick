from __future__ import annotations

import uuid
from datetime import datetime, timezone

from fastapi import APIRouter, Depends, File, Form, HTTPException, Query, Request, Response, UploadFile, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import defer, undefer

from app.api.deps import (
    get_client_ip,
    get_current_user,
    get_db_session,
    require_dept_access,
)
from app.models.enums import DepartmentEnum, SystemRoleEnum
from app.models.user import User
from app.models.welding_tech import TechCard, TechCardDocument
from app.schemas.domain import TechCardDocumentOut
from app.services.audit_service import record_audit_log
from app.services.crud_helpers import orm_snapshot
from app.services.event_bus import event_bus
from app.services.rbac import assert_can_mutate_record
from app.services.welder_documents_service import (
    ALLOWED_EXTENSIONS_BY_MIME,
    build_content_disposition,
    compute_sha256,
    read_scan_upload_with_limit,
)

router = APIRouter(prefix="/api/wps", tags=["wps-documents"])
WPS_ALLOWED_DEPTS = (DepartmentEnum.OGS,)
MAX_TECH_CARD_SCAN_BYTES = 25 * 1024 * 1024  # 25 MB per tech card scan
ALLOWED_TC_DOC_TYPES = frozenset({"TECH_CARD_SCAN", "APPROVAL_SHEET", "APPENDIX", "OTHER"})


def normalize_tech_card_doc_type(raw: str | None) -> str:
    cleaned = str(raw or "").strip().upper()
    if cleaned not in ALLOWED_TC_DOC_TYPES:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Недопустимый тип документа ТК. Допустимы: TECH_CARD_SCAN, APPROVAL_SHEET, APPENDIX, OTHER.",
        )
    return cleaned


@router.get("/{tech_card_id}/documents", response_model=list[TechCardDocumentOut])
async def list_tech_card_documents(
    tech_card_id: uuid.UUID,
    doc_type: str | None = Query(default=None),
    _: User = Depends(get_current_user),
    session: AsyncSession = Depends(get_db_session),
) -> list[TechCardDocumentOut]:
    tc_exists = (
        await session.execute(select(TechCard.id).where(TechCard.id == tech_card_id))
    ).scalar_one_or_none()
    if tc_exists is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Техкарта не найдена.")

    stmt = (
        select(TechCardDocument)
        .options(defer(TechCardDocument.file_data))
        .where(TechCardDocument.tech_card_id == tech_card_id)
    )
    if doc_type:
        stmt = stmt.where(TechCardDocument.doc_type == normalize_tech_card_doc_type(doc_type))

    rows = list(
        (await session.execute(stmt.order_by(TechCardDocument.created_at.desc())))
        .scalars()
        .all()
    )
    return [TechCardDocumentOut.model_validate(r) for r in rows]


@router.post(
    "/{tech_card_id}/documents",
    response_model=TechCardDocumentOut,
    status_code=status.HTTP_201_CREATED,
)
async def upload_tech_card_document(
    tech_card_id: uuid.UUID,
    request: Request,
    file: UploadFile = File(...),
    doc_type: str = Form(default="TECH_CARD_SCAN"),
    title: str | None = Form(default=None),
    notes: str | None = Form(default=None),
    current_user: User = Depends(require_dept_access(WPS_ALLOWED_DEPTS, SystemRoleEnum.DEPT_ADMIN)),
    session: AsyncSession = Depends(get_db_session),
) -> TechCardDocumentOut:
    tc = (
        await session.execute(select(TechCard).where(TechCard.id == tech_card_id))
    ).scalar_one_or_none()
    if tc is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Техкарта не найдена.")

    assert_can_mutate_record(
        user=current_user,
        record=tc,
        allowed_departments=WPS_ALLOWED_DEPTS,
        operation="update",
        is_directory=True,
    )

    clean_doc_type = normalize_tech_card_doc_type(doc_type)
    raw_bytes, verified_mime, safe_filename = await read_scan_upload_with_limit(
        file, max_bytes=MAX_TECH_CARD_SCAN_BYTES
    )

    clean_title = title.strip()[:255] if title and title.strip() else None
    clean_notes = notes.strip()[:2000] if notes and notes.strip() else None

    doc = TechCardDocument(
        id=uuid.uuid4(),
        tech_card_id=tc.id,
        doc_type=clean_doc_type,
        title=clean_title,
        original_filename=safe_filename,
        mime_type=verified_mime,
        file_size_bytes=len(raw_bytes),
        sha256_hash=compute_sha256(raw_bytes),
        file_data=raw_bytes,
        notes=clean_notes,
        uploaded_by_id=current_user.id,
        uploaded_by_name=current_user.full_name or current_user.login,
        created_at=datetime.now(timezone.utc),
    )
    session.add(doc)
    await session.flush()

    snapshot = orm_snapshot(doc, TechCardDocumentOut)
    await record_audit_log(
        session,
        action="CREATE",
        entity_type="tech_card_document",
        entity_id=str(doc.id),
        user=current_user,
        new_data=snapshot,
        ip_address=get_client_ip(request),
        summary=f"Прикреплён скан «{doc.original_filename}» ({clean_doc_type}) для техкарты «{tc.number}»",
    )
    await event_bus.emit_delta(
        session,
        event="wps.document.created",
        entity_type="tech_card_document",
        entity_id=doc.id,
        version=tc.version,
        updated_by=current_user.login,
        data=snapshot,
    )
    return TechCardDocumentOut.model_validate(doc)


@router.get("/documents/{doc_id}/content")
async def get_tech_card_document_content(
    doc_id: uuid.UUID,
    download: bool = Query(default=False),
    _: User = Depends(get_current_user),
    session: AsyncSession = Depends(get_db_session),
) -> Response:
    doc = (
        await session.execute(
            select(TechCardDocument)
            .options(undefer(TechCardDocument.file_data))
            .where(TechCardDocument.id == doc_id)
        )
    ).scalar_one_or_none()
    if doc is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Скан техкарты не найден.")

    is_safe_mime = doc.mime_type in ALLOWED_EXTENSIONS_BY_MIME
    effective_download = download or not is_safe_mime
    media_type = doc.mime_type if is_safe_mime else "application/octet-stream"

    headers = {
        "Content-Disposition": build_content_disposition(
            doc.original_filename, download=effective_download
        ),
        "X-Content-Type-Options": "nosniff",
        "Cache-Control": "private, no-store",
    }
    if effective_download:
        headers["Content-Security-Policy"] = "default-src 'none'; sandbox"

    return Response(
        content=bytes(doc.file_data),
        media_type=media_type,
        headers=headers,
    )


@router.delete("/documents/{doc_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_tech_card_document(
    doc_id: uuid.UUID,
    request: Request,
    current_user: User = Depends(require_dept_access(WPS_ALLOWED_DEPTS, SystemRoleEnum.DEPT_ADMIN)),
    session: AsyncSession = Depends(get_db_session),
) -> None:
    doc = (
        await session.execute(
            select(TechCardDocument)
            .options(defer(TechCardDocument.file_data))
            .where(TechCardDocument.id == doc_id)
        )
    ).scalar_one_or_none()
    if doc is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Скан техкарты не найден.")

    tc = (
        await session.execute(select(TechCard).where(TechCard.id == doc.tech_card_id))
    ).scalar_one_or_none()

    assert_can_mutate_record(
        user=current_user,
        record=tc,
        allowed_departments=WPS_ALLOWED_DEPTS,
        operation="update",
        is_directory=True,
    )

    old_snap = orm_snapshot(doc, TechCardDocumentOut)
    tc_number = tc.number if tc is not None else str(doc.tech_card_id)
    tc_version = tc.version if tc is not None else 1
    await session.delete(doc)
    await record_audit_log(
        session,
        action="DELETE",
        entity_type="tech_card_document",
        entity_id=str(doc_id),
        user=current_user,
        old_data=old_snap,
        ip_address=get_client_ip(request),
        summary=f"Удалён скан «{doc.original_filename}» техкарты «{tc_number}»",
    )
    await event_bus.emit_delta(
        session,
        event="wps.document.deleted",
        entity_type="tech_card_document",
        entity_id=doc_id,
        version=tc_version,
        updated_by=current_user.login,
        data={"id": str(doc_id), "tech_card_id": str(doc.tech_card_id)},
    )
