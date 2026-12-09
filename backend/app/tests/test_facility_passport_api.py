from __future__ import annotations

import uuid
from datetime import datetime, timezone
from types import SimpleNamespace
from typing import Any
from unittest.mock import AsyncMock, patch

import httpx
import pytest
from sqlalchemy.sql.dml import Update
from sqlalchemy.sql.elements import BindParameter, BinaryExpression, BooleanClauseList

from app.api.deps import get_current_user, get_db_session
from app.core.security import hash_password
from app.main import app
from app.models.audit import AuditLog
from app.models.enums import DepartmentEnum, SystemRoleEnum
from app.models.facility import Facility, FacilityRdCode
from app.models.incoming_control import IncomingControlAct
from app.models.joint import WeldJoint
from app.models.lab_request import NdtLabRequestModel
from app.models.line import ProjectLine
from app.models.lrv import LrvItem
from app.models.user import User
from app.models.welding_tech import TechCard, Welder


def _eval_clause(row: Any, clause: Any) -> bool:
    if isinstance(clause, BooleanClauseList):
        op_name = getattr(clause.operator, "__name__", "")
        if "and" in op_name:
            return all(_eval_clause(row, c) for c in clause.clauses)
        if "or" in op_name:
            return any(_eval_clause(row, c) for c in clause.clauses)
        return True

    if isinstance(clause, BinaryExpression):
        left = clause.left
        col_name = getattr(left, "key", None)
        # Support func.lower(func.trim(Facility.name))
        if col_name is None and hasattr(left, "clauses"):
            text_repr = str(left)
            if "facilities.name" in text_repr:
                row_val = str(getattr(row, "name", "") or "").strip().lower()
            else:
                return True
        elif col_name is not None:
            row_val = getattr(row, col_name, None)
        else:
            return True

        if isinstance(clause.right, BindParameter):
            target_val = clause.right.value
        else:
            target_val = getattr(clause.right, "value", clause.right)

        op_name = getattr(clause.operator, "__name__", "")
        if op_name == "eq":
            return row_val == target_val
        if op_name == "ne":
            return row_val != target_val
        if "is_not" in op_name and target_val is None:
            return row_val is not None
        if "ilike" in op_name:
            needle = str(target_val or "").strip("%").lower()
            return needle in str(row_val or "").lower()
        return True

    return True


class _FakeResult:
    def __init__(self, *, scalar_one=None, scalars_all=None) -> None:
        self._scalar_one = scalar_one
        self._scalars_all = scalars_all or []

    def scalar_one_or_none(self):
        return self._scalar_one

    def scalar_one(self):
        return self._scalar_one

    def scalars(self):
        return SimpleNamespace(all=lambda: list(self._scalars_all))


class _FacilityFakeAsyncSession:
    def __init__(self) -> None:
        self.stores: dict[type, dict[Any, Any]] = {
            User: {},
            Facility: {},
            ProjectLine: {},
            LrvItem: {},
            WeldJoint: {},
            IncomingControlAct: {},
            TechCard: {},
            NdtLabRequestModel: {},
            Welder: {},
        }
        self.audit_logs: list[AuditLog] = []

    def add(self, obj: Any) -> None:
        now = datetime.now(timezone.utc)
        if isinstance(obj, AuditLog):
            if obj.id is None:
                obj.id = uuid.uuid4()
            if obj.timestamp is None:
                obj.timestamp = now
            self.audit_logs.append(obj)
            return

        for model_cls, store in self.stores.items():
            if isinstance(obj, model_cls):
                if getattr(obj, "id", None) is None:
                    obj.id = uuid.uuid4()
                store[obj.id] = obj
                return

    async def flush(self) -> None:
        return None

    async def commit(self) -> None:
        return None

    async def execute(self, stmt):
        if isinstance(stmt, Update):
            target_cls = stmt.table.entity_namespace if hasattr(stmt, "table") else None
            table_to_cls = {
                "project_lines": ProjectLine,
                "lrv_items": LrvItem,
                "weld_joints": WeldJoint,
                "incoming_control_acts": IncomingControlAct,
                "tech_cards": TechCard,
                "ndt_lab_requests": NdtLabRequestModel,
            }
            model_cls = table_to_cls.get(getattr(stmt.table, "name", ""))
            if model_cls is not None:
                criteria = getattr(stmt, "_where_criteria", ())
                values = {
                    col.key: (val.value if isinstance(val, BindParameter) else val)
                    for col, val in stmt._values.items()
                }
                for row in self.stores[model_cls].values():
                    if all(_eval_clause(row, c) for c in criteria):
                        for k, v in values.items():
                            setattr(row, k, v)
            return _FakeResult(scalar_one=0)

        sql_text = str(stmt)
        table_map = {
            "FROM facilities": Facility,
            "FROM project_lines": ProjectLine,
            "FROM lrv_items": LrvItem,
            "FROM weld_joints": WeldJoint,
            "FROM incoming_control_acts": IncomingControlAct,
            "FROM tech_cards": TechCard,
            "FROM ndt_lab_requests": NdtLabRequestModel,
            "FROM welders": Welder,
        }
        model_cls = None
        for marker, cls in table_map.items():
            if marker in sql_text:
                model_cls = cls
                break
        if model_cls is None:
            return _FakeResult(scalar_one=0)

        rows = list(self.stores[model_cls].values())
        criteria = getattr(stmt, "_where_criteria", ())
        filtered = [r for r in rows if all(_eval_clause(r, c) for c in criteria)]
        if "count(" in sql_text.lower():
            return _FakeResult(scalar_one=len(filtered))
        return _FakeResult(
            scalar_one=filtered[0] if filtered else None,
            scalars_all=filtered,
        )


def _make_user(login: str, role: SystemRoleEnum, department: DepartmentEnum) -> User:
    now = datetime.now(timezone.utc)
    return User(
        id=uuid.uuid4(),
        login=login,
        password_hash=hash_password("StrongPass1!"),
        full_name=f"Тест {login}",
        role=role,
        department=department,
        position_title=role.value,
        session_number=1,
        is_active=True,
        must_change_password=False,
        version=1,
        created_at=now,
        updated_at=now,
    )


def _seed_facility_world() -> dict[str, Any]:
    db = _FacilityFakeAsyncSession()
    now = datetime.now(timezone.utc)
    superadmin = _make_user("sa", SystemRoleEnum.SUPERADMIN, DepartmentEnum.ALL)
    pto_admin = _make_user("pto_adm", SystemRoleEnum.DEPT_ADMIN, DepartmentEnum.PTO)
    pto_op = _make_user("pto_op", SystemRoleEnum.OPERATOR, DepartmentEnum.PTO)

    fac_id = uuid.uuid4()
    fac = Facility(
        id=fac_id,
        name="КС-9 Старая",
        short_name="КС-9",
        full_name="",
        project_name="",
        object_full_name="",
        sub_object_name="",
        organizations={},
        region="Приморский край",
        latitude=45.93,
        longitude=133.75,
        weather_archive={},
        weather_observations={},
        version=1,
        rd_codes=[
            FacilityRdCode(
                id=uuid.uuid4(),
                facility_id=fac_id,
                code="0092-ТХ-01",
                title="Технологические сети",
                actual_revision="0",
                sub_object_name="",
                contours=[],
            )
        ],
        custom_weather_stations=[],
        created_at=now,
        updated_at=now,
    )
    other_fac = Facility(
        id=uuid.uuid4(),
        name="УКПГ-2В",
        short_name="УКПГ-2В",
        full_name="",
        project_name="",
        object_full_name="",
        sub_object_name="",
        organizations={},
        region="ЯНАО",
        latitude=70.3,
        longitude=68.4,
        weather_archive={},
        weather_observations={},
        version=1,
        rd_codes=[],
        custom_weather_stations=[],
        created_at=now,
        updated_at=now,
    )
    db.add(fac)
    db.add(other_fac)

    line = SimpleNamespace(id=uuid.uuid4(), facility_id=fac_id, object_name="КС-9 Старая")
    lrv = SimpleNamespace(id=uuid.uuid4(), facility_id=fac_id, object_name="КС-9 Старая")
    joint = SimpleNamespace(id=uuid.uuid4(), facility_id=fac_id, object_name="КС-9 Старая")
    ic_act = SimpleNamespace(id=uuid.uuid4(), facility_id=fac_id, object_name="КС-9 Старая")
    tech_card = SimpleNamespace(id=uuid.uuid4(), facility_id=fac_id, object_name="КС-9 Старая")
    lab_req = SimpleNamespace(id=uuid.uuid4(), object_name="КС-9 Старая")
    welder = Welder(
        id=uuid.uuid4(),
        full_name="Иванов Иван Иванович",
        stamp="А123",
        organization="АО СМТ",
        admission_sheets=[
            {"object_name": "КС-9 Старая", "objectName": "КС-9 Старая", "number": "ДЛ-1"}
        ],
        version=1,
    )
    db.stores[ProjectLine][line.id] = line
    db.stores[LrvItem][lrv.id] = lrv
    db.stores[WeldJoint][joint.id] = joint
    db.stores[IncomingControlAct][ic_act.id] = ic_act
    db.stores[TechCard][tech_card.id] = tech_card
    db.stores[NdtLabRequestModel][lab_req.id] = lab_req
    db.stores[Welder][welder.id] = welder

    return {
        "db": db,
        "superadmin": superadmin,
        "pto_admin": pto_admin,
        "pto_op": pto_op,
        "fac": fac,
        "other_fac": other_fac,
        "line": line,
        "lrv": lrv,
        "joint": joint,
        "ic_act": ic_act,
        "tech_card": tech_card,
        "lab_req": lab_req,
        "welder": welder,
    }


@pytest.mark.asyncio
async def test_facility_passport_rbac_and_weather_update_for_pto_admin():
    world = _seed_facility_world()
    db = world["db"]
    fac: Facility = world["fac"]

    app.dependency_overrides[get_db_session] = lambda: db
    try:
        transport = httpx.ASGITransport(app=app)
        async with httpx.AsyncClient(transport=transport, base_url="http://test") as client:
            with (
                patch("app.api.routes.facilities.event_bus.emit_delta", new_callable=AsyncMock),
                patch("app.api.routes.facilities.record_audit_log", new_callable=AsyncMock),
            ):
                # 1. OPERATOR ПТО не может менять объект вообще -> 403
                app.dependency_overrides[get_current_user] = lambda: world["pto_op"]
                r_op = await client.patch(
                    f"/api/facilities/{fac.id}",
                    json={"version": 1, "region": "Хабаровский край"},
                )
                assert r_op.status_code == 403

                # 2. DEPT_ADMIN ПТО не может менять паспортные поля (project_name / organizations) -> 403
                app.dependency_overrides[get_current_user] = lambda: world["pto_admin"]
                r_pto_passport = await client.patch(
                    f"/api/facilities/{fac.id}",
                    json={"version": 1, "project_name": "Чужой проект"},
                )
                assert r_pto_passport.status_code == 403

                r_pto_orgs = await client.patch(
                    f"/api/facilities/{fac.id}",
                    json={
                        "version": 1,
                        "organizations": {"customerSk": {"shortName": "СК"}},
                    },
                )
                assert r_pto_orgs.status_code == 403

                # 3. DEPT_ADMIN ПТО может обновлять метео/регион -> 200
                r_pto_weather = await client.patch(
                    f"/api/facilities/{fac.id}",
                    json={
                        "version": 1,
                        "region": "Хабаровский край",
                        "weather_station": "Дальнереченск",
                    },
                )
                assert r_pto_weather.status_code == 200
                assert r_pto_weather.json()["region"] == "Хабаровский край"
                assert r_pto_weather.json()["version"] == 2
    finally:
        app.dependency_overrides.clear()


@pytest.mark.asyncio
async def test_facility_passport_superadmin_duplicate_check_cascade_rename_and_svok_subobject():
    world = _seed_facility_world()
    db = world["db"]
    fac: Facility = world["fac"]

    app.dependency_overrides[get_db_session] = lambda: db
    app.dependency_overrides[get_current_user] = lambda: world["superadmin"]
    try:
        transport = httpx.ASGITransport(app=app)
        async with httpx.AsyncClient(transport=transport, base_url="http://test") as client:
            with (
                patch("app.api.routes.facilities.event_bus.emit_delta", new_callable=AsyncMock),
                patch("app.api.routes.facilities.record_audit_log", new_callable=AsyncMock),
            ):
                # 1. Дублирующее рабочее имя (в другом регистре) -> 409
                r_dup = await client.patch(
                    f"/api/facilities/{fac.id}",
                    json={"version": 1, "name": " укпг-2в "},
                )
                assert r_dup.status_code == 409

                # 2. SUPERADMIN сохраняет полный паспорт + реквизиты 4 участников + переименование объекта
                r_ok = await client.patch(
                    f"/api/facilities/{fac.id}",
                    json={
                        "version": 1,
                        "name": "КС-9 Дальнереченская",
                        "short_name": "КС-9",
                        "project_name": "Магистральный газопровод «Сахалин – Хабаровск – Владивосток»",
                        "object_full_name": "Этап 12.1. КС-9 «Дальнереченская». Два технологических модуля мощностью ГПА 16 МВт каждый",
                        "sub_object_name": "Общеплощадочные сети",
                        "organizations": {
                            "customer": {"fullName": "ООО «Заказчик»", "shortName": "ООО «Зак»", "inn": "7701000001"},
                            "contractor": {"fullName": "АО «Подрядчик»", "shortName": "АО «Подр»"},
                            "designer": {"fullName": "АО «Проект»", "shortName": "АО «Пр»"},
                            "customerSk": {"fullName": "ООО «СК Заказчика»", "shortName": "ООО «СКЗ»"},
                        },
                    },
                )
                assert r_ok.status_code == 200
                body = r_ok.json()
                assert body["name"] == "КС-9 Дальнереченская"
                assert body["project_name"].startswith("Магистральный газопровод")
                assert body["organizations"]["customerSk"]["shortName"] == "ООО «СКЗ»"
                assert body["version"] == 2

                # Проверка каскадного переименования во всех таблицах и допускных листах сварщика
                assert world["line"].object_name == "КС-9 Дальнереченская"
                assert world["lrv"].object_name == "КС-9 Дальнереченская"
                assert world["joint"].object_name == "КС-9 Дальнереченская"
                assert world["ic_act"].object_name == "КС-9 Дальнереченская"
                assert world["tech_card"].object_name == "КС-9 Дальнереченская"
                assert world["lab_req"].object_name == "КС-9 Дальнереченская"
                assert world["welder"].admission_sheets[0]["object_name"] == "КС-9 Дальнереченская"
                assert world["welder"].admission_sheets[0]["objectName"] == "КС-9 Дальнереченская"

                # 3. PUT /api/facilities/{id}/svok сохраняет sub_object_name для шифра РД
                r_svok = await client.put(
                    f"/api/facilities/{fac.id}/svok",
                    json={
                        "version": 2,
                        "items": [
                            {
                                "code": "0092-ТХ-01",
                                "title": "Технологические трубопроводы",
                                "actual_revision": "Изм. 1",
                                "sub_object_name": "Внутриплощадочные сети технологического газа",
                            }
                        ],
                    },
                )
                assert r_svok.status_code == 200
                svok_body = r_svok.json()
                assert svok_body["rd_codes"][0]["sub_object_name"] == (
                    "Внутриплощадочные сети технологического газа"
                )
    finally:
        app.dependency_overrides.clear()
