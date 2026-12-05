from __future__ import annotations

import os
import re
import uuid
from datetime import date, datetime, timezone

from fastapi import (
    APIRouter,
    Depends,
    File,
    Form,
    HTTPException,
    Query,
    Request,
    Response,
    UploadFile,
    status,
)
from sqlalchemy import and_, func, or_, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import defer, undefer

from app.api.deps import (
    get_client_ip,
    get_current_user,
    get_db_session,
    require_dept_access,
)
from app.models.enums import DepartmentEnum, SystemRoleEnum
from app.models.facility import Facility
from app.models.lab_cycle import (
    LabConclusionDocLinkModel,
    LabConclusionModel,
    LabDocumentModel,
)
from app.models.user import User
from app.schemas.lab_cycle import LabDocumentOut
from app.services.audit_service import record_audit_log
from app.services.crud_helpers import orm_snapshot
from app.services.event_bus import event_bus
from app.services.lab_conclusions import CANONICAL_LAB_METHODS, normalize_method_token
from app.services.welder_documents_service import (
    ALLOWED_EXTENSIONS_BY_MIME,
    build_content_disposition,
    compute_sha256,
    detect_allowed_scan_mime,
    read_scan_upload_with_limit,
)

router = APIRouter(prefix="/api/lab/documents", tags=["lab-documents"])
PIL_DEPTS = (DepartmentEnum.PIL,)
MAX_LAB_SCAN_BYTES = 25 * 1024 * 1024  # 25 MB for PDF/image scans
MAX_RAW_ARCHIVE_BYTES = 100 * 1024 * 1024  # 100 MB for raw NDT digital files

ALLOWED_LAB_DOC_TYPES = frozenset(
    {
        "CONCLUSION_SCAN",
        "JOURNAL_SCAN",
        "DEFECT_SKETCH",
        "RAW_NDT_ARCHIVE",
        "LAB_RESOURCE_DOC",
        "OTHER",
    }
)
ALLOWED_LAB_SCOPES = frozenset({"LIBRARY", "CONCLUSION_LOCAL"})
ALLOWED_LINK_ROLES = frozenset(
    {"SIGNED_SCAN", "DEFECT_SKETCH", "RAW_FILE", "RESOURCE_CERT"}
)
RAW_ARCHIVE_EXTENSIONS = frozenset(
    {".zip", ".7z", ".rar", ".dcm", ".diconde", ".raw", ".ndt", ".ut", ".csv", ".txt"}
)
_UNSAFE_CHARS_RE = re.compile(r'[\x00-\x1f\x7f\\/:*?"<>|]+')


def _normalize_doc_type(raw: str | None) -> str:
    cleaned = str(raw or "CONCLUSION_SCAN").strip().upper()
    if cleaned not in ALLOWED_LAB_DOC_TYPES:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Недопустимый тип документа ЛНК.",
        )
    return cleaned


def _normalize_scope(raw: str | None) -> str:
    cleaned = str(raw or "LIBRARY").strip().upper()
    if cleaned not in ALLOWED_LAB_SCOPES:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Недопустимая область хранения документа ЛНК.",
        )
    return cleaned


def _parse_iso_date_or_none(raw: str | None) -> date | None:
    if not raw or not raw.strip():
        return None
    try:
        return date.fromisoformat(raw.strip()[:10])
    except ValueError as exc:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Неверный формат даты документа (ожидается ГГГГ-ММ-ДД).",
        ) from exc


async def _read_lab_upload(
    file: UploadFile, doc_type: str
) -> tuple[bytes, str, str]:
    """Read uploaded lab document: strict PDF/Image magic bytes OR raw NDT archive allowlist."""
    if doc_type != "RAW_NDT_ARCHIVE":
        return await read_scan_upload_with_limit(file, max_bytes=MAX_LAB_SCAN_BYTES)

    # First check if it's actually a standard scan (PDF/JPG/PNG/WebP)
    max_bytes = MAX_RAW_ARCHIVE_BYTES
    chunks: list[bytes] = []
    total = 0
    while True:
        chunk = await file.read(64 * 1024)
        if not chunk:
            break
        total += len(chunk)
        if total > max_bytes:
            raise HTTPException(
                status_code=413,
                detail=f"Размер цифрового архива превышает {max_bytes // (1024 * 1024)} МБ.",
            )
        chunks.append(chunk)
    raw = b"".join(chunks)
    if not raw:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Загруженный файл пуст.")

    base = os.path.basename(str(file.filename or "").replace("\\", "/")).strip()
    cleaned = _UNSAFE_CHARS_RE.sub("_", base).strip(". ") or "raw_ndt.bin"
    if len(cleaned) > 200:
        stem, ext = os.path.splitext(cleaned)
        cleaned = stem[: 200 - len(ext)] + ext
    _, ext = os.path.splitext(cleaned.lower())

    scan_mime = detect_allowed_scan_mime(raw)
    if scan_mime is not None:
        return raw, scan_mime, cleaned

    if ext not in RAW_ARCHIVE_EXTENSIONS:
        raise HTTPException(
            status_code=status.HTTP_415_UNSUPPORTED_MEDIA_TYPE,
            detail=(
                "Неподдерживаемый формат исходного файла контроля. "
                "Допускаются: .zip, .7z, .rar, .dcm, .diconde, .raw, .ndt, .ut, .csv, .txt или PDF/JPG/PNG."
            ),
        )

    mime = "application/zip" if ext == ".zip" else "application/octet-stream"
    return raw, mime, cleaned


@router.get("", response_model=list[LabDocumentOut])
async def list_lab_documents(
    facility_id: uuid.UUID | None = Query(default=None),
    scope: str | None = Query(default=None),
    doc_type: str | None = Query(default=None),
    method: str | None = Query(default=None),
    doc_number: str | None = Query(default=None),
    rd_code: str | None = Query(default=None),
    search: str | None = Query(default=None),
    _: User = Depends(get_current_user),
    session: AsyncSession = Depends(get_db_session),
) -> list[LabDocumentOut]:
    stmt = select(LabDocumentModel).options(defer(LabDocumentModel.file_bytes))
    if facility_id is not None:
        stmt = stmt.where(LabDocumentModel.facility_id == facility_id)
    if scope:
        stmt = stmt.where(LabDocumentModel.scope == _normalize_scope(scope))
    if doc_type:
        stmt = stmt.where(LabDocumentModel.doc_type == _normalize_doc_type(doc_type))
    if method:
        m = normalize_method_token(method)
        if m in CANONICAL_LAB_METHODS:
            stmt = stmt.where(LabDocumentModel.method == m)
    if doc_number:
        stmt = stmt.where(LabDocumentModel.doc_number == doc_number.strip())
    if rd_code:
        stmt = stmt.where(LabDocumentModel.rd_code == rd_code.strip())
    if search:
        pat = f"%{search.strip()}%"
        stmt = stmt.where(
            or_(
                LabDocumentModel.doc_number.ilike(pat),
                LabDocumentModel.joint_marking.ilike(pat),
                LabDocumentModel.title.ilike(pat),
                LabDocumentModel.issuer.ilike(pat),
                LabDocumentModel.original_filename.ilike(pat),
            )
        )

    rows = list(
        (await session.execute(stmt.order_by(LabDocumentModel.created_at.desc())))
        .scalars()
        .all()
    )
    if not rows:
        return []

    doc_ids = [r.id for r in rows]
    counts_rows = (
        await session.execute(
            select(
                LabConclusionDocLinkModel.document_id,
                func.count(LabConclusionDocLinkModel.conclusion_id),
            )
            .where(LabConclusionDocLinkModel.document_id.in_(doc_ids))
            .group_by(LabConclusionDocLinkModel.document_id)
        )
    ).all()
    counts_map = {r[0]: int(r[1]) for r in counts_rows}

    result: list[LabDocumentOut] = []
    for row in rows:
        out = LabDocumentOut.model_validate(row)
        out.linked_conclusions_count = counts_map.get(row.id, 0)
        result.append(out)
    return result


@router.post("", response_model=LabDocumentOut, status_code=status.HTTP_201_CREATED)
async def upload_lab_document(
    request: Request,
    file: UploadFile = File(...),
    facility_id: uuid.UUID = Form(...),
    scope: str = Form(default="LIBRARY"),
    doc_type: str = Form(default="CONCLUSION_SCAN"),
    doc_number: str | None = Form(default=None),
    doc_date: str | None = Form(default=None),
    method: str | None = Form(default=None),
    joint_marking: str | None = Form(default=None),
    rd_code: str | None = Form(default=None),
    issuer: str | None = Form(default=None),
    title: str | None = Form(default=None),
    notes: str | None = Form(default=None),
    conclusion_id: uuid.UUID | None = Form(default=None),
    link_role: str | None = Form(default=None),
    current_user: User = Depends(require_dept_access(PIL_DEPTS, SystemRoleEnum.OPERATOR)),
    session: AsyncSession = Depends(get_db_session),
) -> LabDocumentOut:
    facility_exists = (
        await session.execute(select(Facility.id).where(Facility.id == facility_id))
    ).scalar_one_or_none()
    if facility_exists is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Объект строительства {facility_id} не найден.",
        )

    clean_scope = _normalize_scope(scope)
    clean_type = _normalize_doc_type(doc_type)
    parsed_date = _parse_iso_date_or_none(doc_date)
    norm_method = normalize_method_token(method) if method and method.strip() else None
    if norm_method and norm_method not in CANONICAL_LAB_METHODS:
        norm_method = None

    raw_bytes, verified_mime, safe_filename = await _read_lab_upload(file, clean_type)
    now = datetime.now(timezone.utc)
    doc = LabDocumentModel(
        id=uuid.uuid4(),
        facility_id=facility_id,
        scope=clean_scope,
        doc_type=clean_type,
        doc_number=doc_number.strip()[:128] if doc_number and doc_number.strip() else None,
        doc_date=parsed_date,
        method=norm_method,
        joint_marking=joint_marking.strip()[:255] if joint_marking and joint_marking.strip() else None,
        rd_code=rd_code.strip()[:255] if rd_code and rd_code.strip() else None,
        issuer=issuer.strip()[:255] if issuer and issuer.strip() else None,
        title=title.strip()[:512] if title and title.strip() else None,
        original_filename=safe_filename,
        mime_type=verified_mime,
        file_size_bytes=len(raw_bytes),
        sha256_hash=compute_sha256(raw_bytes),
        file_bytes=raw_bytes,
        notes=notes.strip()[:2000] if notes and notes.strip() else None,
        uploaded_by_id=current_user.id,
        uploaded_by_name=current_user.full_name or current_user.login,
        created_at=now,
    )
    session.add(doc)
    await session.flush()

    linked_count = 0
    if conclusion_id is not None:
        concl = (
            await session.execute(
                select(LabConclusionModel).where(LabConclusionModel.id == conclusion_id)
            )
        ).scalar_one_or_none()
        if concl is not None:
            role_val = str(link_role or "").strip().upper()
            if role_val not in ALLOWED_LINK_ROLES:
                role_val = (
                    "RAW_FILE"
                    if clean_type == "RAW_NDT_ARCHIVE"
                    else "DEFECT_SKETCH"
                    if clean_type == "DEFECT_SKETCH"
                    else "SIGNED_SCAN"
                )
            session.add(
                LabConclusionDocLinkModel(
                    id=uuid.uuid4(),
                    conclusion_id=concl.id,
                    document_id=doc.id,
                    role=role_val,
                    sort_order=0,
                )
            )
            linked_count = 1
            await session.flush()

    out = LabDocumentOut.model_validate(doc)
    out.linked_conclusions_count = linked_count
    await record_audit_log(
        session,
        user=current_user,
        entity_type="lab_document",
        entity_id=doc.id,
        action="CREATE",
        new_data=out.model_dump(mode="json"),
        ip_address=get_client_ip(request),
        summary=f"Загружен документ ЛНК «{doc.original_filename}» ({clean_type})",
    )
    await event_bus.emit_delta(
        session,
        event="lab_document.created",
        entity_type="lab_document",
        entity_id=str(doc.id),
        version=1,
        updated_by=current_user.full_name or current_user.login,
        data=out.model_dump(mode="json"),
    )
    return out


@router.get("/{doc_id}/content")
async def get_lab_document_content(
    doc_id: uuid.UUID,
    download: bool = Query(default=False),
    _: User = Depends(get_current_user),
    session: AsyncSession = Depends(get_db_session),
) -> Response:
    """Serve scan/photo/raw NDT file to any authenticated user (PTO/SK/PIL/VIEWER)."""
    doc = (
        await session.execute(
            select(LabDocumentModel)
            .options(undefer(LabDocumentModel.file_bytes))
            .where(LabDocumentModel.id == doc_id)
        )
    ).scalar_one_or_none()
    if doc is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Документ ЛНК не найден.")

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
        content=bytes(doc.file_bytes),
        media_type=media_type,
        headers=headers,
    )


@router.delete("/{doc_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_lab_document(
    doc_id: uuid.UUID,
    request: Request,
    current_user: User = Depends(require_dept_access(PIL_DEPTS, SystemRoleEnum.OPERATOR)),
    session: AsyncSession = Depends(get_db_session),
) -> None:
    doc = (
        await session.execute(
            select(LabDocumentModel)
            .options(defer(LabDocumentModel.file_bytes))
            .where(LabDocumentModel.id == doc_id)
        )
    ).scalar_one_or_none()
    if doc is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Документ ЛНК не найден.")

    if (
        current_user.role == SystemRoleEnum.OPERATOR
        and doc.uploaded_by_id is not None
        and str(doc.uploaded_by_id) != str(current_user.id)
    ):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Удалять чужие документы ЛНК может только администратор отдела ПИЛ или суперадмин.",
        )

    old_snap = orm_snapshot(doc, LabDocumentOut)
    filename = doc.original_filename
    await session.delete(doc)
    await session.flush()

    await record_audit_log(
        session,
        user=current_user,
        entity_type="lab_document",
        entity_id=doc_id,
        action="DELETE",
        old_data=old_snap,
        ip_address=get_client_ip(request),
        summary=f"Удалён документ ЛНК «{filename}»",
    )
    await event_bus.emit_delta(
        session,
        event="lab_document.deleted",
        entity_type="lab_document",
        entity_id=str(doc_id),
        version=1,
        updated_by=current_user.full_name or current_user.login,
        data={"deleted": True},
    )
