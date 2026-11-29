from __future__ import annotations

import uuid
from datetime import date, datetime
from typing import Any, Literal

from pydantic import BaseModel, ConfigDict, Field

from app.models.enums import (
    ElementCombinationEnum,
    JointKindEnum,
    RecordStatusEnum,
    WeldingMaterialStatusEnum,
    WeldingMaterialTypeEnum,
    WeldingTypeEnum,
)


class WelderNaksCertIn(BaseModel):
    welding_type: WeldingTypeEnum
    cert_number: str = Field(min_length=1, max_length=128)
    issue_date: date | None = None
    expiry_date: date | None = None
    admission_sheet_number: str | None = None
    admission_sheet_date: date | None = None
    min_diameter_mm: float | None = None
    max_diameter_mm: float | None = None
    min_wall_thickness_mm: float | None = None
    max_wall_thickness_mm: float | None = None
    steel_groups: list[str] | None = None


class WelderNaksCertOut(WelderNaksCertIn):
    model_config = ConfigDict(from_attributes=True)
    id: uuid.UUID
    welder_id: uuid.UUID


class WelderCreate(BaseModel):
    legacy_id: str | None = None
    stamp: str = Field(min_length=1, max_length=64)
    is_brigade: bool = False
    brigade_members: list[str] | None = None
    full_name: str = Field(min_length=1, max_length=255)
    cert_number: str = ""
    cert_issue_date: date | None = None
    cert_expiry_date: date | None = None
    attestation_area: str | None = None
    admission_sheet_number: str | None = None
    admission_sheet_date: date | None = None
    allowed_methods: list[str] = Field(default_factory=list)
    crew_foreman: str = ""
    steel_groups: list[str] | None = None
    min_diameter_mm: float | None = None
    max_diameter_mm: float | None = None
    min_wall_thickness_mm: float | None = None
    max_wall_thickness_mm: float | None = None
    sort_order: int = 0
    naks_certs: list[WelderNaksCertIn] = Field(default_factory=list)


class WelderUpdate(BaseModel):
    version: int = Field(ge=1)
    stamp: str | None = None
    is_brigade: bool | None = None
    brigade_members: list[str] | None = None
    full_name: str | None = None
    cert_number: str | None = None
    cert_issue_date: date | None = None
    cert_expiry_date: date | None = None
    attestation_area: str | None = None
    admission_sheet_number: str | None = None
    admission_sheet_date: date | None = None
    allowed_methods: list[str] | None = None
    crew_foreman: str | None = None
    steel_groups: list[str] | None = None
    min_diameter_mm: float | None = None
    max_diameter_mm: float | None = None
    min_wall_thickness_mm: float | None = None
    max_wall_thickness_mm: float | None = None
    sort_order: int | None = None
    naks_certs: list[WelderNaksCertIn] | None = None


class WelderOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: uuid.UUID
    legacy_id: str | None = None
    stamp: str
    is_brigade: bool
    brigade_members: list[str] | None = None
    full_name: str
    cert_number: str
    cert_issue_date: date | None = None
    cert_expiry_date: date | None = None
    attestation_area: str | None = None
    admission_sheet_number: str | None = None
    admission_sheet_date: date | None = None
    allowed_methods: list[str] = Field(default_factory=list)
    crew_foreman: str
    steel_groups: list[str] | None = None
    min_diameter_mm: float | None = None
    max_diameter_mm: float | None = None
    min_wall_thickness_mm: float | None = None
    max_wall_thickness_mm: float | None = None
    sort_order: int
    record_status: RecordStatusEnum = RecordStatusEnum.DRAFT
    created_by_id: uuid.UUID | None = None
    version: int
    naks_certs: list[WelderNaksCertOut] = Field(default_factory=list)
    created_at: datetime | None = None
    updated_at: datetime | None = None


class WelderNdtQuotaOut(BaseModel):
    stamp: str
    full_name: str
    total_welded: int
    inspected_count: int
    passed_count: int
    defect_count: int
    actual_ndt_pct: float
    required_ndt_pct: float
    is_compliant: bool
    has_minimum_joint_inspected: bool
    penalty_required_joints: int
    status: str
    details: str


class PreheatRuleIn(BaseModel):
    ambient_min_c: float
    ambient_max_c: float
    min_preheat_temp_c: float
    condition_label: str = Field(min_length=1, max_length=255)


class PreheatRuleOut(PreheatRuleIn):
    model_config = ConfigDict(from_attributes=True)
    id: uuid.UUID
    tech_card_id: uuid.UUID


class TechCardCreate(BaseModel):
    legacy_id: str | None = None
    number: str = Field(min_length=1, max_length=128)
    title: str = Field(min_length=1, max_length=512)
    welding_type: WeldingTypeEnum
    joint_kind: JointKindEnum
    element_combination: ElementCombinationEnum
    ntd: str = Field(min_length=1, max_length=255)
    steel_group: str = ""
    min_diameter_mm: float = Field(default=0.0, ge=0.0)
    max_diameter_mm: float = Field(default=9999.0, ge=0.0)
    min_wall_thickness_mm: float = Field(default=0.0, ge=0.0)
    max_wall_thickness_mm: float = Field(default=999.0, ge=0.0)
    recommended_materials: str = ""
    sort_order: int = 0
    preheat_rules: list[PreheatRuleIn] = Field(default_factory=list)


class TechCardUpdate(BaseModel):
    version: int = Field(ge=1)
    number: str | None = None
    title: str | None = None
    welding_type: WeldingTypeEnum | None = None
    joint_kind: JointKindEnum | None = None
    element_combination: ElementCombinationEnum | None = None
    ntd: str | None = None
    steel_group: str | None = None
    min_diameter_mm: float | None = Field(default=None, ge=0.0)
    max_diameter_mm: float | None = Field(default=None, ge=0.0)
    min_wall_thickness_mm: float | None = Field(default=None, ge=0.0)
    max_wall_thickness_mm: float | None = Field(default=None, ge=0.0)
    recommended_materials: str | None = None
    sort_order: int | None = None
    preheat_rules: list[PreheatRuleIn] | None = None


class TechCardOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: uuid.UUID
    legacy_id: str | None = None
    number: str
    title: str
    welding_type: WeldingTypeEnum
    joint_kind: JointKindEnum
    element_combination: ElementCombinationEnum
    ntd: str
    steel_group: str
    min_diameter_mm: float
    max_diameter_mm: float
    min_wall_thickness_mm: float
    max_wall_thickness_mm: float
    recommended_materials: str
    sort_order: int
    record_status: RecordStatusEnum = RecordStatusEnum.DRAFT
    created_by_id: uuid.UUID | None = None
    version: int
    preheat_rules: list[PreheatRuleOut] = Field(default_factory=list)
    created_at: datetime | None = None
    updated_at: datetime | None = None


class WeldingMaterialCreate(BaseModel):
    legacy_id: str | None = None
    brand_and_diameter: str = Field(min_length=1, max_length=255)
    material_type: WeldingMaterialTypeEnum
    welding_method: WeldingTypeEnum
    batch_number: str = ""
    certificate_number: str = ""
    incoming_control_act: str = ""
    incoming_control_date: date | None = None
    status: WeldingMaterialStatusEnum = WeldingMaterialStatusEnum.ADMITTED
    sort_order: int = 0


class WeldingMaterialUpdate(BaseModel):
    version: int = Field(ge=1)
    brand_and_diameter: str | None = None
    material_type: WeldingMaterialTypeEnum | None = None
    welding_method: WeldingTypeEnum | None = None
    batch_number: str | None = None
    certificate_number: str | None = None
    incoming_control_act: str | None = None
    incoming_control_date: date | None = None
    status: WeldingMaterialStatusEnum | None = None
    sort_order: int | None = None


class WeldingMaterialOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: uuid.UUID
    legacy_id: str | None = None
    brand_and_diameter: str
    material_type: WeldingMaterialTypeEnum
    welding_method: WeldingTypeEnum
    batch_number: str
    certificate_number: str
    incoming_control_act: str
    incoming_control_date: date | None = None
    status: WeldingMaterialStatusEnum
    sort_order: int
    record_status: RecordStatusEnum = RecordStatusEnum.DRAFT
    created_by_id: uuid.UUID | None = None
    version: int
    created_at: datetime | None = None
    updated_at: datetime | None = None


class InspectorCreate(BaseModel):
    full_name: str = Field(min_length=1, max_length=255)
    cert_level: str = ""
    lab_name: str = ""


class InspectorOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: uuid.UUID
    full_name: str
    cert_level: str
    lab_name: str
    created_at: datetime | None = None


# ---------------------------------------------------------------------------
# Weld Joints (Normalized, Row-Level OCC + Domain Validation + Field RBAC)
# ---------------------------------------------------------------------------
