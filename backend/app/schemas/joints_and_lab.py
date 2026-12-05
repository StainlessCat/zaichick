from __future__ import annotations

import uuid
from datetime import date, datetime
from typing import Any, Literal

from pydantic import BaseModel, ConfigDict, Field

from app.models.enums import (
    ControlResultEnum,
    JointKindEnum,
    JointTypeEnum,
    NdtMethodEnum,
    RecordStatusEnum,
    WeldingTypeEnum,
)
from .common import ValidationIssueOut


class WeldJointCreate(BaseModel):
    legacy_id: str | None = None
    line_id: uuid.UUID
    facility_id: uuid.UUID | None = None
    test_circuit_id: uuid.UUID | None = None
    lrv1_item_id: uuid.UUID | None = None
    lrv2_item_id: uuid.UUID | None = None
    tech_card_id: uuid.UUID | None = None

    object_name: str = Field(default="", max_length=255)
    rd_code: str = Field(default="", max_length=255)
    contour: str = ""
    line_number: str = ""
    unique_line_id: str = ""

    joint_number: str = Field(min_length=1, max_length=64)
    is_supplementary: bool = False
    joint_kind: JointKindEnum = JointKindEnum.BUTT
    joint_type: JointTypeEnum = JointTypeEnum.MOUNTING
    diameter_mm: float = Field(default=0.0, ge=0.0)
    diameter_inch: str = ""
    equiv_diameter_inch: float | None = None
    wall_thickness: float = Field(default=0.0, ge=0.0)

    lrv1_code: str = ""
    elem1_name: str = ""
    elem1_material: str = ""
    elem1_ntd: str = ""
    elem1_diameter_mm: float | None = None
    elem1_wall_thickness: float | None = None
    elem1_factory_number: str | None = None
    elem1_manufacturer: str | None = None
    elem1_length: str | None = None
    elem1_cert_number: str | None = None
    elem1_heat_number: str | None = None
    elem1_batch_number: str | None = None

    lrv2_code: str = ""
    elem2_name: str = ""
    elem2_material: str = ""
    elem2_ntd: str = ""
    elem2_diameter_mm: float | None = None
    elem2_wall_thickness: float | None = None
    elem2_factory_number: str | None = None
    elem2_manufacturer: str | None = None
    elem2_length: str | None = None
    elem2_cert_number: str | None = None
    elem2_heat_number: str | None = None
    elem2_batch_number: str | None = None

    welding_type: str = ""
    gost_joint_type: str | None = None
    welding_position: str | None = None
    welding_date: date | None = None
    welder_stamp: str = ""
    welder_stamps_list: list[str] | None = None
    brigade_stamp: str | None = None
    welding_materials: str = ""
    ambient_temp_c: float | None = None
    weather_source: str | None = None
    preheat_temp: str | None = None
    responsible_person: str = ""
    welder_full_name: str = ""
    welder_cert_number: str = ""
    tech_card_number: str = ""

    vik_result: ControlResultEnum = ControlResultEnum.NOT_CONDUCTED
    vik_date: date | None = None
    vik_inspector: str = ""
    vik_report_number: str | None = None

    ndt_type: NdtMethodEnum = NdtMethodEnum.NOT_REQUIRED
    ndt_date: date | None = None
    ndt_result: ControlResultEnum = ControlResultEnum.NOT_CONDUCTED
    ndt_inspector: str = ""
    ndt_report_number: str | None = None

    dup_ndt_type: NdtMethodEnum = NdtMethodEnum.NOT_REQUIRED
    dup_ndt_date: date | None = None
    dup_ndt_result: ControlResultEnum = ControlResultEnum.NOT_CONDUCTED
    dup_ndt_inspector: str = ""
    dup_ndt_report_number: str | None = None

    root_weld_control: str | None = None
    steeloscopy_info: str | None = None
    heat_treat_operator: str | None = None
    heat_treat_diagram_number: str | None = None
    hardness_test_info: str | None = None
    ferrite_phase_info: str | None = None
    lab_conclusions: dict[str, Any] | None = None

    repair_action: str | None = None
    repair_date: date | None = None
    repair_tech_card: str | None = None
    repair_welder_stamp: str | None = None
    repair_foreman: str | None = None
    repair_length_mm: float | None = None
    repair_defect_type: str | None = None
    repair_count: int = Field(default=0, ge=0)

    repair_vik_number: str | None = None
    repair_vik_date: date | None = None
    repair_vik_result: ControlResultEnum | None = None
    repair_vik_inspector: str | None = None

    repair_ndt_type: NdtMethodEnum | None = None
    repair_ndt_number: str | None = None
    repair_ndt_date: date | None = None
    repair_ndt_result: ControlResultEnum | None = None
    repair_ndt_inspector: str | None = None

    repair_dup_ndt_type: NdtMethodEnum | None = None
    repair_dup_ndt_number: str | None = None
    repair_dup_ndt_date: date | None = None
    repair_dup_ndt_result: ControlResultEnum | None = None
    repair_dup_ndt_inspector: str | None = None

    sort_order: int = 0


class WeldJointUpdate(BaseModel):
    version: int = Field(ge=1)
    facility_id: uuid.UUID | None = None
    test_circuit_id: uuid.UUID | None = None
    lrv1_item_id: uuid.UUID | None = None
    lrv2_item_id: uuid.UUID | None = None
    tech_card_id: uuid.UUID | None = None

    object_name: str | None = None
    rd_code: str | None = None
    contour: str | None = None
    line_number: str | None = None
    unique_line_id: str | None = None

    joint_number: str | None = None
    is_supplementary: bool | None = None
    joint_kind: JointKindEnum | None = None
    joint_type: JointTypeEnum | None = None
    diameter_mm: float | None = Field(default=None, ge=0.0)
    diameter_inch: str | None = None
    equiv_diameter_inch: float | None = None
    wall_thickness: float | None = Field(default=None, ge=0.0)

    lrv1_code: str | None = None
    elem1_name: str | None = None
    elem1_material: str | None = None
    elem1_ntd: str | None = None
    elem1_diameter_mm: float | None = None
    elem1_wall_thickness: float | None = None
    elem1_factory_number: str | None = None
    elem1_manufacturer: str | None = None
    elem1_length: str | None = None
    elem1_cert_number: str | None = None
    elem1_heat_number: str | None = None
    elem1_batch_number: str | None = None

    lrv2_code: str | None = None
    elem2_name: str | None = None
    elem2_material: str | None = None
    elem2_ntd: str | None = None
    elem2_diameter_mm: float | None = None
    elem2_wall_thickness: float | None = None
    elem2_factory_number: str | None = None
    elem2_manufacturer: str | None = None
    elem2_length: str | None = None
    elem2_cert_number: str | None = None
    elem2_heat_number: str | None = None
    elem2_batch_number: str | None = None

    welding_type: str | None = None
    gost_joint_type: str | None = None
    welding_position: str | None = None
    welding_date: date | None = None
    welder_stamp: str | None = None
    welder_stamps_list: list[str] | None = None
    brigade_stamp: str | None = None
    welding_materials: str | None = None
    ambient_temp_c: float | None = None
    weather_source: str | None = None
    preheat_temp: str | None = None
    responsible_person: str | None = None
    welder_full_name: str | None = None
    welder_cert_number: str | None = None
    tech_card_number: str | None = None

    vik_result: ControlResultEnum | None = None
    vik_date: date | None = None
    vik_inspector: str | None = None
    vik_report_number: str | None = None

    ndt_type: NdtMethodEnum | None = None
    ndt_date: date | None = None
    ndt_result: ControlResultEnum | None = None
    ndt_inspector: str | None = None
    ndt_report_number: str | None = None

    dup_ndt_type: NdtMethodEnum | None = None
    dup_ndt_date: date | None = None
    dup_ndt_result: ControlResultEnum | None = None
    dup_ndt_inspector: str | None = None
    dup_ndt_report_number: str | None = None

    root_weld_control: str | None = None
    steeloscopy_info: str | None = None
    heat_treat_operator: str | None = None
    heat_treat_diagram_number: str | None = None
    hardness_test_info: str | None = None
    ferrite_phase_info: str | None = None
    lab_conclusions: dict[str, Any] | None = None

    repair_action: str | None = None
    repair_date: date | None = None
    repair_tech_card: str | None = None
    repair_welder_stamp: str | None = None
    repair_foreman: str | None = None
    repair_length_mm: float | None = None
    repair_defect_type: str | None = None
    repair_count: int | None = Field(default=None, ge=0)

    repair_vik_number: str | None = None
    repair_vik_date: date | None = None
    repair_vik_result: ControlResultEnum | None = None
    repair_vik_inspector: str | None = None

    repair_ndt_type: NdtMethodEnum | None = None
    repair_ndt_number: str | None = None
    repair_ndt_date: date | None = None
    repair_ndt_result: ControlResultEnum | None = None
    repair_ndt_inspector: str | None = None

    repair_dup_ndt_type: NdtMethodEnum | None = None
    repair_dup_ndt_number: str | None = None
    repair_dup_ndt_date: date | None = None
    repair_dup_ndt_result: ControlResultEnum | None = None
    repair_dup_ndt_inspector: str | None = None

    sort_order: int | None = None


class WeldJointBulkUpdateItem(WeldJointUpdate):
    id: uuid.UUID


class WeldJointBulkUpdateRequest(BaseModel):
    items: list[WeldJointBulkUpdateItem] = Field(min_length=1, max_length=200)


class WeldJointValidateRequest(BaseModel):
    joint_id: uuid.UUID | None = None
    joint: WeldJointCreate


class WeldJointOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: uuid.UUID
    legacy_id: str | None = None
    line_id: uuid.UUID
    facility_id: uuid.UUID | None = None
    test_circuit_id: uuid.UUID | None = None
    lrv1_item_id: uuid.UUID | None = None
    lrv2_item_id: uuid.UUID | None = None
    tech_card_id: uuid.UUID | None = None
    updated_by_id: uuid.UUID | None = None

    object_name: str
    rd_code: str
    contour: str
    line_number: str
    unique_line_id: str

    joint_number: str
    is_supplementary: bool
    joint_kind: JointKindEnum
    joint_type: JointTypeEnum
    diameter_mm: float
    diameter_inch: str
    equiv_diameter_inch: float | None = None
    wall_thickness: float

    lrv1_code: str
    elem1_name: str
    elem1_material: str
    elem1_ntd: str
    elem1_diameter_mm: float | None = None
    elem1_wall_thickness: float | None = None
    elem1_factory_number: str | None = None
    elem1_manufacturer: str | None = None
    elem1_length: str | None = None
    elem1_cert_number: str | None = None
    elem1_heat_number: str | None = None
    elem1_batch_number: str | None = None

    lrv2_code: str
    elem2_name: str
    elem2_material: str
    elem2_ntd: str
    elem2_diameter_mm: float | None = None
    elem2_wall_thickness: float | None = None
    elem2_factory_number: str | None = None
    elem2_manufacturer: str | None = None
    elem2_length: str | None = None
    elem2_cert_number: str | None = None
    elem2_heat_number: str | None = None
    elem2_batch_number: str | None = None

    welding_type: str
    gost_joint_type: str | None = None
    welding_position: str | None = None
    welding_date: date | None = None
    welder_stamp: str
    welder_stamps_list: list[str] | None = None
    brigade_stamp: str | None = None
    welding_materials: str
    ambient_temp_c: float | None = None
    weather_source: str | None = None
    preheat_temp: str | None = None
    responsible_person: str
    welder_full_name: str
    welder_cert_number: str
    tech_card_number: str

    vik_result: ControlResultEnum
    vik_date: date | None = None
    vik_inspector: str
    vik_report_number: str | None = None

    ndt_type: NdtMethodEnum
    ndt_date: date | None = None
    ndt_result: ControlResultEnum
    ndt_inspector: str
    ndt_report_number: str | None = None

    dup_ndt_type: NdtMethodEnum
    dup_ndt_date: date | None = None
    dup_ndt_result: ControlResultEnum
    dup_ndt_inspector: str
    dup_ndt_report_number: str | None = None

    root_weld_control: str | None = None
    steeloscopy_info: str | None = None
    heat_treat_operator: str | None = None
    heat_treat_diagram_number: str | None = None
    hardness_test_info: str | None = None
    ferrite_phase_info: str | None = None
    lab_conclusions: dict[str, Any] | None = None

    repair_action: str | None = None
    repair_date: date | None = None
    repair_tech_card: str | None = None
    repair_welder_stamp: str | None = None
    repair_foreman: str | None = None
    repair_length_mm: float | None = None
    repair_defect_type: str | None = None
    repair_count: int

    repair_vik_number: str | None = None
    repair_vik_date: date | None = None
    repair_vik_result: ControlResultEnum | None = None
    repair_vik_inspector: str | None = None

    repair_ndt_type: NdtMethodEnum | None = None
    repair_ndt_number: str | None = None
    repair_ndt_date: date | None = None
    repair_ndt_result: ControlResultEnum | None = None
    repair_ndt_inspector: str | None = None

    repair_dup_ndt_type: NdtMethodEnum | None = None
    repair_dup_ndt_number: str | None = None
    repair_dup_ndt_date: date | None = None
    repair_dup_ndt_result: ControlResultEnum | None = None
    repair_dup_ndt_inspector: str | None = None

    sort_order: int
    record_status: RecordStatusEnum = RecordStatusEnum.DRAFT
    created_by_id: uuid.UUID | None = None
    version: int
    updated_by: str
    created_at: datetime | None = None
    updated_at: datetime | None = None
    warnings: list[ValidationIssueOut] = Field(default_factory=list)


# ---------------------------------------------------------------------------
# Readiness, Journals, Templates
# ---------------------------------------------------------------------------
class ReadinessRowOut(BaseModel):
    group_key: str
    sub_label: str
    total_joints: int
    supplementary_joints: int
    welded_count: int
    vik_passed_count: int
    ndt_passed_count: int
    dup_ndt_passed_count: int
    repair_count: int
    fully_completed_count: int
    welding_pct: int
    readiness_pct: int
    total_equiv_diameter_mm: float
    total_nominal_inches: float
    total_equiv_inches: float
    welded_equiv_inches: float
    equiv_welding_pct: int
    ndt_not_required_count: int = 0
    total_lines_count: int = 0
    signed_id_lines_count: int = 0
    id_readiness_pct: int = 0
    line_id_status: str | None = None
    test_allowance_status: str | None = None


class JournalCompletenessOut(BaseModel):
    is_fully_complete: bool
    total_joints: int
    joints_with_missing_data_count: int
    missing_summary: dict[str, int]
    missing_items: list[dict[str, Any]]


class JournalPreviewRowOut(BaseModel):
    joint_id: str
    joint_number: str
    line_number: str
    cells: list[str]
    is_fully_accepted: bool
    is_in_repair: bool
    record_status: RecordStatusEnum = RecordStatusEnum.DRAFT


class JournalPreviewResponse(BaseModel):
    standard: str
    total: int
    rows: list[JournalPreviewRowOut]
    completeness: JournalCompletenessOut


class ColumnTemplateCreate(BaseModel):
    id: str | None = None
    name: str = Field(min_length=1, max_length=255)
    description: str = ""
    is_system: bool = False
    column_order: list[str] = Field(default_factory=list)
    visible_columns: list[str] = Field(default_factory=list)
    custom_widths: dict[str, Any] | None = None
    is_active_default: bool = False


class ColumnTemplateUpdate(BaseModel):
    name: str | None = None
    description: str | None = None
    column_order: list[str] | None = None
    visible_columns: list[str] | None = None
    custom_widths: dict[str, Any] | None = None
    is_active_default: bool | None = None


class ColumnTemplateOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: str
    name: str
    description: str
    is_system: bool
    column_order: list[str]
    visible_columns: list[str]
    custom_widths: dict[str, Any] | None = None
    is_active_default: bool
    owner_id: uuid.UUID | None = None
    created_at: datetime | None = None
    updated_at: datetime | None = None


class NdtLabRequestCreate(BaseModel):
    id: uuid.UUID | None = None
    request_number: str = Field(min_length=1, max_length=64)
    created_at: datetime | None = None
    created_date: str = Field(min_length=1, max_length=10)
    created_by: str = Field(min_length=1, max_length=255)
    object_name: str = Field(min_length=1, max_length=255)
    rd_code: str = Field(min_length=1, max_length=255)
    line_number: str = Field(default="", max_length=128)
    unique_line_id: str = Field(min_length=1, max_length=255)
    contour: str = Field(default="", max_length=255)
    control_stage: str = Field(default="Первичный ВИК и НК", max_length=128)
    requested_method: str = Field(default="РК", max_length=64)
    requested_methods: list[str] = Field(default_factory=list)
    joint_ids: list[str] = Field(default_factory=list)
    status: str = Field(default="Подана ПТО", max_length=64)
    accepted_at: datetime | None = None
    accepted_by: str | None = None
    completed_at: datetime | None = None
    notes: str | None = None
    metadata_json: dict[str, Any] = Field(default_factory=dict)


class NdtLabRequestUpdate(BaseModel):
    request_number: str | None = None
    created_date: str | None = None
    created_by: str | None = None
    object_name: str | None = None
    rd_code: str | None = None
    line_number: str | None = None
    unique_line_id: str | None = None
    contour: str | None = None
    control_stage: str | None = None
    requested_method: str | None = None
    requested_methods: list[str] | None = None
    joint_ids: list[str] | None = None
    status: str | None = None
    accepted_at: datetime | None = None
    accepted_by: str | None = None
    completed_at: datetime | None = None
    notes: str | None = None
    metadata_json: dict[str, Any] | None = None


class NdtLabRequestOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: uuid.UUID
    request_number: str
    created_at: datetime
    created_date: str
    created_by: str
    object_name: str
    rd_code: str
    line_number: str
    unique_line_id: str
    contour: str
    control_stage: str
    requested_method: str
    requested_methods: list[str] = Field(default_factory=list)
    joint_ids: list[str]
    status: str
    accepted_at: datetime | None = None
    accepted_by: str | None = None
    completed_at: datetime | None = None
    notes: str | None = None
    metadata_json: dict[str, Any] = Field(default_factory=dict)
    record_status: RecordStatusEnum = RecordStatusEnum.DRAFT
    created_by_id: uuid.UUID | None = None
    version: int
    updated_at: datetime

