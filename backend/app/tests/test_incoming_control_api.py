from __future__ import annotations

import uuid
from datetime import date, datetime, timezone

import httpx
import pytest
from sqlalchemy import delete, select
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker, create_async_engine
from sqlalchemy.pool import NullPool

from app.api.deps import get_db_session
from app.core.security import create_access_token, hash_password
from app.main import app
from app.models.audit import AuditLog
from app.models.enums import (
    DepartmentEnum,
    LrvStatusEnum,
    LrvUnitEnum,
    RecordStatusEnum,
    SystemRoleEnum,
)
from app.models.facility import Facility
from app.models.incoming_control import (
    IncomingControlAct,
    IncomingControlDocument,
    IncomingControlResponsiblePerson,
)
from app.models.lrv import LrvItem
from app.models.settings import AppSetting
from app.models.user import User
from app.models.welding_tech import WeldingMaterial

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


def _auth_header(user: User) -> dict[str, str]:
    token, _ = create_access_token(
        user_id=user.id,
        login=user.login,
        role=user.role.value,
        session_number=user.session_number or 1,
    )
    return {"Authorization": f"Bearer {token}"}


@pytest.mark.asyncio
async def test_incoming_control_full_lifecycle_on_postgres() -> None:
    now = datetime.now(timezone.utc)
    suffix = uuid.uuid4().hex[:8]
    fac_id = uuid.uuid4()
    lrv_id = uuid.uuid4()
    vk_op_id = uuid.uuid4()
    vk_admin_id = uuid.uuid4()
    pto_op_id = uuid.uuid4()

    async with _session_factory() as session:
        vk_op = User(
            id=vk_op_id,
            login=f"vk_op_{suffix}",
            full_name="Оператор ВК",
            password_hash=hash_password("Pass1234!"),
            role=SystemRoleEnum.OPERATOR,
            department=DepartmentEnum.VK,
            is_active=True,
            must_change_password=False,
        )
        vk_admin = User(
            id=vk_admin_id,
            login=f"vk_adm_{suffix}",
            full_name="Руководитель ВК",
            password_hash=hash_password("Pass1234!"),
            role=SystemRoleEnum.DEPT_ADMIN,
            department=DepartmentEnum.VK,
            is_active=True,
            must_change_password=False,
        )
        pto_op = User(
            id=pto_op_id,
            login=f"pto_op_{suffix}",
            full_name="Инженер ПТО",
            password_hash=hash_password("Pass1234!"),
            role=SystemRoleEnum.OPERATOR,
            department=DepartmentEnum.PTO,
            is_active=True,
            must_change_password=False,
        )
        superadmin = User(
            id=uuid.uuid4(),
            login=f"sa_ic_{suffix}",
            full_name="Администратор ВК",
            password_hash=hash_password("Pass1234!"),
            role=SystemRoleEnum.SUPERADMIN,
            department=DepartmentEnum.ALL,
            is_active=True,
            must_change_password=False,
        )
        fac = Facility(
            id=fac_id,
            name=f"КС Тест ВК {suffix}",
            short_name="КС-ВК",
            region="ЯНАО",
            version=1,
            created_at=now,
            updated_at=now,
        )
        lrv = LrvItem(
            id=lrv_id,
            facility_id=fac_id,
            lrv_code=f"ЛРВ-ВК-{suffix}",
            rd_code="01-10-ТХ",
            object_name=f"КС Тест ВК {suffix}",
            short_name="Труба 219х8",
            material="09Г2С",
            manufacturer="ЧТПЗ",
            diameter_mm=219.0,
            wall_thickness=8.0,
            unit=LrvUnitEnum("м"),
            spec_qty=100.0,
            status=LrvStatusEnum.ACTIVE,
            batches=[],
            sort_order=1,
            version=1,
            created_at=now,
            updated_at=now,
        )
        session.add_all([vk_op, vk_admin, pto_op, superadmin, fac, lrv])
        await session.commit()

    app.dependency_overrides[get_db_session] = _override_db
    try:
        transport = httpx.ASGITransport(app=app)
        async with httpx.AsyncClient(transport=transport, base_url="http://testserver") as client:
            # 1. RBAC: PTO cannot access full IC registry -> 403
            r_pto = await client.get(
                f"/api/incoming-control/acts?facility_id={fac_id}",
                headers=_auth_header(pto_op),
            )
            assert r_pto.status_code == 403, r_pto.text

            # 2. Next number suggestion for empty facility -> "1"
            r_next = await client.get(
                f"/api/incoming-control/next-number?facility_id={fac_id}",
                headers=_auth_header(vk_op),
            )
            assert r_next.status_code == 200, r_next.text
            assert r_next.json()["suggested_number"] == "1"

            # 3. Header defaults GET & PUT
            r_def_get = await client.get(
                f"/api/incoming-control/header-defaults?facility_id={fac_id}",
                headers=_auth_header(vk_op),
            )
            assert r_def_get.status_code == 200, r_def_get.text

            r_def_put = await client.put(
                f"/api/incoming-control/header-defaults?facility_id={fac_id}",
                json={
                    "org_ministry": "ПАО Газпром",
                    "org_trust": "Трест №1",
                    "org_smu": "СМУ-1",
                    "org_site": "Участок 2",
                    "construction_project": "МГ Сила Сибири",
                    "construction_object": "КС-1",
                    "pipeline_binding": "ПК 100+00",
                },
                headers=_auth_header(vk_op),
            )
            assert r_def_put.status_code == 200, r_def_put.text
            assert r_def_put.json()["org_trust"] == "Трест №1"

            # 4. Responsible persons CRUD
            r_rp = await client.post(
                "/api/incoming-control/responsible-persons",
                json={
                    "facility_id": str(fac_id),
                    "organization": "ООО Подрядчик",
                    "position": "Инженер ВК",
                    "full_name": "Сидоров С.С.",
                    "role_label": "Представитель подрядчика",
                },
                headers=_auth_header(vk_op),
            )
            assert r_rp.status_code == 201, r_rp.text
            rp_id = r_rp.json()["id"]

            r_rp_list = await client.get(
                f"/api/incoming-control/responsible-persons?facility_id={fac_id}",
                headers=_auth_header(vk_op),
            )
            assert r_rp_list.status_code == 200, r_rp_list.text
            assert any(p["id"] == rp_id for p in r_rp_list.json())

            # 5. Upload PDF document
            minimal_pdf = b"%PDF-1.4\n1 0 obj\n<<>>\nendobj\ntrailer\n<<>>\n%%EOF\n"
            r_doc = await client.post(
                "/api/incoming-control/documents",
                data={
                    "facility_id": str(fac_id),
                    "scope": "LIBRARY",
                    "doc_type": "FACTORY_CERT",
                    "doc_number": "СЕРТ-777",
                    "doc_date": "2026-12-01",
                    "issuer": "ЧТПЗ",
                    "title": "Сертификат качества",
                },
                files={"file": ("cert_777.pdf", minimal_pdf, "application/pdf")},
                headers=_auth_header(vk_op),
            )
            assert r_doc.status_code == 201, r_doc.text
            doc_id = r_doc.json()["id"]

            # Download document content (also accessible to PTO)
            r_doc_dl = await client.get(
                f"/api/incoming-control/documents/{doc_id}/content",
                headers=_auth_header(pto_op),
            )
            assert r_doc_dl.status_code == 200, r_doc_dl.text
            assert r_doc_dl.content == minimal_pdf

            # 6. Create Incoming Control Act (with conduct_immediately=True -> VERIFIED + LRV sync!)
            act_payload = {
                "facility_id": str(fac_id),
                "object_name": f"КС Тест ВК {suffix}",
                "act_number": f"ВК-001-{suffix}",
                "act_date": "2026-12-10",
                "form_type": "FORM_2_1",
                "inspection_type": "Сплошной",
                "rd_code": "01-10-ТХ",
                "org_trust": "Трест №1",
                "supporting_docs": [
                    {"id": "sd-1", "title": "Сертификат", "number": "СЕРТ-777", "date": "2026-12-01"}
                ],
                "commission_members": [
                    {
                        "roleLabel": "Инженер ВК",
                        "organization": "ООО Подрядчик",
                        "position": "Инженер",
                        "fullName": "Сидоров С.С.",
                    }
                ],
                "conduct_immediately": True,
                "document_ids": [doc_id],
                "items": [
                    {
                        "lrv_item_id": str(lrv_id),
                        "lrv_code": f"ЛРВ-ВК-{suffix}",
                        "rd_code": "01-10-ТХ",
                        "product_name": "Труба 219х8",
                        "geometry": "219x8",
                        "quantity": 24.5,
                        "unit": "м",
                        "certificate_title": "Сертификат качества",
                        "certificate_number": "СЕРТ-777",
                        "certificate_date": "2026-12-01",
                        "manufacturing_ntd": "ГОСТ 8732-78",
                        "manufacturer": "ЧТПЗ",
                        "heat_number": "ПЛ-99",
                        "verdict": "accepted",
                    }
                ],
            }
            r_create = await client.post(
                "/api/incoming-control/acts",
                json=act_payload,
                headers=_auth_header(vk_op),
            )
            assert r_create.status_code == 201, r_create.text
            act_data = r_create.json()
            act_id = act_data["id"]
            assert act_data["record_status"] == "VERIFIED"
            assert len(act_data["items"]) == 1
            assert len(act_data["documents"]) == 1

            # 7. List acts & search
            r_list = await client.get(
                f"/api/incoming-control/acts?facility_id={fac_id}&search=СЕРТ-777",
                headers=_auth_header(vk_op),
            )
            assert r_list.status_code == 200, r_list.text
            assert r_list.json()["total"] == 1

            # 8. PTO can read linked summary by LRV
            r_by_lrv = await client.get(
                f"/api/incoming-control/by-lrv/{lrv_id}",
                headers=_auth_header(pto_op),
            )
            assert r_by_lrv.status_code == 200, r_by_lrv.text
            assert len(r_by_lrv.json()) == 1

            # 9. Update act (must revert to DRAFT or edit by DEPT_ADMIN) + OCC conflict check
            r_upd_409 = await client.patch(
                f"/api/incoming-control/acts/{act_id}",
                json={"version": 99, "notes": "stale"},
                headers=_auth_header(vk_admin),
            )
            assert r_upd_409.status_code == 409, r_upd_409.text

            r_upd = await client.patch(
                f"/api/incoming-control/acts/{act_id}",
                json={
                    "version": 1,
                    "notes": "Проверено полностью",
                    "items": act_payload["items"],
                    "document_ids": [doc_id],
                },
                headers=_auth_header(vk_admin),
            )
            assert r_upd.status_code == 200, r_upd.text
            assert r_upd.json()["version"] == 2
            assert r_upd.json()["notes"] == "Проверено полностью"

            # 10. Status transition VERIFIED -> LOCKED -> DRAFT
            r_lock = await client.patch(
                f"/api/incoming-control/acts/{act_id}/status",
                json={"record_status": "LOCKED", "version": 2},
                headers=_auth_header(vk_admin),
            )
            assert r_lock.status_code == 200, r_lock.text
            assert r_lock.json()["record_status"] == "LOCKED"

            # 11. Unlock LOCKED -> DRAFT: DEPT_ADMIN is forbidden (403), SUPERADMIN succeeds
            r_unlock_403 = await client.patch(
                f"/api/incoming-control/acts/{act_id}/status",
                json={"record_status": "DRAFT", "version": 3, "reason": "Корректировка"},
                headers=_auth_header(vk_admin),
            )
            assert r_unlock_403.status_code == 403, r_unlock_403.text

            r_unlock = await client.patch(
                f"/api/incoming-control/acts/{act_id}/status",
                json={"record_status": "DRAFT", "version": 3, "reason": "Корректировка"},
                headers=_auth_header(superadmin),
            )
            assert r_unlock.status_code == 200, r_unlock.text

            r_del = await client.delete(
                f"/api/incoming-control/acts/{act_id}",
                headers=_auth_header(vk_admin),
            )
            assert r_del.status_code == 204, r_del.text
    finally:
        app.dependency_overrides.clear()
        async with _session_factory() as session:
            await session.execute(delete(IncomingControlAct).where(IncomingControlAct.facility_id == fac_id))
            await session.execute(delete(IncomingControlDocument).where(IncomingControlDocument.facility_id == fac_id))
            await session.execute(delete(IncomingControlResponsiblePerson).where(IncomingControlResponsiblePerson.facility_id == fac_id))
            await session.execute(delete(AppSetting).where(AppSetting.key == f"ic_header_defaults:{fac_id}"))
            await session.execute(delete(WeldingMaterial).where(WeldingMaterial.lrv_code == f"ЛРВ-ВК-{suffix}"))
            await session.execute(delete(LrvItem).where(LrvItem.id == lrv_id))
            await session.execute(delete(Facility).where(Facility.id == fac_id))
            await session.commit()
