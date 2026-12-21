from __future__ import annotations

import uuid
from datetime import datetime, timezone

import pytest
from httpx import ASGITransport, AsyncClient
from sqlalchemy import select

from app.api.deps import get_current_user
from app.core.database import async_session_factory
from app.core.security import hash_password
from app.main import app
from app.models.audit import AuditLog
from app.models.enums import DepartmentEnum, SystemRoleEnum
from app.models.facility import Facility
from app.models.line import ProjectLine
from app.models.user import User


@pytest.mark.asyncio
async def test_line_specification_crud_optimistic_lock_and_audit() -> None:
    suffix = uuid.uuid4().hex[:6]
    async with async_session_factory() as session:
        user = User(
            id=uuid.uuid4(),
            login=f"spec_admin_{suffix}",
            password_hash=hash_password("StrongPass1!"),
            full_name="Инженер ПТО",
            role=SystemRoleEnum.SUPERADMIN,
            department=DepartmentEnum.ALL,
            is_active=True,
            created_at=datetime.now(timezone.utc),
        )
        fac = Facility(
            name=f"Объект-Спец-{suffix}",
            short_name="Спец",
            region="РФ",
            latitude=55.0,
            longitude=37.0,
        )
        session.add_all([user, fac])
        await session.flush()

        line = ProjectLine(
            facility_id=fac.id,
            object_name=fac.name,
            rd_code="0092-ИК3-2",
            line_number="СО1.6/3",
            unique_line_id=f"SPEC-{suffix}",
            line_name="Инженерные коммуникации",
            welding_ntd="ГОСТ 32569-2013",
            control_ntd="ГОСТ 32569-2013",
        )
        session.add(line)
        await session.commit()
        line_id = line.id
        fac_id = fac.id
        user_id = user.id

    app.dependency_overrides[get_current_user] = lambda: user
    try:
        async with AsyncClient(
            transport=ASGITransport(app=app), base_url="http://testserver"
        ) as client:
            # 1. Initially null
            resp_get0 = await client.get(f"/api/line-specifications/{line_id}")
            assert resp_get0.status_code == 200
            assert resp_get0.json() is None

            # 2. Create specification with 3 sections
            payload = {
                "mounting_lead_name": "Голобоков А.О.",
                "items": [
                    {
                        "section_no": 1,
                        "position_number": "1",
                        "lrv_code": "Т-1",
                        "name": "Труба БШ С-57,0х6,0-К48",
                        "size_text": "57х6",
                        "pn_text": "",
                        "material_ntd": "К48, ТУ 14-3Р-137-2015",
                        "quantity_text": "21,675 м",
                        "sort_order": 0,
                    },
                    {
                        "section_no": 2,
                        "position_number": "2",
                        "lrv_code": "О-1",
                        "name": "Отвод ОК I 90-57",
                        "size_text": "50",
                        "pn_text": "12,5 (125)",
                        "material_ntd": "09Г2С, ТУ 1469-017-38948552-2015",
                        "quantity_text": "8 шт",
                        "sort_order": 1,
                    },
                    {
                        "section_no": 3,
                        "position_number": "3",
                        "lrv_code": "ОП-1",
                        "name": "Опора хомутовая ОХК",
                        "size_text": "",
                        "pn_text": "",
                        "material_ntd": "09Г2С, ТТП 9100-2024",
                        "quantity_text": "9 шт",
                        "sort_order": 2,
                    },
                ],
            }
            resp_put1 = await client.put(
                f"/api/line-specifications/{line_id}", json=payload
            )
            assert resp_put1.status_code == 200
            body1 = resp_put1.json()
            assert body1["version"] == 1
            assert len(body1["items"]) == 3
            assert body1["mounting_lead_name"] == "Голобоков А.О."
            spec_id = body1["id"]

            # 3. Update with valid version -> version increments to 2
            payload2 = {**payload, "version": 1, "mounting_lead_name": "Иванов И.И."}
            resp_put2 = await client.put(
                f"/api/line-specifications/{line_id}", json=payload2
            )
            assert resp_put2.status_code == 200
            assert resp_put2.json()["version"] == 2

            # 4. Stale version -> 409 Conflict
            resp_conflict = await client.put(
                f"/api/line-specifications/{line_id}", json=payload2
            )
            assert resp_conflict.status_code == 409

        # 5. Verify audit trail recorded
        async with async_session_factory() as session:
            audits = (
                await session.execute(
                    select(AuditLog).where(
                        AuditLog.entity_type == "line_specification",
                        AuditLog.entity_id == str(spec_id),
                    )
                )
            ).scalars().all()
            assert len(audits) == 2

            # Clean up test line & facility (keep user for append-only audit FK)
            line_row = await session.get(ProjectLine, line_id)
            if line_row is not None:
                await session.delete(line_row)
                await session.flush()
            fac_row = await session.get(Facility, fac_id)
            if fac_row is not None:
                await session.delete(fac_row)
            user_row = await session.get(User, user_id)
            if user_row is not None:
                user_row.is_active = False
            await session.commit()
    finally:
        app.dependency_overrides.pop(get_current_user, None)
