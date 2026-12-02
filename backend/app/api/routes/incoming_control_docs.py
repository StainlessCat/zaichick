from __future__ import annotations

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
from sqlalchemy import and_, func, or_, select, update
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import defer, undefer

from app.api.deps import (
    get_client_ip,
    get_current_user,
    get_db_session,
    require_dept_access,
)
from app.models.enums import DepartmentEnum, SystemRoleEnum
from app.models.incoming_control import (
    IncomingControlAct,
    IncomingControlActDocLink,
    IncomingControlCommissionTemplate,
    IncomingControlDocument,
)
from app.models.user import User
from app.schemas.incoming_control import (
    AttachDocumentRequest,
    CommissionTemplateCreate,
    CommissionTemplateOut,
    CommissionTemplateUpdate,
    IncomingControlDocumentOut,
)
from app.services.audit_service import record_audit_log
from app.services.crud_helpers import orm_snapshot
from app.services.rbac import assert_can_mutate_record
from app.services.welder_documents_service import (
    ALLOWED_EXTENSIONS_BY_MIME,
    build_content_disposition,
    compute_sha256,
    read_scan_upload_with_limit,
)

router = APIRouter(prefix="/api/incoming-control", tags=["incoming-control-docs"])
IC_ALLOWED_DEPTS = (DepartmentEnum.VK, DepartmentEnum.OMTO)
MAX_IC_SCAN_BYTES = 25 * 1024 * 1024  # 25 MB per document scan

ALLOWED_IC_DOC_TYPES = frozenset(
    {
        "SIGNED_ACT",
        "FACTORY_CERT",
        "NAKS_CERT",
        "STS_ACT",
        "LETTER",
        "SPEC_EXCERPT",
        "OTHER",
    }
)
ALLOWED_IC_DOC_SCOPES = frozenset({"LIBRARY", "ACT_LOCAL"})


def _assert_ic_section_read(user: User) -> None:
    if user.role == SystemRoleEnum.SUPERADMIN or user.department in IC_ALLOWED_DEPTS:
        return
    raise HTTPException(
        status_code=status.HTTP_403_FORBIDDEN,
        detail="Доступ к библиотеке документов ВК разрешён только сотрудникам отделов ВК и ОМТО.",
    )


def _normalize_doc_type(raw: str | None) -> str:
    cleaned = str(raw or "FACTORY_CERT").strip().upper()
    if cleaned not in ALLOWED_IC_DOC_TYPES:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Недопустимый тип документа ВК.",
        )
    return cleaned


def _normalize_scope(raw: str | None) -> str:
    cleaned = str(raw or "LIBRARY").strip().upper()
    if cleaned not in ALLOWED_IC_DOC_SCOPES:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Недопустимая область хранения документа. Допустимы: LIBRARY, ACT_LOCAL.",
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


# ---------------------------------------------------------------------------
# Document Library & Act Attachments
# ---------------------------------------------------------------------------
@router.get("/documents", response_model=list[IncomingControlDocumentOut])
async def list_incoming_control_documents(
    facility_id: uuid.UUID | None = Query(default=None),
    scope: str | None = Query(default=None),
    doc_type: str | None = Query(default=None),
    search: str | None = Query(default=None),
    current_user: User = Depends(get_current_user),
    session: AsyncSession = Depends(get_db_session),
) -> list[IncomingControlDocumentOut]:
    _assert_ic_section_read(current_user)
    stmt = select(IncomingControlDocument).options(defer(IncomingControlDocument.file_data))
    if facility_id is not None:
        stmt = stmt.where(IncomingControlDocument.facility_id == facility_id)
    if scope:
        stmt = stmt.where(IncomingControlDocument.scope == _normalize_scope(scope))
    if doc_type:
        stmt = stmt.where(IncomingControlDocument.doc_type == _normalize_doc_type(doc_type))
    if search:
        pat = f"%{search.strip()}%"
        stmt = stmt.where(
            or_(
                IncomingControlDocument.doc_number.ilike(pat),
                IncomingControlDocument.issuer.ilike(pat),
                IncomingControlDocument.title.ilike(pat),
                IncomingControlDocument.original_filename.ilike(pat),
            )
        )

    rows = list(
        (await session.execute(stmt.order_by(IncomingControlDocument.created_at.desc())))
        .scalars()
        .all()
    )
    if not rows:
        return []

    doc_ids = [r.id for r in rows]
    counts_rows = (
        await session.execute(
            select(
                IncomingControlActDocLink.document_id,
                func.count(IncomingControlActDocLink.act_id),
            )
            .where(IncomingControlActDocLink.document_id.in_(doc_ids))
            .group_by(IncomingControlActDocLink.document_id)
        )
    ).all()
    counts_map = {r[0]: int(r[1]) for r in counts_rows}

    result: list[IncomingControlDocumentOut] = []
    for row in rows:
        out = IncomingControlDocumentOut.model_validate(row)
        out.linked_acts_count = counts_map.get(row.id, 0)
        result.append(out)
    return result


@router.post(
    "/documents",
    response_model=IncomingControlDocumentOut,
    status_code=status.HTTP_201_CREATED,
)
async def upload_incoming_control_document(
    request: Request,
    file: UploadFile = File(...),
    facility_id: uuid.UUID = Form(...),
    scope: str = Form(default="LIBRARY"),
    doc_type: str = Form(default="FACTORY_CERT"),
    doc_number: str | None = Form(default=None),
    doc_date: str | None = Form(default=None),
    issuer: str | None = Form(default=None),
    title: str | None = Form(default=None),
    notes: str | None = Form(default=None),
    act_id: uuid.UUID | None = Form(default=None),
    current_user: User = Depends(require_dept_access(IC_ALLOWED_DEPTS, SystemRoleEnum.OPERATOR)),
    session: AsyncSession = Depends(get_db_session),
) -> IncomingControlDocumentOut:
    clean_scope = _normalize_scope(scope)
    clean_type = _normalize_doc_type(doc_type)
    parsed_date = _parse_iso_date_or_none(doc_date)

    raw_bytes, verified_mime, safe_filename = await read_scan_upload_with_limit(
        file, max_bytes=MAX_IC_SCAN_BYTES
    )
    now = datetime.now(timezone.utc)
    doc = IncomingControlDocument(
        id=uuid.uuid4(),
        facility_id=facility_id,
        scope=clean_scope,
        doc_type=clean_type,
        doc_number=doc_number.strip()[:255] if doc_number and doc_number.strip() else None,
        doc_date=parsed_date,
        issuer=issuer.strip()[:255] if issuer and issuer.strip() else None,
        title=title.strip()[:255] if title and title.strip() else None,
        original_filename=safe_filename,
        mime_type=verified_mime,
        file_size_bytes=len(raw_bytes),
        sha256_hash=compute_sha256(raw_bytes),
        file_data=raw_bytes,
        notes=notes.strip()[:2000] if notes and notes.strip() else None,
        uploaded_by_id=current_user.id,
        uploaded_by_name=current_user.full_name or current_user.login,
        created_at=now,
    )
    session.add(doc)
    await session.flush()

    linked_count = 0
    if act_id is not None:
        act = (
            await session.execute(select(IncomingControlAct).where(IncomingControlAct.id == act_id))
        ).scalar_one_or_none()
        if act is not None:
            assert_can_mutate_record(
                user=current_user,
                record=act,
                allowed_departments=IC_ALLOWED_DEPTS,
                operation="update",
                is_directory=False,
            )
            session.add(
                IncomingControlActDocLink(
                    id=uuid.uuid4(),
                    act_id=act.id,
                    document_id=doc.id,
                    sort_order=0,
                    created_at=now,
                )
            )
            linked_count = 1
            await session.flush()

    out = IncomingControlDocumentOut.model_validate(doc)
    out.linked_acts_count = linked_count
    await record_audit_log(
        session,
        action="CREATE",
        entity_type="incoming_control_document",
        entity_id=str(doc.id),
        user=current_user,
        new_data=out.model_dump(mode="json"),
        ip_address=get_client_ip(request),
        summary=f"Загружен документ ВК «{doc.original_filename}» ({clean_type})",
    )
    return out


@router.get("/documents/{doc_id}/content")
async def get_incoming_control_document_content(
    doc_id: uuid.UUID,
    download: bool = Query(default=False),
    _: User = Depends(get_current_user),
    session: AsyncSession = Depends(get_db_session),
) -> Response:
    """Serve PDF/image scan to any authenticated user (including PTO/OGS/PIL/SK read-only scan viewing)."""
    doc = (
        await session.execute(
            select(IncomingControlDocument)
            .options(undefer(IncomingControlDocument.file_data))
            .where(IncomingControlDocument.id == doc_id)
        )
    ).scalar_one_or_none()
    if doc is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Документ ВК не найден.")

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


@router.post("/acts/{act_id}/documents/attach", status_code=status.HTTP_204_NO_CONTENT)
async def attach_library_doc_to_act(
    act_id: uuid.UUID,
    payload: AttachDocumentRequest,
    current_user: User = Depends(require_dept_access(IC_ALLOWED_DEPTS, SystemRoleEnum.OPERATOR)),
    session: AsyncSession = Depends(get_db_session),
) -> None:
    act = (
        await session.execute(select(IncomingControlAct).where(IncomingControlAct.id == act_id))
    ).scalar_one_or_none()
    if act is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Акт входного контроля не найден."
        )
    assert_can_mutate_record(
        user=current_user,
        record=act,
        allowed_departments=IC_ALLOWED_DEPTS,
        operation="update",
        is_directory=False,
    )

    doc_exists = (
        await session.execute(
            select(IncomingControlDocument.id).where(IncomingControlDocument.id == payload.document_id)
        )
    ).scalar_one_or_none()
    if doc_exists is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Документ не найден.")

    existing = (
        await session.execute(
            select(IncomingControlActDocLink.id).where(
                and_(
                    IncomingControlActDocLink.act_id == act_id,
                    IncomingControlActDocLink.document_id == payload.document_id,
                )
            )
        )
    ).scalar_one_or_none()
    if existing is None:
        session.add(
            IncomingControlActDocLink(
                id=uuid.uuid4(),
                act_id=act_id,
                document_id=payload.document_id,
                sort_order=0,
                created_at=datetime.now(timezone.utc),
            )
        )
        await session.flush()


@router.delete("/acts/{act_id}/documents/{doc_id}", status_code=status.HTTP_204_NO_CONTENT)
async def detach_doc_from_act(
    act_id: uuid.UUID,
    doc_id: uuid.UUID,
    current_user: User = Depends(require_dept_access(IC_ALLOWED_DEPTS, SystemRoleEnum.OPERATOR)),
    session: AsyncSession = Depends(get_db_session),
) -> None:
    act = (
        await session.execute(select(IncomingControlAct).where(IncomingControlAct.id == act_id))
    ).scalar_one_or_none()
    if act is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Акт входного контроля не найден."
        )
    assert_can_mutate_record(
        user=current_user,
        record=act,
        allowed_departments=IC_ALLOWED_DEPTS,
        operation="update",
        is_directory=False,
    )

    link = (
        await session.execute(
            select(IncomingControlActDocLink).where(
                and_(
                    IncomingControlActDocLink.act_id == act_id,
                    IncomingControlActDocLink.document_id == doc_id,
                )
            )
        )
    ).scalar_one_or_none()
    if link is not None:
        await session.delete(link)
        await session.flush()


@router.delete("/documents/{doc_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_incoming_control_document(
    doc_id: uuid.UUID,
    request: Request,
    current_user: User = Depends(require_dept_access(IC_ALLOWED_DEPTS, SystemRoleEnum.OPERATOR)),
    session: AsyncSession = Depends(get_db_session),
) -> None:
    doc = (
        await session.execute(
            select(IncomingControlDocument)
            .options(defer(IncomingControlDocument.file_data))
            .where(IncomingControlDocument.id == doc_id)
        )
    ).scalar_one_or_none()
    if doc is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Документ ВК не найден.")

    if (
        current_user.role == SystemRoleEnum.OPERATOR
        and doc.uploaded_by_id is not None
        and str(doc.uploaded_by_id) != str(current_user.id)
    ):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Удалять чужие документы может только администратор отдела ВК/ОМТО или суперадмин.",
        )

    old_snap = orm_snapshot(doc, IncomingControlDocumentOut)
    filename = doc.original_filename
    await session.delete(doc)
    await session.flush()

    await record_audit_log(
        session,
        action="DELETE",
        entity_type="incoming_control_document",
        entity_id=str(doc_id),
        user=current_user,
        old_data=old_snap,
        ip_address=get_client_ip(request),
        summary=f"Удалён документ ВК «{filename}»",
    )


# ---------------------------------------------------------------------------
# Commission Templates
# ---------------------------------------------------------------------------
@router.get("/commissions", response_model=list[CommissionTemplateOut])
async def list_commission_templates(
    facility_id: uuid.UUID | None = Query(default=None),
    current_user: User = Depends(get_current_user),
    session: AsyncSession = Depends(get_db_session),
) -> list[CommissionTemplateOut]:
    _assert_ic_section_read(current_user)
    stmt = select(IncomingControlCommissionTemplate)
    if facility_id is not None:
        stmt = stmt.where(IncomingControlCommissionTemplate.facility_id == facility_id)
    rows = list(
        (
            await session.execute(
                stmt.order_by(
                    IncomingControlCommissionTemplate.is_default.desc(),
                    IncomingControlCommissionTemplate.name.asc(),
                )
            )
        )
        .scalars()
        .all()
    )
    return [CommissionTemplateOut.model_validate(r) for r in rows]


@router.post(
    "/commissions",
    response_model=CommissionTemplateOut,
    status_code=status.HTTP_201_CREATED,
)
async def create_commission_template(
    payload: CommissionTemplateCreate,
    current_user: User = Depends(require_dept_access(IC_ALLOWED_DEPTS, SystemRoleEnum.OPERATOR)),
    session: AsyncSession = Depends(get_db_session),
) -> CommissionTemplateOut:
    now = datetime.now(timezone.utc)
    if payload.is_default:
        await session.execute(
            update(IncomingControlCommissionTemplate)
            .where(IncomingControlCommissionTemplate.facility_id == payload.facility_id)
            .values(is_default=False)
        )
    tpl = IncomingControlCommissionTemplate(
        id=uuid.uuid4(),
        facility_id=payload.facility_id,
        name=payload.name.strip(),
        is_default=payload.is_default,
        members=[m.model_dump(mode="json") for m in payload.members],
        created_by_id=current_user.id,
        created_at=now,
        updated_at=now,
    )
    session.add(tpl)
    await session.flush()
    return CommissionTemplateOut.model_validate(tpl)


@router.patch("/commissions/{template_id}", response_model=CommissionTemplateOut)
async def update_commission_template(
    template_id: uuid.UUID,
    payload: CommissionTemplateUpdate,
    current_user: User = Depends(require_dept_access(IC_ALLOWED_DEPTS, SystemRoleEnum.OPERATOR)),
    session: AsyncSession = Depends(get_db_session),
) -> CommissionTemplateOut:
    tpl = (
        await session.execute(
            select(IncomingControlCommissionTemplate).where(
                IncomingControlCommissionTemplate.id == template_id
            )
        )
    ).scalar_one_or_none()
    if tpl is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Шаблон комиссии не найден."
        )

    if payload.is_default is True:
        await session.execute(
            update(IncomingControlCommissionTemplate)
            .where(
                and_(
                    IncomingControlCommissionTemplate.facility_id == tpl.facility_id,
                    IncomingControlCommissionTemplate.id != tpl.id,
                )
            )
            .values(is_default=False)
        )

    if payload.name is not None:
        tpl.name = payload.name.strip()
    if payload.is_default is not None:
        tpl.is_default = payload.is_default
    if payload.members is not None:
        tpl.members = [m.model_dump(mode="json") for m in payload.members]
    tpl.updated_at = datetime.now(timezone.utc)
    await session.flush()
    return CommissionTemplateOut.model_validate(tpl)


@router.delete("/commissions/{template_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_commission_template(
    template_id: uuid.UUID,
    _: User = Depends(require_dept_access(IC_ALLOWED_DEPTS, SystemRoleEnum.OPERATOR)),
    session: AsyncSession = Depends(get_db_session),
) -> None:
    tpl = (
        await session.execute(
            select(IncomingControlCommissionTemplate).where(
                IncomingControlCommissionTemplate.id == template_id
            )
        )
    ).scalar_one_or_none()
    if tpl is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Шаблон комиссии не найден."
        )
    await session.delete(tpl)
    await session.flush()
