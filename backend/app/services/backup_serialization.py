from __future__ import annotations

import base64
import binascii
import enum
import hashlib
import uuid
from datetime import date, datetime
from typing import Any

from sqlalchemy import LargeBinary, delete
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.audit import AuditLog
from app.models.executive_doc import ExecutiveDoc
from app.models.facility import CustomWeatherStation, Facility, FacilityRdCode
from app.models.incoming_control import (
    IncomingControlAct,
    IncomingControlActDocLink,
    IncomingControlActItem,
    IncomingControlCommissionTemplate,
    IncomingControlDocument,
    IncomingControlResponsiblePerson,
)
from app.models.joint import WeldJoint
from app.models.lab_cycle import (
    LabConclusionDocLinkModel,
    LabConclusionModel,
    LabDocumentModel,
    LabEquipmentItemModel,
    LabOtkCardModel,
    LabPersonnelModel,
    LabProfileModel,
)
from app.models.lab_request import NdtLabRequestModel
from app.models.line import ProjectLine
from app.models.lrv import LrvItem
from app.models.settings import AppSetting, ColumnTemplate
from app.models.test_circuit import TestCircuit
from app.models.user import User
from app.models.welding_tech import (
    Inspector,
    ResponsibleForeman,
    TechCard,
    TechCardDocument,
    TechCardPreheatRule,
    Welder,
    WelderDocument,
    WelderNaksCert,
    WeldingMaterial,
)

MAX_BINARY_SCAN_BYTES = 25 * 1024 * 1024  # 25 MB per document scan

# Topological order respecting foreign-key constraints for all operational domain tables.
DOMAIN_TABLE_MODELS: tuple[type[Any], ...] = (
    Facility,
    FacilityRdCode,
    CustomWeatherStation,
    ProjectLine,
    ExecutiveDoc,
    LrvItem,
    TestCircuit,
    TechCard,
    TechCardPreheatRule,
    TechCardDocument,
    Welder,
    WelderNaksCert,
    WelderDocument,
    IncomingControlAct,
    IncomingControlActItem,
    IncomingControlDocument,
    IncomingControlActDocLink,
    IncomingControlCommissionTemplate,
    IncomingControlResponsiblePerson,
    WeldingMaterial,
    Inspector,
    ResponsibleForeman,
    WeldJoint,
    NdtLabRequestModel,
    LabProfileModel,
    LabPersonnelModel,
    LabEquipmentItemModel,
    LabOtkCardModel,
    LabDocumentModel,
    LabConclusionModel,
    LabConclusionDocLinkModel,
    ColumnTemplate,
    AppSetting,
)

# Full CLI backup/restore order (includes users and append-only audit_logs).
ALL_CLI_TABLE_MODELS: tuple[type[Any], ...] = (
    User,
    *DOMAIN_TABLE_MODELS,
    AuditLog,
)

_USER_FK_COLUMNS = frozenset(
    {"created_by_id", "updated_by_id", "uploaded_by_id", "owner_id", "user_id"}
)


def row_to_backup_dict(obj: Any) -> dict[str, Any]:
    """Serialize an ORM row into a JSON-safe dictionary (with base64 for LargeBinary)."""
    res: dict[str, Any] = {}
    for col in obj.__class__.__mapper__.column_attrs:
        val = getattr(obj, col.key)
        if val is None:
            res[col.key] = None
        elif isinstance(val, (bytes, bytearray, memoryview)):
            res[col.key] = base64.b64encode(bytes(val)).decode("ascii")
        elif hasattr(val, "value"):  # Enum
            res[col.key] = val.value
        elif isinstance(val, datetime):
            res[col.key] = val.isoformat()
        elif hasattr(val, "isoformat"):  # date
            res[col.key] = val.isoformat()
        elif hasattr(val, "hex"):  # UUID
            res[col.key] = str(val)
        elif hasattr(val, "exploded"):  # ipaddress IPv4/IPv6
            res[col.key] = str(val)
        else:
            res[col.key] = val
    return res


def coerce_backup_record_types(
    model_cls: type[Any],
    raw: dict[str, Any],
    *,
    existing_user_ids: set[uuid.UUID] | None = None,
    existing_station_ids: set[uuid.UUID] | None = None,
    max_binary_bytes: int = MAX_BINARY_SCAN_BYTES,
) -> dict[str, Any]:
    """
    Validate and coerce JSON backup row values to ORM column Python types.
    When existing_user_ids / existing_station_ids are supplied (cross-server restore),
    nullable user/station FK references that do not exist on the target server are cleanly nullified.
    """
    coerced: dict[str, Any] = {}
    col_map = {col.key: col for col in model_cls.__mapper__.column_attrs}

    for k, v in raw.items():
        col = col_map.get(k)
        if col is None:
            continue

        if existing_user_ids is not None and k in _USER_FK_COLUMNS:
            if v is None:
                coerced[k] = None
            else:
                try:
                    uid = v if isinstance(v, uuid.UUID) else uuid.UUID(str(v))
                    coerced[k] = uid if uid in existing_user_ids else None
                except (ValueError, TypeError):
                    coerced[k] = None
            continue

        if (
            existing_station_ids is not None
            and model_cls is ProjectLine
            and k == "weather_station_id"
        ):
            if v is None:
                coerced[k] = None
            else:
                try:
                    sid = v if isinstance(v, uuid.UUID) else uuid.UUID(str(v))
                    coerced[k] = sid if sid in existing_station_ids else None
                except (ValueError, TypeError):
                    coerced[k] = None
            continue

        if v is None:
            coerced[k] = None
            continue

        col_type = col.columns[0].type if getattr(col, "columns", None) else None
        is_binary_col = isinstance(col_type, LargeBinary)
        try:
            py_type = getattr(col_type, "python_type", None)
        except (NotImplementedError, AttributeError, Exception):
            py_type = None

        if is_binary_col or (py_type is not None and py_type in (bytes, bytearray)):
            if isinstance(v, (bytes, bytearray)):
                decoded = bytes(v)
            elif isinstance(v, str):
                try:
                    decoded = base64.b64decode(v, validate=True)
                except (binascii.Error, ValueError) as exc:
                    raise ValueError(
                        f"Некорректные бинарные данные (base64) в таблице '{model_cls.__tablename__}'."
                    ) from exc
            else:
                raise ValueError(
                    f"Неверный тип бинарного поля '{k}' в таблице '{model_cls.__tablename__}'."
                )
            if len(decoded) > max_binary_bytes:
                raise ValueError(
                    f"Файл вложений в таблице '{model_cls.__tablename__}' превышает лимит {max_binary_bytes // (1024 * 1024)} МБ."
                )
            expected_sha = raw.get("sha256_hash")
            if isinstance(expected_sha, str) and len(expected_sha.strip()) == 64:
                actual_sha = hashlib.sha256(decoded).hexdigest()
                if actual_sha.lower() != expected_sha.strip().lower():
                    raise ValueError(
                        f"Нарушена контрольная сумма SHA-256 документа в таблице '{model_cls.__tablename__}'."
                    )
            coerced[k] = decoded
            continue

        if py_type is None:
            coerced[k] = v
            continue

        try:
            if issubclass(py_type, datetime) and isinstance(v, str):
                coerced[k] = datetime.fromisoformat(v)
            elif issubclass(py_type, date) and isinstance(v, str):
                coerced[k] = date.fromisoformat(v)
            elif issubclass(py_type, uuid.UUID) and isinstance(v, str):
                coerced[k] = uuid.UUID(v)
            elif issubclass(py_type, enum.Enum) and isinstance(v, str):
                coerced[k] = py_type(v)
            elif py_type is bool or issubclass(py_type, bool):
                if isinstance(v, bool):
                    coerced[k] = v
                elif isinstance(v, str):
                    coerced[k] = v.strip().lower() in ("1", "true", "yes", "on")
                else:
                    coerced[k] = bool(v)
            elif issubclass(py_type, float) and not isinstance(v, float):
                coerced[k] = float(v)
            elif issubclass(py_type, int) and not isinstance(v, int):
                coerced[k] = int(v)
            else:
                coerced[k] = v
        except Exception:
            coerced[k] = v

    return coerced


async def clear_domain_tables_fk_safe(session: AsyncSession) -> None:
    """Clear all domain tables in strict reverse topological FK order (never touches users or audit_logs)."""
    for model_cls in reversed(DOMAIN_TABLE_MODELS):
        if model_cls is AppSetting:
            await session.execute(
                delete(AppSetting).where(
                    (AppSetting.key == "active_template_id")
                    | AppSetting.key.like("ic_header_defaults:%")
                )
            )
        else:
            await session.execute(delete(model_cls))
    await session.flush()
