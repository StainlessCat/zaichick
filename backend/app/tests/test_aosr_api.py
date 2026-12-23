from __future__ import annotations

import uuid

import httpx
import pytest
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker, create_async_engine
from sqlalchemy.pool import NullPool

from app.api.deps import get_current_user, get_db_session
from app.core.security import hash_password
from app.main import app
from app.models.aosr import AosrAct
from app.models.enums import DepartmentEnum, RoleEnum
from app.models.facility import Facility
from app.models.line import ProjectLine
from app.models.user import User

TEST_DATABASE_URL = (
    "postgresql+asyncpg://zaychick:zaychick_dev_password@127.0.0.1:5432/zaychick_test"
)
_engine = create_async_engine(TEST_DATABASE_URL, poolclass=NullPool)
_session_factory = async_sessionmaker(
    bind=_engine, class_=AsyncSession, expire_on_commit=False, autoflush=False
)


async def _override_db():
    async with _session_factory() as session:
        session.info["pending_sse_events"] = []
        try:
            yield session
            if session.is_active and session.in_transaction():
                await session.commit()
        except Exception:
            if session.is_active and session.in_transaction():
                await session.rollback()
            raise


@pytest.mark.asyncio
async def test_aosr_upsert_and_optimistic_lock() -> None:
    app.dependency_overrides[get_db_session] = _override_db
    uid = uuid.uuid4().hex[:8]
    user_id = uuid.uuid4()
    fac_id = uuid.uuid4()
    line_id = uuid.uuid4()
    user_obj = User(
        id=user_id,
        login=f"pto_{uid}",
        password_hash=hash_password("Pass123!"),
        full_name="Инженер ПТО",
        role=RoleEnum.OPERATOR,
        department=DepartmentEnum.PTO,
        is_active=True,
    )
    app.dependency_overrides[get_current_user] = lambda: user_obj
    headers: dict[str, str] = {}

    try:
        async with _session_factory() as s:
            s.add(user_obj)
            s.add(
                Facility(
                    id=fac_id,
                    name=f"УКПГ-АОСР-{uid}",
                    short_name=f"УКПГ-{uid}",
                    region="Иркутская область",
                    latitude=58.0,
                    longitude=107.0,
                )
            )
            s.add(
                ProjectLine(
                    id=line_id,
                    facility_id=fac_id,
                    object_name=f"УКПГ-АОСР-{uid}",
                    rd_code=f"0092-ИК1-{uid}",
                    line_number="1.1",
                    unique_line_id=f"0092-ИК1-{uid}-1.1",
                    line_name="Газ сырой",
                )
            )
            await s.commit()

        async with httpx.AsyncClient(
            transport=httpx.ASGITransport(app=app), base_url="http://testserver"
        ) as client:
            # 1. Initially empty
            r0 = await client.get(f"/api/aosr/{line_id}", headers=headers)
            assert r0.status_code == 200
            assert r0.json() is None

            # 2. Create AOSR
            r1 = await client.put(
                f"/api/aosr/{line_id}",
                headers=headers,
                json={
                    "act_number": "000-ИК1-1-1.1",
                    "act_date": "2026-08-26",
                    "work_mode": "subcontractor",
                    "payload_json": {"workIntroText": "Монтаж линии 1.1"},
                },
            )
            assert r1.status_code == 200, r1.text
            d1 = r1.json()
            assert d1["act_number"] == "000-ИК1-1-1.1"
            assert d1["version"] == 1

            # 3. Update with valid version -> version 2
            r2 = await client.put(
                f"/api/aosr/{line_id}",
                headers=headers,
                json={
                    "act_number": "000-ИК1-1-1.1",
                    "act_date": "2026-08-27",
                    "work_mode": "contractor",
                    "payload_json": {"workIntroText": "Монтаж линии 1.1 (обновлено)"},
                    "version": 1,
                },
            )
            assert r2.status_code == 200, r2.text
            assert r2.json()["version"] == 2

            # 4. Stale version -> HTTP 409 Conflict
            r3 = await client.put(
                f"/api/aosr/{line_id}",
                headers=headers,
                json={
                    "act_number": "000-ИК1-1-1.1",
                    "act_date": "2026-08-28",
                    "work_mode": "contractor",
                    "payload_json": {},
                    "version": 1,
                },
            )
            assert r3.status_code == 409
    finally:
        app.dependency_overrides.pop(get_db_session, None)
        app.dependency_overrides.pop(get_current_user, None)
        async with _session_factory() as s:
            act = (
                await s.execute(select(AosrAct).where(AosrAct.line_id == line_id))
            ).scalar_one_or_none()
            if act:
                await s.delete(act)
            ln = (
                await s.execute(select(ProjectLine).where(ProjectLine.id == line_id))
            ).scalar_one_or_none()
            if ln:
                await s.delete(ln)
            fac = (
                await s.execute(select(Facility).where(Facility.id == fac_id))
            ).scalar_one_or_none()
            if fac:
                await s.delete(fac)
            await s.commit()
