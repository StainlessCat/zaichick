from __future__ import annotations

import uuid
from datetime import date, datetime
from typing import Any, Generic, TypeVar

from pydantic import BaseModel, ConfigDict, Field, field_validator
from pydantic.alias_generators import to_camel

T = TypeVar("T")


class PaginatedResponse(BaseModel, Generic[T]):
    """Standard paginated list envelope returned by list endpoints."""

    items: list[T]
    total: int
    limit: int
    offset: int


class ValidationIssueOut(BaseModel):
    id: str
    category: str
    severity: str
    field: str | None = None
    title: str
    message: str


class JointValidationResultOut(BaseModel):
    is_valid_to_save: bool
    errors: list[ValidationIssueOut]
    warnings: list[ValidationIssueOut]


class FieldDiffOut(BaseModel):
    field: str
    client_value: Any
    server_value: Any


class OptimisticConflictOut(BaseModel):
    code: str = "OPTIMISTIC_LOCK_CONFLICT"
    message: str
    entity_type: str
    entity_id: str
    expected_version: int
    actual_server_version: int
    server_record: dict[str, Any]
    field_diffs: list[FieldDiffOut]


# ---------------------------------------------------------------------------
# Facilities & Weather
# ---------------------------------------------------------------------------
class FacilityOrganizationRequisites(BaseModel):
    model_config = ConfigDict(alias_generator=to_camel, populate_by_name=True)

    full_name: str = Field(default="", max_length=512)
    short_name: str = Field(default="", max_length=255)
    inn: str = Field(default="", max_length=32)
    kpp: str = Field(default="", max_length=32)
    ogrn: str = Field(default="", max_length=32)
    legal_address: str = Field(default="", max_length=512)
    actual_address: str = Field(default="", max_length=512)
    phone: str = Field(default="", max_length=128)
    email: str = Field(default="", max_length=255)
    director_position: str = Field(default="", max_length=255)
    director_name: str = Field(default="", max_length=255)
    authority_basis: str = Field(default="", max_length=255)
    representative_position: str = Field(default="", max_length=255)
    representative_name: str = Field(default="", max_length=255)
    representative_order: str = Field(default="", max_length=255)
    sro_name: str = Field(default="", max_length=512)
    sro_inn: str = Field(default="", max_length=32)
    sro_ogrn: str = Field(default="", max_length=32)
    sro_reg_number: str = Field(default="", max_length=128)
    bank_name: str = Field(default="", max_length=255)
    bik: str = Field(default="", max_length=32)
    settlement_account: str = Field(default="", max_length=64)
    corr_account: str = Field(default="", max_length=64)


class FacilityOrganizationsMap(BaseModel):
    model_config = ConfigDict(alias_generator=to_camel, populate_by_name=True)

    customer: FacilityOrganizationRequisites = Field(
        default_factory=FacilityOrganizationRequisites
    )
    contractor: FacilityOrganizationRequisites = Field(
        default_factory=FacilityOrganizationRequisites
    )
    designer: FacilityOrganizationRequisites = Field(
        default_factory=FacilityOrganizationRequisites
    )
    customer_sk: FacilityOrganizationRequisites = Field(
        default_factory=FacilityOrganizationRequisites
    )


class FacilityRdCodeIn(BaseModel):
    code: str = Field(min_length=1, max_length=255)
    title: str = Field(default="", max_length=512)
    actual_revision: str = Field(default="", max_length=128)
    sub_object_name: str = Field(default="", max_length=512)
    contours: list[str] = Field(default_factory=list)


class FacilityRdCodeOut(FacilityRdCodeIn):
    model_config = ConfigDict(from_attributes=True)
    id: uuid.UUID
    facility_id: uuid.UUID


class SvokItemIn(BaseModel):
    code: str = Field(min_length=1, max_length=255)
    previous_code: str | None = Field(default=None, max_length=255)
    title: str = Field(default="", max_length=512)
    actual_revision: str = Field(default="", max_length=128)
    sub_object_name: str = Field(default="", max_length=512)


class FacilitySvokUpdate(BaseModel):
    version: int = Field(ge=1)
    items: list[SvokItemIn] = Field(default_factory=list)


class CustomWeatherStationIn(BaseModel):
    station_code: str = Field(min_length=1, max_length=64)
    name: str = Field(min_length=1, max_length=255)
    region: str = Field(default="", max_length=255)
    latitude: float
    longitude: float
    elevation_m: float | None = None
    device_model: str | None = None
    verification_cert_number: str | None = None
    verification_valid_until: date | None = None
    is_verified: bool = False
    source: str = "custom"


class CustomWeatherStationOut(CustomWeatherStationIn):
    model_config = ConfigDict(from_attributes=True)
    id: uuid.UUID
    facility_id: uuid.UUID
    created_by_id: uuid.UUID | None = None
    created_at: datetime | None = None


class FacilityCreate(BaseModel):
    external_id: str | None = None
    name: str = Field(min_length=1, max_length=255)
    short_name: str = Field(default="", max_length=128)
    full_name: str = Field(default="", max_length=1024)
    project_name: str = Field(default="", max_length=512)
    object_full_name: str = Field(default="", max_length=512)
    sub_object_name: str = Field(default="", max_length=512)
    organizations: FacilityOrganizationsMap = Field(default_factory=FacilityOrganizationsMap)
    region: str = Field(default="", max_length=255)
    address: str = Field(default="", max_length=512)
    latitude: float | None = None
    longitude: float | None = None
    weather_station: str | None = None
    weather_station_id: str | None = None
    weather_station_distance_km: float | None = None
    weather_station_source: str | None = None
    rd_codes: list[FacilityRdCodeIn] = Field(default_factory=list)


class FacilityUpdate(BaseModel):
    version: int = Field(ge=1)
    name: str | None = Field(default=None, min_length=1, max_length=255)
    short_name: str | None = Field(default=None, max_length=128)
    full_name: str | None = Field(default=None, max_length=1024)
    project_name: str | None = Field(default=None, max_length=512)
    object_full_name: str | None = Field(default=None, max_length=512)
    sub_object_name: str | None = Field(default=None, max_length=512)
    organizations: FacilityOrganizationsMap | None = None
    region: str | None = None
    address: str | None = Field(default=None, max_length=512)
    latitude: float | None = None
    longitude: float | None = None
    weather_station: str | None = None
    weather_station_id: str | None = None
    weather_station_distance_km: float | None = None
    weather_station_source: str | None = None
    rd_codes: list[FacilityRdCodeIn] | None = None


class FacilityOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: uuid.UUID
    external_id: str | None = None
    name: str
    short_name: str
    full_name: str = ""
    project_name: str = ""
    object_full_name: str = ""
    sub_object_name: str = ""
    organizations: dict[str, Any] = Field(default_factory=dict)
    region: str
    address: str = ""
    latitude: float | None = None
    longitude: float | None = None
    weather_station: str | None = None
    weather_station_id: str | None = None
    weather_station_distance_km: float | None = None
    weather_station_source: str | None = None
    weather_last_check_status: str | None = None
    weather_last_checked_at: datetime | None = None
    weather_last_error_message: str | None = None
    version: int
    rd_codes: list[FacilityRdCodeOut] = Field(default_factory=list)
    custom_weather_stations: list[CustomWeatherStationOut] = Field(default_factory=list)
    created_at: datetime | None = None
    updated_at: datetime | None = None

    @field_validator(
        "short_name",
        "full_name",
        "project_name",
        "object_full_name",
        "sub_object_name",
        "region",
        "address",
        mode="before",
    )
    @classmethod
    def _coerce_none_str(cls, value: Any) -> str:
        return "" if value is None else str(value)

    @field_validator("organizations", mode="before")
    @classmethod
    def _coerce_none_organizations(cls, value: Any) -> dict[str, Any]:
        return value if isinstance(value, dict) else {}


# ---------------------------------------------------------------------------
# Project Lines (Line List)
# ---------------------------------------------------------------------------
