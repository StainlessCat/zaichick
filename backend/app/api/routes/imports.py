from __future__ import annotations

import csv
import io
from typing import Any

from fastapi import APIRouter, Body, Depends, File, HTTPException, Query, Request, UploadFile, status
from openpyxl import load_workbook
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import get_client_ip, get_current_user, get_db_session, require_superadmin
from app.models.user import User
from app.services.audit_service import record_audit_log
from app.services.backup_restore_service import (
    export_full_backup_payload,
    restore_full_backup_to_postgres,
)
from app.services.event_bus import publish_domain_event

router = APIRouter(prefix="/api/imports", tags=["imports"])

_MAX_UPLOAD_BYTES = 20 * 1024 * 1024  # 20 MB


def _normalize_cell(val: Any) -> Any:
    if val is None:
        return ""
    if hasattr(val, "strftime"):
        return val.strftime("%Y-%m-%d")
    return val


def _read_worksheet_rows(ws: Any) -> list[dict[str, Any]]:
    iterator = ws.iter_rows(values_only=True)
    header_row = next(iterator, None)
    if not header_row:
        return []
    headers = [
        str(cell).strip() if cell is not None and str(cell).strip() else f"Column_{idx + 1}"
        for idx, cell in enumerate(header_row)
    ]
    result: list[dict[str, Any]] = []
    for row_vals in iterator:
        row_dict = {
            headers[idx]: _normalize_cell(row_vals[idx]) if idx < len(row_vals) else ""
            for idx in range(len(headers))
        }
        if any(str(v).strip() != "" for v in row_dict.values()):
            result.append(row_dict)
    return result


def parse_workbook_bytes(raw: bytes, filename: str) -> dict[str, list[dict[str, Any]]]:
    """Safely parse .xlsx (all sheets via openpyxl read-only) or .csv into {sheet_name: rows}."""
    lower = (filename or "").strip().lower()
    if lower.endswith(".xls") and not lower.endswith(".xlsx"):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Устаревший бинарный формат .xls не поддерживается. Пересохраните файл в .xlsx или .csv.",
        )

    if lower.endswith(".csv"):
        text = raw.decode("utf-8-sig", errors="replace")
        sample = text[:4096]
        delimiter = ";" if sample.count(";") >= sample.count(",") else ","
        reader = csv.DictReader(io.StringIO(text), delimiter=delimiter)
        rows: list[dict[str, Any]] = []
        for r in reader:
            cleaned = {str(k).strip(): (v if v is not None else "") for k, v in r.items() if k is not None}
            if any(str(v).strip() != "" for v in cleaned.values()):
                rows.append(cleaned)
        return {"CSV": rows}

    try:
        wb = load_workbook(io.BytesIO(raw), read_only=True, data_only=True)
    except Exception as exc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Не удалось прочитать файл Excel (.xlsx): {exc}",
        ) from exc

    try:
        if not wb.sheetnames:
            return {}
        sheets: dict[str, list[dict[str, Any]]] = {}
        for name in wb.sheetnames:
            sheets[name] = _read_worksheet_rows(wb[name])
        return sheets
    finally:
        wb.close()


def parse_spreadsheet_bytes(raw: bytes, filename: str) -> list[dict[str, Any]]:
    """Safely parse first sheet of .xlsx (via openpyxl read-only) or .csv into row dicts."""
    sheets = parse_workbook_bytes(raw, filename)
    if not sheets:
        return []
    first_name = next(iter(sheets))
    return sheets[first_name]


async def _read_file_with_size_limit(file: UploadFile, max_bytes: int = _MAX_UPLOAD_BYTES) -> bytes:
    """
    Safely read an uploaded file in 64 KB chunks, aborting early if max_bytes is exceeded.
    Prevents memory exhaustion (OOM DoS) from reading unbounded file payloads into RAM.
    """
    if file.size is not None and file.size > max_bytes:
        raise HTTPException(
            status_code=status.HTTP_413_CONTENT_TOO_LARGE,
            detail=f"Размер файла превышает допустимый лимит {max_bytes // (1024 * 1024)} МБ.",
        )

    chunks: list[bytes] = []
    total_bytes = 0
    chunk_size = 64 * 1024  # 64 KB chunks

    while True:
        chunk = await file.read(chunk_size)
        if not chunk:
            break
        total_bytes += len(chunk)
        if total_bytes > max_bytes:
            raise HTTPException(
                status_code=status.HTTP_413_CONTENT_TOO_LARGE,
                detail=f"Размер файла превышает допустимый лимит {max_bytes // (1024 * 1024)} МБ.",
            )
        chunks.append(chunk)

    return b"".join(chunks)


@router.post("/parse-spreadsheet")
async def parse_uploaded_spreadsheet(
    file: UploadFile = File(...),
    _current_user: User = Depends(get_current_user),
) -> dict[str, Any]:
    """Server-side Excel/CSV parser supporting single- and multi-sheet .xlsx workbooks."""
    raw = await _read_file_with_size_limit(file, _MAX_UPLOAD_BYTES)
    sheets = parse_workbook_bytes(raw, file.filename or "upload.xlsx")
    first_rows = next(iter(sheets.values()), []) if sheets else []
    return {
        "filename": file.filename or "upload.xlsx",
        "rows": first_rows,
        "count": len(first_rows),
        "sheet_names": list(sheets.keys()),
        "sheets": sheets,
    }


@router.get("/export-backup")
async def export_full_backup_endpoint(
    request: Request,
    comment: str = Query(default="", max_length=500),
    current_user: User = Depends(require_superadmin()),
    session: AsyncSession = Depends(get_db_session),
) -> dict[str, Any]:
    """Full database export in ZAYCHICK_FULL_BACKUP_V1 JSON format (SUPERADMIN only)."""
    payload = await export_full_backup_payload(
        session,
        current_user=current_user,
        comment=comment,
    )
    data = payload.get("data") or {}
    ic = data.get("incomingControl") or {}
    await record_audit_log(
        session,
        action="EXPORT_BACKUP",
        entity_type="system",
        entity_id="full_backup",
        user=current_user,
        new_data={
            "joints_exported": len(data.get("joints") or []),
            "lines_exported": len(data.get("projectLineList") or []),
            "incoming_control_acts_exported": len(ic.get("acts") or []),
            "incoming_control_docs_exported": len(ic.get("documents") or []),
        },
        ip_address=get_client_ip(request),
        summary=(
            f"Выгрузка полной резервной копии СУБД "
            f"(стыков: {len(data.get('joints') or [])}, "
            f"линий: {len(data.get('projectLineList') or [])}, "
            f"актов ВК: {len(ic.get('acts') or [])})"
        ),
    )
    return payload


@router.post("/restore-backup")
async def restore_full_backup_endpoint(
    request: Request,
    payload: dict[str, Any] = Body(...),
    current_user: User = Depends(require_superadmin()),
    session: AsyncSession = Depends(get_db_session),
) -> dict[str, Any]:
    """Full database restoration from a ZAYCHICK_FULL_BACKUP_V1 JSON archive (SUPERADMIN only)."""
    try:
        report = await restore_full_backup_to_postgres(payload, session)
    except ValueError as exc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=str(exc),
        ) from exc

    ic_report = report.get("incoming_control") or {}
    await record_audit_log(
        session,
        action="RESTORE_BACKUP",
        entity_type="system",
        entity_id="full_backup",
        user=current_user,
        new_data={
            "joints_inserted": report.get("joints", {}).get("inserted", 0),
            "lines_inserted": report.get("lines", {}).get("inserted", 0),
            "lrv_inserted": report.get("lrv", {}).get("inserted", 0),
            "incoming_control_acts_inserted": ic_report.get("acts", 0),
            "incoming_control_docs_inserted": ic_report.get("documents", 0),
        },
        ip_address=get_client_ip(request),
        summary=(
            f"Полное восстановление СУБД из JSON-бэкапа "
            f"(стыков: {report.get('joints', {}).get('inserted', 0)}, "
            f"линий: {report.get('lines', {}).get('inserted', 0)}, "
            f"актов ВК: {ic_report.get('acts', 0)})"
        ),
    )
    await publish_domain_event(
        session,
        event="system.restored",
        entity_type="system",
        entity_id="full_backup",
        version=1,
        updated_by=current_user.login,
    )
    return {"status": "ok", "report": report}

