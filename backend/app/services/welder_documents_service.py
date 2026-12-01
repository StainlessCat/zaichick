from __future__ import annotations

import hashlib
import os
import re
from urllib.parse import quote

from fastapi import HTTPException, UploadFile, status

MAX_WELDER_SCAN_BYTES = 15 * 1024 * 1024  # 15 MB per scan document
ALLOWED_DOC_TYPES = frozenset({"NAKS_CERT", "ADMISSION_SHEET", "OTHER"})
_HTTP_413_TOO_LARGE = getattr(status, "HTTP_413_CONTENT_TOO_LARGE", 413)

ALLOWED_EXTENSIONS_BY_MIME: dict[str, tuple[str, ...]] = {
    "application/pdf": (".pdf",),
    "image/jpeg": (".jpg", ".jpeg"),
    "image/png": (".png",),
    "image/webp": (".webp",),
}

_FALLBACK_EXT_BY_MIME: dict[str, str] = {
    "application/pdf": ".pdf",
    "image/jpeg": ".jpg",
    "image/png": ".png",
    "image/webp": ".webp",
}

_UNSAFE_FILENAME_CHARS_RE = re.compile(r'[\x00-\x1f\x7f\\/:*?"<>|]+')


def normalize_doc_type(raw: str | None) -> str:
    cleaned = str(raw or "").strip().upper()
    if cleaned not in ALLOWED_DOC_TYPES:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Недопустимый тип документа. Допустимы: NAKS_CERT, ADMISSION_SHEET, OTHER.",
        )
    return cleaned


def detect_allowed_scan_mime(raw: bytes) -> str | None:
    """
    Detect true file type strictly from binary magic-byte signatures.
    Explicitly allows only PDF, JPEG, PNG, and WebP (blocking SVG, HTML, scripts, executables).
    """
    if not raw or len(raw) < 4:
        return None
    if raw[:64].lstrip(b"\xef\xbb\xbf\r\n\t \x00").startswith(b"%PDF-"):
        return "application/pdf"
    if raw.startswith(b"\xff\xd8\xff"):
        return "image/jpeg"
    if raw.startswith(b"\x89PNG\r\n\x1a\n"):
        return "image/png"
    if len(raw) >= 12 and raw[:4] == b"RIFF" and raw[8:12] == b"WEBP":
        return "image/webp"
    return None


def sanitize_scan_filename(raw_filename: str | None, detected_mime: str) -> str:
    """Strip directory components and control characters; enforce safe extension matching true MIME."""
    base = os.path.basename(str(raw_filename or "").replace("\\", "/")).strip()
    cleaned = _UNSAFE_FILENAME_CHARS_RE.sub("_", base).strip(". ")
    if not cleaned:
        cleaned = f"scan{_FALLBACK_EXT_BY_MIME.get(detected_mime, '.bin')}"
    if len(cleaned) > 200:
        stem, ext = os.path.splitext(cleaned)
        cleaned = stem[: 200 - len(ext)] + ext

    allowed_exts = ALLOWED_EXTENSIONS_BY_MIME.get(detected_mime, ())
    lower = cleaned.lower()
    if allowed_exts and not any(lower.endswith(ext) for ext in allowed_exts):
        stem, _ = os.path.splitext(cleaned)
        cleaned = f"{stem or 'scan'}{_FALLBACK_EXT_BY_MIME[detected_mime]}"
    return cleaned


def compute_sha256(raw: bytes) -> str:
    return hashlib.sha256(raw).hexdigest()


def build_content_disposition(filename: str, *, download: bool) -> str:
    disposition_type = "attachment" if download else "inline"
    ascii_fallback = re.sub(r"[^A-Za-z0-9._-]+", "_", filename).strip("._") or "document"
    encoded_utf8 = quote(filename, safe="")
    return f'{disposition_type}; filename="{ascii_fallback}"; filename*=UTF-8\'\'{encoded_utf8}'


async def read_scan_upload_with_limit(
    file: UploadFile,
    max_bytes: int = MAX_WELDER_SCAN_BYTES,
) -> tuple[bytes, str, str]:
    """
    Stream-read an uploaded scan with strict size cap and magic-byte verification.
    Returns (raw_bytes, verified_mime_type, sanitized_filename).
    """
    if file.size is not None and file.size > max_bytes:
        raise HTTPException(
            status_code=_HTTP_413_TOO_LARGE,
            detail=f"Размер файла превышает допустимый лимит {max_bytes // (1024 * 1024)} МБ.",
        )

    chunks: list[bytes] = []
    total_bytes = 0
    chunk_size = 64 * 1024

    while True:
        chunk = await file.read(chunk_size)
        if not chunk:
            break
        total_bytes += len(chunk)
        if total_bytes > max_bytes:
            raise HTTPException(
                status_code=_HTTP_413_TOO_LARGE,
                detail=f"Размер файла превышает допустимый лимит {max_bytes // (1024 * 1024)} МБ.",
            )
        chunks.append(chunk)

    raw = b"".join(chunks)
    if not raw:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Загруженный файл пуст.",
        )

    detected_mime = detect_allowed_scan_mime(raw)
    if detected_mime is None:
        raise HTTPException(
            status_code=status.HTTP_415_UNSUPPORTED_MEDIA_TYPE,
            detail="Неподдерживаемый формат файла. Допускаются только сканы PDF, JPG, PNG и WebP.",
        )

    safe_filename = sanitize_scan_filename(file.filename, detected_mime)
    return raw, detected_mime, safe_filename
