from __future__ import annotations

import io
import pytest
from fastapi import HTTPException, UploadFile

from app.services.welder_documents_service import (
    MAX_WELDER_SCAN_BYTES,
    build_content_disposition,
    detect_allowed_scan_mime,
    normalize_doc_type,
    read_scan_upload_with_limit,
    sanitize_scan_filename,
)


def test_detect_allowed_scan_mime_magic_bytes() -> None:
    assert detect_allowed_scan_mime(b"%PDF-1.7\n...") == "application/pdf"
    assert detect_allowed_scan_mime(b"\xef\xbb\xbf%PDF-1.7\n...") == "application/pdf"
    assert detect_allowed_scan_mime(b"\xff\xd8\xff\xe0JFIF") == "image/jpeg"
    assert detect_allowed_scan_mime(b"\x89PNG\r\n\x1a\nxxxx") == "image/png"
    assert detect_allowed_scan_mime(b"RIFF\x00\x00\x00\x00WEBP") == "image/webp"

    # Explicitly reject SVG, HTML, executables, and empty buffers
    assert detect_allowed_scan_mime(b"<svg onload=alert(1)></svg>") is None
    assert detect_allowed_scan_mime(b"<!DOCTYPE html><script>x()</script>") is None
    assert detect_allowed_scan_mime(b"MZ\x90\x00") is None
    assert detect_allowed_scan_mime(b"") is None


def test_sanitize_scan_filename_strips_traversal_and_enforces_ext() -> None:
    assert sanitize_scan_filename("../../etc/passwd", "application/pdf") == "passwd.pdf"
    assert sanitize_scan_filename("..\\..\\evil.html", "image/png") == "evil.png"
    assert (
        sanitize_scan_filename("А-11 Хазратов РД 1020х21.pdf", "application/pdf")
        == "А-11 Хазратов РД 1020х21.pdf"
    )
    assert sanitize_scan_filename("", "image/jpeg") == "scan.jpg"


def test_build_content_disposition_safe_utf8() -> None:
    inline = build_content_disposition("Скан НАКС №1.pdf", download=False)
    assert inline.startswith("inline; filename=")
    assert "filename*=UTF-8''" in inline

    attachment = build_content_disposition("scan.jpg", download=True)
    assert attachment.startswith('attachment; filename="scan.jpg"')


def test_normalize_doc_type() -> None:
    assert normalize_doc_type("naks_cert") == "NAKS_CERT"
    assert normalize_doc_type("ADMISSION_SHEET") == "ADMISSION_SHEET"
    assert normalize_doc_type("other") == "OTHER"
    with pytest.raises(HTTPException) as exc:
        normalize_doc_type("INVALID_TYPE")
    assert exc.value.status_code == 422


@pytest.mark.asyncio
async def test_read_scan_upload_valid_and_rejects_oversized_or_spoofed() -> None:
    pdf_file = UploadFile(
        filename="naks.pdf",
        file=io.BytesIO(b"%PDF-1.4\n1 0 obj\n<<>>\nendobj\n"),
    )
    raw, mime, name = await read_scan_upload_with_limit(pdf_file)
    assert raw.startswith(b"%PDF-1.4")
    assert mime == "application/pdf"
    assert name == "naks.pdf"

    # Spoofed .pdf extension containing HTML/SVG must be rejected with 415
    spoofed = UploadFile(
        filename="fake.pdf",
        file=io.BytesIO(b"<svg xmlns='http://www.w3.org/2000/svg'><script>alert(1)</script></svg>"),
    )
    with pytest.raises(HTTPException) as exc_spoof:
        await read_scan_upload_with_limit(spoofed)
    assert exc_spoof.value.status_code == 415

    # Oversized payload must abort with 413
    oversized = UploadFile(
        filename="huge.pdf",
        file=io.BytesIO(b"%PDF-1.7\n" + b"0" * 2048),
    )
    with pytest.raises(HTTPException) as exc_size:
        await read_scan_upload_with_limit(oversized, max_bytes=1024)
    assert exc_size.value.status_code == 413
    assert MAX_WELDER_SCAN_BYTES == 15 * 1024 * 1024
