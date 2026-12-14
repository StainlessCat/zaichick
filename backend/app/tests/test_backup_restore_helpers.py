from __future__ import annotations

import uuid
from datetime import date, datetime, timezone
from typing import Any

import pytest

from app.models.enums import RecordStatusEnum
from app.models.facility import Facility
from app.models.welding_tech import ResponsibleForeman
from app.services.backup_restore_service import (
    _parse_date_safe,
    _parse_datetime_safe,
    _restore_supplementary_json_sections,
    _safe_uuid,
)


def test_backup_restore_safe_uuid_and_date_parsers() -> None:
    explicit = uuid.uuid4()
    assert _safe_uuid(explicit) == explicit
    assert _safe_uuid(str(explicit)) == explicit

    # Deterministic fallback for invalid/empty raw UUID when seed is provided
    det1 = _safe_uuid("not-a-uuid", "foreman:Иванов И.И.")
    det2 = _safe_uuid(None, "foreman:Иванов И.И.")
    assert det1 == det2
    assert isinstance(det1, uuid.UUID)

    # Empty seed + invalid value produces fresh UUID (never collides with real IDs)
    rand1 = _safe_uuid(None, "")
    rand2 = _safe_uuid("", "")
    assert rand1 != rand2

    # Date parsing: ISO, ISO datetime, RU format, invalid
    assert _parse_date_safe("2026-12-13") == date(2026, 12, 13)
    assert _parse_date_safe("2026-12-13T15:30:00Z") == date(2026, 12, 13)
    assert _parse_date_safe("13.12.2026") == date(2026, 12, 13)
    assert _parse_date_safe(date(2026, 5, 1)) == date(2026, 5, 1)
    assert _parse_date_safe("") is None
    assert _parse_date_safe("invalid") is None

    # Datetime parsing: Z suffix, naive -> UTC, fallback to now(UTC)
    dt_z = _parse_datetime_safe("2026-12-13T10:20:30Z")
    assert dt_z == datetime(2026, 12, 13, 10, 20, 30, tzinfo=timezone.utc)
    dt_naive = _parse_datetime_safe("2026-12-13T10:20:30")
    assert dt_naive.tzinfo == timezone.utc
    dt_fallback = _parse_datetime_safe("bad-dt")
    assert dt_fallback.tzinfo == timezone.utc


class _FakeResult:
    def __init__(self, rows: list[Any]) -> None:
        self._rows = rows

    def scalars(self) -> _FakeResult:
        return self

    def all(self) -> list[Any]:
        return self._rows


class _FakeRestoreSession:
    def __init__(self, facilities: list[Facility]) -> None:
        self._facilities = facilities
        self.added: list[Any] = []

    async def execute(self, stmt: Any) -> _FakeResult:
        sql = str(stmt)
        if "FROM facilities" in sql:
            return _FakeResult(self._facilities)
        return _FakeResult([])

    def add(self, obj: Any) -> None:
        self.added.append(obj)

    async def flush(self) -> None:
        return None


@pytest.mark.asyncio
async def test_restore_supplementary_json_sections_handles_foremen_and_dates() -> None:
    fac = Facility(
        id=uuid.uuid4(),
        name="ГКС Тестовая",
        short_name="ГКС",
        full_name="",
        project_name="",
        object_full_name="",
        sub_object_name="",
        address="",
        region="ЯНАО",
        organizations={},
        weather_archive={},
        weather_observations={},
        version=1,
    )
    session = _FakeRestoreSession([fac])
    report: dict[str, Any] = {}

    payload = {
        "responsibleForemen": [
            {
                "id": "legacy-foreman-1",
                "fullName": "Петров П.П.",
                "position": "Прораб",
                "naksLevel": "II уровень",
                "certNumber": "АЦС-01-1234",
                "certDate": "15.01.2025",
                "naksExpiryDate": "2028-01-15",
                "opoGroups": ["НГДО", "СК"],
                "recordStatus": "VERIFIED",
                "version": 2,
            }
        ],
        "labRequests": [
            {
                "id": "legacy-req-1",
                "requestNumber": "З-001",
                "createdAt": "2026-12-01T08:00:00Z",
                "createdDate": "2026-12-01",
                "acceptedAt": "2026-12-01T09:00:00Z",
                "jointIds": ["j-1"],
            }
        ],
    }

    await _restore_supplementary_json_sections(payload, session, report)  # type: ignore[arg-type]

    foremen = [obj for obj in session.added if isinstance(obj, ResponsibleForeman)]
    assert len(foremen) == 1
    assert foremen[0].full_name == "Петров П.П."
    assert foremen[0].cert_date == date(2025, 1, 15)
    assert foremen[0].naks_expiry_date == date(2028, 1, 15)
    assert foremen[0].record_status == RecordStatusEnum.VERIFIED
    assert report["responsible_foremen"]["inserted"] == 1
    assert report["lab_requests"]["inserted"] == 1
