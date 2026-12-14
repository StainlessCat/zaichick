from __future__ import annotations

import uuid
from datetime import date, datetime
from typing import Any, Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator

from app.models.enums import (
    ExecutiveDocStatusEnum,
    LrvElementCategoryEnum,
    LrvStatusEnum,
    LrvUnitEnum,
    RecordStatusEnum,
)


class LineCompletionStatusOut(BaseModel):
    is_completed: bool
    total_joints: int
    welded_joints: int
    controlled_joints: int
    joints_readiness_pct: float = 0.0
    total_edi: float = 0.0
    welded_edi: float = 0.0
    edi_readiness_pct: float = 0.0
    status_label: str
    ndt_status: str
    ndt_status_badge: str
    rk_required: int
    rk_controlled: int
    uzk_required: int
    uzk_controlled: int
    welder_ndt_deficits: list[str] = Field(default_factory=list)


class ProjectLineCreate(BaseModel):
    legacy_id: str | None = None
    facility_id: uuid.UUID
    object_name: str = Field(min_length=1, max_length=255)
    rd_code: str = Field(min_length=1, max_length=255)
    line_number: str = Field(min_length=1, max_length=128)
    unique_line_id: str | None = None
    line_name: str = ""
    product: str = ""
    test_contour: str = ""
    welding_ntd: str = ""
    control_ntd: str = ""
    quality_level: str = ""
    pipeline_category: str = ""
    working_pressure: str = ""
    working_temperature: str = ""
    rk_percent: float = Field(default=0.0, ge=0.0, le=100.0)
    uzk_percent: float = Field(default=0.0, ge=0.0, le=100.0)
    pvk_percent: float = Field(default=0.0, ge=0.0, le=100.0)
    manual_status: str | None = None
    test_date: date | None = None
    id_status: ExecutiveDocStatusEnum = ExecutiveDocStatusEnum.IN_WORK
    responsible_pto: str | None = Field(default=None, max_length=255)
    weather_station_id: uuid.UUID | None = None
    sort_order: int = 0


class ProjectLineUpdate(BaseModel):
    version: int = Field(ge=1)
    object_name: str | None = None
    rd_code: str | None = None
    line_number: str | None = None
    unique_line_id: str | None = None
    line_name: str | None = None
    product: str | None = None
    test_contour: str | None = None
    welding_ntd: str | None = None
    control_ntd: str | None = None
    quality_level: str | None = None
    pipeline_category: str | None = None
    working_pressure: str | None = None
    working_temperature: str | None = None
    rk_percent: float | None = Field(default=None, ge=0.0, le=100.0)
    uzk_percent: float | None = Field(default=None, ge=0.0, le=100.0)
    pvk_percent: float | None = Field(default=None, ge=0.0, le=100.0)
    manual_status: str | None = None
    test_date: date | None = None
    id_status: ExecutiveDocStatusEnum | None = None
    responsible_pto: str | None = Field(default=None, max_length=255)
    weather_station_id: uuid.UUID | None = None
    sort_order: int | None = None


class ProjectLineOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: uuid.UUID
    legacy_id: str | None = None
    facility_id: uuid.UUID
    object_name: str
    rd_code: str
    line_number: str
    unique_line_id: str
    line_name: str
    product: str
    test_contour: str
    welding_ntd: str
    control_ntd: str
    quality_level: str
    pipeline_category: str
    working_pressure: str
    working_temperature: str
    rk_percent: float
    uzk_percent: float
    pvk_percent: float
    manual_status: str | None = None
    test_date: date | None = None
    id_status: ExecutiveDocStatusEnum = ExecutiveDocStatusEnum.IN_WORK
    responsible_pto: str | None = None
    sort_order: int
    record_status: RecordStatusEnum = RecordStatusEnum.DRAFT
    created_by_id: uuid.UUID | None = None
    version: int
    updated_by_id: uuid.UUID | None = None
    weather_station_id: uuid.UUID | None = None
    created_at: datetime | None = None
    updated_at: datetime | None = None
    computed_status: LineCompletionStatusOut | None = None


class ProjectLineBatchImportRequest(BaseModel):
    items: list[ProjectLineCreate] = Field(min_length=1, max_length=2000)
    duplicate_mode: Literal["skip", "update", "error"] = "skip"


class ProjectLineBatchImportResponse(BaseModel):
    created: list[ProjectLineOut] = Field(default_factory=list)
    updated: list[ProjectLineOut] = Field(default_factory=list)
    skipped: list[str] = Field(default_factory=list)
    errors: list[str] = Field(default_factory=list)


class ProjectLineBatchUpdateItem(ProjectLineUpdate):
    id: uuid.UUID


class ProjectLineBatchUpdateRequest(BaseModel):
    items: list[ProjectLineBatchUpdateItem] = Field(min_length=1, max_length=2000)
    cascade_joints: bool = True


class ProjectLineBatchUpdateResponse(BaseModel):
    items: list[ProjectLineOut] = Field(default_factory=list)
    updated_joints_count: int = 0


class ProjectLineBatchDeleteRequest(BaseModel):
    ids: list[uuid.UUID] = Field(min_length=1, max_length=2000)


class ProjectLineBatchDeleteResponse(BaseModel):
    deleted_ids: list[uuid.UUID] = Field(default_factory=list)


class LineNdtProgressOut(BaseModel):
    unique_line_id: str
    total_joints: int
    welded_joints: int
    inspected_rk_count: int
    inspected_uzk_count: int
    required_rk_pct: float
    required_uzk_pct: float
    actual_rk_pct: float
    actual_uzk_pct: float
    is_rk_fulfilled: bool
    is_uzk_fulfilled: bool


# ---------------------------------------------------------------------------
# LRV Catalog
# ---------------------------------------------------------------------------
class MaterialBatchActSchema(BaseModel):
    model_config = ConfigDict(extra="ignore")
    id: str = Field(min_length=1, max_length=128)
    materialId: str = Field(default="", max_length=128)
    actNumber: str = Field(min_length=1, max_length=128)
    actDate: str = Field(min_length=1, max_length=32)
    certificateNumber: str = Field(default="", max_length=512)
    heatNumber: str | None = Field(default=None, max_length=255)
    serialNumbers: list[str] | None = None
    quantity: float = Field(gt=0.0)
    unit: Literal["шт", "м", "кг", "т", "м³", "м²", "л", "упак", "компл"] = "шт"
    verdict: Literal["accepted", "rejected", "replaced", "pending"] = "accepted"
    inspectorName: str | None = Field(default=None, max_length=255)
    rejectionReason: str | None = Field(default=None, max_length=1024)
    replacementLetter: str | None = Field(default=None, max_length=512)
    replacementDate: str | None = Field(default=None, max_length=32)
    replacedByBatchId: str | None = Field(default=None, max_length=128)
    notes: str | None = Field(default=None, max_length=1024)
    incomingControlActId: str | None = Field(default=None, max_length=128)
    actFormType: str | None = Field(default=None, max_length=32)
    certificateDate: str | None = Field(default=None, max_length=32)
    manufacturingNtd: str | None = Field(default=None, max_length=255)
    batchNumber: str | None = Field(default=None, max_length=255)
    bundleNumber: str | None = Field(default=None, max_length=255)
    documentIds: list[str] | None = None


class MaterialReplacementNoticeSchema(BaseModel):
    model_config = ConfigDict(extra="ignore")
    letterNumber: str = Field(min_length=1, max_length=255)
    letterDate: str = Field(min_length=1, max_length=32)
    approvedBy: str = Field(default="", max_length=255)
    originalMaterialId: str = Field(default="", max_length=128)
    originalMaterialCode: str = Field(default="", max_length=128)
    replacedQuantity: float = Field(default=0.0, ge=0.0)
    reason: str = Field(default="", max_length=1024)
    isActive: bool | None = None
    isNonProjectSubstitution: bool | None = None
    replacementLrvCode: str | None = Field(default=None, max_length=128)
    replacementShortName: str | None = Field(default=None, max_length=255)
    replacementFullName: str | None = Field(default=None, max_length=512)
    replacementMaterial: str | None = Field(default=None, max_length=255)
    replacementNtd: str | None = Field(default=None, max_length=255)
    replacementManufacturer: str | None = Field(default=None, max_length=255)
    replacementDiameterMm: float | None = Field(default=None, ge=0.0)
    replacementWallThickness: float | None = Field(default=None, ge=0.0)


class LrvBatchesUpdateRequest(BaseModel):
    version: int = Field(ge=1)
    batches: list[MaterialBatchActSchema] = Field(default_factory=list, max_length=500)


class LrvItemCreate(BaseModel):
    legacy_id: str | None = None
    facility_id: uuid.UUID
    lrv_code: str = Field(min_length=1, max_length=128)
    rd_code: str = Field(min_length=1, max_length=255)
    object_name: str = Field(min_length=1, max_length=255)
    short_name: str = Field(min_length=1, max_length=255)
    category: LrvElementCategoryEnum | None = None
    material_scope: Literal["piping", "welding_consumable", "general"] | None = None
    connection_type: str | None = None
    material: str = ""
    ntd: str = ""
    manufacturer: str | None = None
    marking: str | None = None
    pn_mpa: str | None = None
    full_name: str | None = None
    dn1: int | None = None
    diameter_mm: float = Field(default=0.0, ge=0.0)
    wall_thickness: float = Field(default=0.0, ge=0.0)
    dn2: int | None = None
    diameter_mm2: float | None = Field(default=None, ge=0.0)
    wall_thickness2: float | None = Field(default=None, ge=0.0)
    spec_qty: float = Field(default=0.0, ge=0.0)
    unit: LrvUnitEnum = LrvUnitEnum.PCS
    status: LrvStatusEnum = LrvStatusEnum.ACTIVE
    replacement_letter: str | None = None
    replacement_date: date | None = None
    batches: list[MaterialBatchActSchema] = Field(default_factory=list, max_length=500)
    parent_material_id: str | None = Field(default=None, max_length=128)
    replacement_notice: MaterialReplacementNoticeSchema | None = None
    sort_order: int = 0


class LrvItemUpdate(BaseModel):
    version: int = Field(ge=1)
    lrv_code: str | None = None
    rd_code: str | None = None
    object_name: str | None = None
    short_name: str | None = None
    category: LrvElementCategoryEnum | None = None
    material_scope: Literal["piping", "welding_consumable", "general"] | None = None
    connection_type: str | None = None
    material: str | None = None
    ntd: str | None = None
    manufacturer: str | None = None
    marking: str | None = None
    pn_mpa: str | None = None
    full_name: str | None = None
    dn1: int | None = None
    diameter_mm: float | None = Field(default=None, ge=0.0)
    wall_thickness: float | None = Field(default=None, ge=0.0)
    dn2: int | None = None
    diameter_mm2: float | None = Field(default=None, ge=0.0)
    wall_thickness2: float | None = Field(default=None, ge=0.0)
    spec_qty: float | None = Field(default=None, ge=0.0)
    unit: LrvUnitEnum | None = None
    status: LrvStatusEnum | None = None
    replacement_letter: str | None = None
    replacement_date: date | None = None
    batches: list[MaterialBatchActSchema] | None = Field(default=None, max_length=500)
    parent_material_id: str | None = Field(default=None, max_length=128)
    replacement_notice: MaterialReplacementNoticeSchema | None = None
    sort_order: int | None = None


class LrvSupersedeRequest(BaseModel):
    version: int = Field(ge=1)
    replacement_letter: str = Field(min_length=1, max_length=512)
    replacement_date: date | None = None
    new_item: LrvItemCreate | None = None


class LrvItemOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: uuid.UUID
    legacy_id: str | None = None
    facility_id: uuid.UUID
    lrv_code: str
    rd_code: str
    object_name: str
    short_name: str
    category: LrvElementCategoryEnum | None = None
    material_scope: str | None = None
    connection_type: str | None = None
    material: str
    ntd: str
    manufacturer: str | None = None
    marking: str | None = None
    pn_mpa: str | None = None
    full_name: str | None = None
    dn1: int | None = None
    diameter_mm: float
    wall_thickness: float
    dn2: int | None = None
    diameter_mm2: float | None = None
    wall_thickness2: float | None = None
    spec_qty: float
    unit: LrvUnitEnum
    status: LrvStatusEnum
    replacement_letter: str | None = None
    replacement_date: date | None = None
    batches: list[dict[str, Any]] = Field(default_factory=list)
    parent_material_id: str | None = None
    replacement_notice: dict[str, Any] | None = None
    sort_order: int
    record_status: RecordStatusEnum = RecordStatusEnum.DRAFT
    created_by_id: uuid.UUID | None = None
    affected_joints: list[str] = Field(default_factory=list)

    @field_validator("batches", mode="before")
    @classmethod
    def _coerce_none_batches(cls, value: Any) -> list[dict[str, Any]]:
        return value if isinstance(value, list) else []
    affected_joints_count: int = 0
    version: int
    created_at: datetime | None = None
    updated_at: datetime | None = None


# ---------------------------------------------------------------------------
# Welding Tech (Welders, NAKS, WPS / TechCards, Materials, Inspectors)
# ---------------------------------------------------------------------------
