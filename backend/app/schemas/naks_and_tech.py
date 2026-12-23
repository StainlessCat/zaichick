from __future__ import annotations

import datetime as dt
import re
import uuid
from datetime import date, datetime
from typing import Any, Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator

from app.models.enums import (
    ElementCombinationEnum,
    JointKindEnum,
    RecordStatusEnum,
    WeldingMaterialStatusEnum,
    WeldingMaterialTypeEnum,
    WeldingTypeEnum,
)


class NaksOpoGroupScope(BaseModel):
    group: str = Field(min_length=1, max_length=32)
    points: list[str] = Field(default_factory=list)


class NaksMaterialScope(BaseModel):
    steel_group: str = Field(min_length=1, max_length=64)
    min_wall_thickness_mm: float | None = Field(default=None, ge=0.0)
    max_wall_thickness_mm: float | None = Field(default=None, ge=0.0)
    min_diameter_mm: float | None = Field(default=None, ge=0.0)
    max_diameter_mm: float | None = Field(default=None, ge=0.0)


class AdmissionSheetKssControl(BaseModel):
    kss_stamp: str = Field(min_length=1, max_length=64)
    vik_result: str | None = Field(default=None, max_length=255)
    rk_result: str | None = Field(default=None, max_length=255)
    uzk_result: str | None = Field(default=None, max_length=255)


class WelderAdmissionSheet(BaseModel):
    id: str = Field(min_length=1, max_length=128)
    number: str = Field(min_length=1, max_length=128)
    date: dt.date | None = None
    object_name: str | None = Field(default=None, max_length=512)
    naks_cert_number: str | None = Field(default=None, max_length=128)

    # Раздел 2: Данные о сварке КСС
    welding_type: WeldingTypeEnum = WeldingTypeEnum.RD
    ntd_and_tech_cards: str | None = Field(default=None, max_length=1024)
    kss_stamps: str | None = Field(default=None, max_length=255)
    kss_material_grade: str | None = Field(default=None, max_length=255)
    kss_detail_type: str | None = Field(default=None, max_length=64)
    kss_seam_type: str | None = Field(default=None, max_length=32)
    kss_weld_layers: str | None = Field(default=None, max_length=64)
    kss_diameter_mm: float | None = Field(default=None, ge=0.0)
    kss_wall_thickness_mm: float | None = Field(default=None, ge=0.0)
    kss_joint_type: str | None = Field(default=None, max_length=128)
    kss_position: str | None = Field(default=None, max_length=64)
    kss_equipment: str | None = Field(default=None, max_length=255)
    kss_electrodes: str | None = Field(default=None, max_length=255)
    kss_filler_wire: str | None = Field(default=None, max_length=255)
    kss_shielding_gas: str | None = Field(default=None, max_length=255)
    kss_notes: str | None = Field(default=None, max_length=512)

    # Раздел 3: Контроль качества КСС
    control_ntd: str | None = Field(default=None, max_length=255)
    control_results: list[AdmissionSheetKssControl] = Field(default_factory=list)

    # Раздел 4: Область распространения КСС
    scope_welding_type: WeldingTypeEnum | None = None
    scope_element_combinations: list[str] | None = None
    scope_seam_types: list[str] | None = None
    scope_weld_layers: list[str] | None = None
    scope_steel_groups: list[str] | None = None
    scope_materials_text: str | None = Field(default=None, max_length=512)
    scope_electrode_coatings: list[str] | None = None
    scope_min_wall_thickness_mm: float | None = Field(default=None, ge=0.0)
    scope_max_wall_thickness_mm: float | None = Field(default=None, ge=0.0)
    scope_min_diameter_mm: float | None = Field(default=None, ge=0.0)
    scope_max_diameter_mm: float | None = Field(default=None, ge=0.0)
    scope_positions: list[str] | None = None
    scope_joint_root_types: list[str] | None = None
    scope_equipment_text: str | None = Field(default=None, max_length=512)
    max_wall_thickness_ratio: float | None = Field(default=2.0, ge=1.0)
    require_inner_root_backweld_dn1000: bool = True

    # Подписанты и утверждение
    approver_title: str | None = Field(default=None, max_length=255)
    approver_name: str | None = Field(default=None, max_length=255)
    contractor_rep_title: str | None = Field(default=None, max_length=255)
    contractor_rep_name: str | None = Field(default=None, max_length=255)
    pil_rep_title: str | None = Field(default=None, max_length=255)
    pil_rep_name: str | None = Field(default=None, max_length=255)
    customer_sk_rep_title: str | None = Field(default=None, max_length=255)
    customer_sk_rep_name: str | None = Field(default=None, max_length=255)


class NaksAttestationScopeColumn(BaseModel):
    label: str | None = Field(default=None, max_length=64)
    welding_type: WeldingTypeEnum | None = None
    detail_types: list[str] | None = None
    seam_types: list[str] | None = None
    steel_groups: list[str] | None = None
    electrode_coating_types: list[str] | None = None
    welding_materials_text: str | None = Field(default=None, max_length=512)
    min_wall_thickness_mm: float | None = Field(default=None, ge=0.0)
    max_wall_thickness_mm: float | None = Field(default=None, ge=0.0)
    min_diameter_mm: float | None = Field(default=None, ge=0.0)
    max_diameter_mm: float | None = Field(default=None, ge=0.0)
    is_rebar_diameter: bool = False
    welding_positions: list[str] | None = None
    welding_positions_by_detail: dict[str, list[str]] | None = None
    joint_root_types: list[str] | None = None
    rod_axis_positions: list[str] | None = None
    rebar_joint_types: list[str] | None = None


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
    is_gazprom_attested: bool = False
    opo_groups: list[NaksOpoGroupScope] | None = None

    @field_validator("is_gazprom_attested", mode="before")
    @classmethod
    def _coerce_none_gazprom_attested(cls, value: Any) -> bool:
        return False if value is None else bool(value)
    material_scopes: list[NaksMaterialScope] | None = None
    scope_columns: list[NaksAttestationScopeColumn] | None = None
    last_work_confirmation_date: date | None = None
    seam_types: list[str] | None = None
    detail_types: list[str] | None = None
    joint_root_types: list[str] | None = None
    welding_positions: list[str] | None = None
    electrode_coating_types: list[str] | None = None
    welding_materials_text: str | None = Field(default=None, max_length=512)
    rod_axis_positions: list[str] | None = None
    rebar_joint_types: list[str] | None = None
    protocol_number: str | None = Field(default=None, max_length=128)
    protocol_date: date | None = None
    protocol_kind: str | None = Field(default=None, max_length=64)
    attestation_place: str | None = Field(default=None, max_length=255)
    special_prep_cert: str | None = Field(default=None, max_length=255)
    attestation_center: str | None = Field(default=None, max_length=255)
    attestation_compliance_number: str | None = Field(default=None, max_length=128)
    attestation_compliance_expiry_date: date | None = None
    naks_check_url: str | None = Field(default=None, max_length=512)

    @field_validator("naks_check_url")
    @classmethod
    def _validate_naks_check_url(cls, value: str | None) -> str | None:
        if value is None:
            return None
        cleaned = value.strip()
        if not cleaned:
            return None
        lower = cleaned.lower()
        if not (lower.startswith("https://") or lower.startswith("http://")):
            raise ValueError("Ссылка проверки НАКС должна начинаться с https:// или http://")
        return cleaned


class WelderNaksCertOut(WelderNaksCertIn):
    model_config = ConfigDict(from_attributes=True)
    id: uuid.UUID
    welder_id: uuid.UUID


WelderDocumentType = Literal["NAKS_CERT", "ADMISSION_SHEET", "OTHER"]


class WelderDocumentOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: uuid.UUID
    welder_id: uuid.UUID
    doc_type: WelderDocumentType
    document_ref: str | None = None
    title: str | None = None
    original_filename: str
    mime_type: str
    file_size_bytes: int
    sha256_hash: str
    notes: str | None = None
    uploaded_by_id: uuid.UUID | None = None
    uploaded_by_name: str | None = None
    created_at: datetime | None = None


_WELDING_EXP_NUM_RE = re.compile(r"^\d+(?:\.\d+)?$")
_WELDING_EXP_YEARS_RE = re.compile(r"^(\d+(?:\.\d+)?)\s*(?:лет|года|год|г\.?)$", re.IGNORECASE)
_WELDING_EXP_MONTHS_RE = re.compile(
    r"^(\d+(?:\.\d+)?)\s*(?:месяцев|месяца|месяц|мес\.?)$", re.IGNORECASE
)


def _validate_welding_experience_value(value: str | None) -> str | None:
    if value is None:
        return None
    raw = value.strip()
    if not raw:
        return None
    normalized = raw.replace(",", ".")
    if _WELDING_EXP_NUM_RE.match(normalized):
        num = float(normalized)
        if 0.0 <= num <= 70.0:
            return normalized
        raise ValueError("Стаж работы по сварке должен находиться в диапазоне от 0 до 70 лет.")
    m_years = _WELDING_EXP_YEARS_RE.match(normalized)
    if m_years:
        num = float(m_years.group(1))
        if 0.0 <= num <= 70.0:
            return raw
        raise ValueError("Стаж работы по сварке должен находиться в диапазоне от 0 до 70 лет.")
    m_months = _WELDING_EXP_MONTHS_RE.match(normalized)
    if m_months:
        num = float(m_months.group(1))
        if 0.0 <= num <= 840.0:
            return raw
        raise ValueError("Стаж работы по сварке не может превышать 70 лет.")
    raise ValueError("Стаж работы по сварке должен указываться числом лет (от 0 до 70).")


class WelderCreate(BaseModel):
    legacy_id: str | None = None
    stamp: str = Field(min_length=1, max_length=64)
    is_brigade: bool = False
    brigade_members: list[str] | None = None
    full_name: str = Field(min_length=1, max_length=255)
    birth_date: date | None = None
    qualification_grade: str | None = Field(default=None, max_length=64)
    welding_experience: str | None = Field(default=None, max_length=128)
    cert_number: str = ""
    cert_issue_date: date | None = None
    cert_expiry_date: date | None = None
    last_work_confirmation_date: date | None = None
    attestation_area: str | None = None
    admission_sheet_number: str | None = None
    admission_sheet_date: date | None = None
    admission_sheets: list[WelderAdmissionSheet] | None = None
    allowed_methods: list[str] = Field(default_factory=list)
    crew_foreman: str | None = ""
    steel_groups: list[str] | None = None
    min_diameter_mm: float | None = None
    max_diameter_mm: float | None = None
    min_wall_thickness_mm: float | None = None
    max_wall_thickness_mm: float | None = None
    sort_order: int = 0
    naks_certs: list[WelderNaksCertIn] = Field(default_factory=list)

    @field_validator("welding_experience")
    @classmethod
    def _validate_welding_experience(cls, value: str | None) -> str | None:
        return _validate_welding_experience_value(value)


class WelderUpdate(BaseModel):
    version: int = Field(ge=1)
    stamp: str | None = None
    is_brigade: bool | None = None
    brigade_members: list[str] | None = None
    full_name: str | None = None
    birth_date: date | None = None
    qualification_grade: str | None = Field(default=None, max_length=64)
    welding_experience: str | None = Field(default=None, max_length=128)
    cert_number: str | None = None
    cert_issue_date: date | None = None
    cert_expiry_date: date | None = None
    last_work_confirmation_date: date | None = None
    attestation_area: str | None = None
    admission_sheet_number: str | None = None
    admission_sheet_date: date | None = None
    admission_sheets: list[WelderAdmissionSheet] | None = None
    allowed_methods: list[str] | None = None
    crew_foreman: str | None = None
    steel_groups: list[str] | None = None
    min_diameter_mm: float | None = None
    max_diameter_mm: float | None = None
    min_wall_thickness_mm: float | None = None
    max_wall_thickness_mm: float | None = None
    sort_order: int | None = None
    naks_certs: list[WelderNaksCertIn] | None = None

    @field_validator("welding_experience")
    @classmethod
    def _validate_welding_experience(cls, value: str | None) -> str | None:
        return _validate_welding_experience_value(value)


class WelderOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: uuid.UUID
    legacy_id: str | None = None
    stamp: str
    is_brigade: bool
    brigade_members: list[str] | None = None
    full_name: str
    birth_date: date | None = None
    qualification_grade: str | None = None
    welding_experience: str | None = None
    cert_number: str
    cert_issue_date: date | None = None
    cert_expiry_date: date | None = None
    last_work_confirmation_date: date | None = None
    attestation_area: str | None = None
    admission_sheet_number: str | None = None
    admission_sheet_date: date | None = None
    admission_sheets: list[WelderAdmissionSheet] | None = None
    allowed_methods: list[str] = Field(default_factory=list)
    crew_foreman: str = ""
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
    documents: list[WelderDocumentOut] = Field(default_factory=list)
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
    ambient_min_c: float | None = None
    ambient_max_c: float
    min_preheat_temp_c: float = Field(ge=0.0, le=800.0)
    max_preheat_temp_c: float | None = Field(default=None, ge=0.0, le=800.0)
    condition_label: str = Field(min_length=1, max_length=255)


class PreheatRuleOut(PreheatRuleIn):
    model_config = ConfigDict(from_attributes=True)
    id: uuid.UUID
    tech_card_id: uuid.UUID


TechCardApprovalStatus = Literal["Черновик", "На согласовании", "Утверждена", "Архив"]
TechCardDocumentType = Literal["TECH_CARD_SCAN", "APPROVAL_SHEET", "APPENDIX", "OTHER"]


class TechCardThermalWeatherRegime(BaseModel):
    interpass_min_temp_c: float | None = Field(default=None, ge=0.0, le=800.0)
    interpass_max_temp_c: float | None = Field(default=None, ge=0.0, le=800.0)
    wind_shelter_threshold_ms: float | None = Field(default=None, ge=0.0, le=60.0)
    shelter_on_precipitation: bool = True
    extreme_cold_threshold_c: float | None = Field(default=None, ge=-70.0, le=20.0)
    extreme_cold_notes: str | None = Field(default=None, max_length=1000)
    insulation_belt_required: bool = False
    insulation_cool_to_ambient_delta_c: float | None = Field(default=None, ge=0.0, le=200.0)


class TechCardInterruptionPolicy(BaseModel):
    mode: Literal["continuous_only", "allowed_with_conditions"] = "allowed_with_conditions"
    min_fill_fraction: str | None = Field(default=None, max_length=64)
    max_pause_hours: float | None = Field(default=None, ge=0.0, le=720.0)
    require_reheat_before_resume: bool = True
    require_insulation_during_pause: bool = True
    notes: str | None = Field(default=None, max_length=1000)


class TechCardApprovalSignatory(BaseModel):
    role: str = Field(min_length=1, max_length=128)
    organization: str = Field(default="", max_length=255)
    position: str | None = Field(default=None, max_length=255)
    full_name: str = Field(default="", max_length=255)
    signed_date: str | None = Field(default=None, max_length=32)


class TechCardDocumentOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: uuid.UUID
    tech_card_id: uuid.UUID
    doc_type: TechCardDocumentType
    title: str | None = None
    original_filename: str
    mime_type: str
    file_size_bytes: int
    sha256_hash: str
    notes: str | None = None
    uploaded_by_id: uuid.UUID | None = None
    uploaded_by_name: str | None = None
    created_at: datetime | None = None


class TechCardCreate(BaseModel):
    legacy_id: str | None = None
    facility_id: uuid.UUID | None = None
    object_name: str | None = Field(default=None, max_length=255)
    number: str = Field(min_length=1, max_length=128)
    title: str = Field(min_length=1, max_length=512)
    welding_type: WeldingTypeEnum
    joint_kind: JointKindEnum
    element_combination: ElementCombinationEnum
    element_combinations: list[ElementCombinationEnum] | None = None
    ntd: str = Field(min_length=1, max_length=255)
    steel_group: str = ""
    steel_strength_class: str | None = Field(default=None, max_length=64)
    max_carbon_equivalent: float | None = Field(default=None, ge=0.05, le=1.5)
    min_diameter_mm: float = Field(default=0.0, ge=0.0)
    max_diameter_mm: float = Field(default=9999.0, ge=0.0)
    min_wall_thickness_mm: float = Field(default=0.0, ge=0.0)
    max_wall_thickness_mm: float = Field(default=999.0, ge=0.0)
    max_joined_wall_thickness_mm: float | None = Field(default=None, ge=0.0, le=200.0)
    elem1_min_diameter_mm: float | None = Field(default=None, ge=0.0)
    elem1_max_diameter_mm: float | None = Field(default=None, ge=0.0)
    elem1_min_wall_thickness_mm: float | None = Field(default=None, ge=0.0)
    elem1_max_wall_thickness_mm: float | None = Field(default=None, ge=0.0)
    elem2_min_diameter_mm: float | None = Field(default=None, ge=0.0)
    elem2_max_diameter_mm: float | None = Field(default=None, ge=0.0)
    elem2_min_wall_thickness_mm: float | None = Field(default=None, ge=0.0)
    elem2_max_wall_thickness_mm: float | None = Field(default=None, ge=0.0)
    recommended_materials: str = ""
    root_pass_materials: str | None = Field(default=None, max_length=1000)
    root_pass_electrode_diameter_mm: float | None = Field(default=None, gt=0.0, le=50.0)
    fill_pass_materials: str | None = Field(default=None, max_length=1000)
    fill_pass_electrode_diameter_mm: float | None = Field(default=None, gt=0.0, le=50.0)
    cap_pass_materials: str | None = Field(default=None, max_length=1000)
    cap_pass_electrode_diameter_mm: float | None = Field(default=None, gt=0.0, le=50.0)
    min_electrode_diameter_mm: float | None = Field(default=None, gt=0.0, le=50.0)
    max_electrode_diameter_mm: float | None = Field(default=None, gt=0.0, le=50.0)
    min_welders_count: int | None = Field(default=None, ge=1, le=20)
    required_opo_groups: list[NaksOpoGroupScope] | None = None
    required_supervisor_level: str | None = Field(default=None, max_length=64)
    thermal_weather_regime: TechCardThermalWeatherRegime | None = None
    interruption_policy: TechCardInterruptionPolicy | None = None
    document_code: str | None = Field(default=None, max_length=128)
    revision: str | None = Field(default=None, max_length=64)
    is_special_process: bool = False
    approval_status: TechCardApprovalStatus = "Утверждена"
    approved_date: date | None = None
    approval_signatories: list[TechCardApprovalSignatory] | None = None
    sort_order: int = 0
    preheat_rules: list[PreheatRuleIn] = Field(default_factory=list)


class TechCardUpdate(BaseModel):
    version: int = Field(ge=1)
    facility_id: uuid.UUID | None = None
    object_name: str | None = Field(default=None, max_length=255)
    number: str | None = None
    title: str | None = None
    welding_type: WeldingTypeEnum | None = None
    joint_kind: JointKindEnum | None = None
    element_combination: ElementCombinationEnum | None = None
    element_combinations: list[ElementCombinationEnum] | None = None
    ntd: str | None = None
    steel_group: str | None = None
    steel_strength_class: str | None = Field(default=None, max_length=64)
    max_carbon_equivalent: float | None = Field(default=None, ge=0.05, le=1.5)
    min_diameter_mm: float | None = Field(default=None, ge=0.0)
    max_diameter_mm: float | None = Field(default=None, ge=0.0)
    min_wall_thickness_mm: float | None = Field(default=None, ge=0.0)
    max_wall_thickness_mm: float | None = Field(default=None, ge=0.0)
    max_joined_wall_thickness_mm: float | None = Field(default=None, ge=0.0, le=200.0)
    elem1_min_diameter_mm: float | None = Field(default=None, ge=0.0)
    elem1_max_diameter_mm: float | None = Field(default=None, ge=0.0)
    elem1_min_wall_thickness_mm: float | None = Field(default=None, ge=0.0)
    elem1_max_wall_thickness_mm: float | None = Field(default=None, ge=0.0)
    elem2_min_diameter_mm: float | None = Field(default=None, ge=0.0)
    elem2_max_diameter_mm: float | None = Field(default=None, ge=0.0)
    elem2_min_wall_thickness_mm: float | None = Field(default=None, ge=0.0)
    elem2_max_wall_thickness_mm: float | None = Field(default=None, ge=0.0)
    recommended_materials: str | None = None
    root_pass_materials: str | None = Field(default=None, max_length=1000)
    root_pass_electrode_diameter_mm: float | None = Field(default=None, gt=0.0, le=50.0)
    fill_pass_materials: str | None = Field(default=None, max_length=1000)
    fill_pass_electrode_diameter_mm: float | None = Field(default=None, gt=0.0, le=50.0)
    cap_pass_materials: str | None = Field(default=None, max_length=1000)
    cap_pass_electrode_diameter_mm: float | None = Field(default=None, gt=0.0, le=50.0)
    min_electrode_diameter_mm: float | None = Field(default=None, gt=0.0, le=50.0)
    max_electrode_diameter_mm: float | None = Field(default=None, gt=0.0, le=50.0)
    min_welders_count: int | None = Field(default=None, ge=1, le=20)
    required_opo_groups: list[NaksOpoGroupScope] | None = None
    required_supervisor_level: str | None = Field(default=None, max_length=64)
    thermal_weather_regime: TechCardThermalWeatherRegime | None = None
    interruption_policy: TechCardInterruptionPolicy | None = None
    document_code: str | None = Field(default=None, max_length=128)
    revision: str | None = Field(default=None, max_length=64)
    is_special_process: bool | None = None
    approval_status: TechCardApprovalStatus | None = None
    approved_date: date | None = None
    approval_signatories: list[TechCardApprovalSignatory] | None = None
    sort_order: int | None = None
    preheat_rules: list[PreheatRuleIn] | None = None


class TechCardOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: uuid.UUID
    legacy_id: str | None = None
    facility_id: uuid.UUID | None = None
    object_name: str | None = None
    number: str
    title: str
    welding_type: WeldingTypeEnum
    joint_kind: JointKindEnum
    element_combination: ElementCombinationEnum
    element_combinations: list[str] | None = None
    ntd: str
    steel_group: str
    steel_strength_class: str | None = None
    max_carbon_equivalent: float | None = None
    min_diameter_mm: float
    max_diameter_mm: float
    min_wall_thickness_mm: float
    max_wall_thickness_mm: float
    max_joined_wall_thickness_mm: float | None = None
    elem1_min_diameter_mm: float | None = None
    elem1_max_diameter_mm: float | None = None
    elem1_min_wall_thickness_mm: float | None = None
    elem1_max_wall_thickness_mm: float | None = None
    elem2_min_diameter_mm: float | None = None
    elem2_max_diameter_mm: float | None = None
    elem2_min_wall_thickness_mm: float | None = None
    elem2_max_wall_thickness_mm: float | None = None
    recommended_materials: str
    root_pass_materials: str | None = None
    root_pass_electrode_diameter_mm: float | None = None
    fill_pass_materials: str | None = None
    fill_pass_electrode_diameter_mm: float | None = None
    cap_pass_materials: str | None = None
    cap_pass_electrode_diameter_mm: float | None = None
    min_electrode_diameter_mm: float | None = None
    max_electrode_diameter_mm: float | None = None
    min_welders_count: int | None = None
    required_opo_groups: list[NaksOpoGroupScope] | None = None
    required_supervisor_level: str | None = None
    thermal_weather_regime: TechCardThermalWeatherRegime | None = None
    interruption_policy: TechCardInterruptionPolicy | None = None
    document_code: str | None = None
    revision: str | None = None
    is_special_process: bool = False
    approval_status: str = "Утверждена"
    approved_date: date | None = None
    approval_signatories: list[TechCardApprovalSignatory] | None = None
    sort_order: int
    record_status: RecordStatusEnum = RecordStatusEnum.DRAFT
    created_by_id: uuid.UUID | None = None
    version: int
    preheat_rules: list[PreheatRuleOut] = Field(default_factory=list)
    documents: list[TechCardDocumentOut] = Field(default_factory=list)
    created_at: datetime | None = None
    updated_at: datetime | None = None

    @field_validator("is_special_process", mode="before")
    @classmethod
    def _coerce_none_special_process(cls, value: Any) -> bool:
        return False if value is None else bool(value)

    @field_validator("approval_status", mode="before")
    @classmethod
    def _coerce_none_approval_status(cls, value: Any) -> str:
        return "Утверждена" if value is None else str(value)


class WeldingMaterialCreate(BaseModel):
    legacy_id: str | None = None
    facility_id: uuid.UUID | None = None
    object_name: str | None = Field(default=None, max_length=255)
    brand_and_diameter: str = Field(min_length=1, max_length=255)
    diameter_mm: float | None = Field(default=None, gt=0.0, le=50.0)
    electrode_length_mm: float | None = Field(default=None, gt=0.0, le=2000.0)
    material_type: WeldingMaterialTypeEnum
    welding_method: WeldingTypeEnum
    batch_number: str = ""
    certificate_number: str = ""
    incoming_control_act: str = ""
    incoming_control_date: date | None = None
    lrv_code: str | None = Field(default=None, max_length=128)
    incoming_control_act_id: uuid.UUID | None = None
    electrode_coating_type: str | None = Field(default=None, max_length=16)
    is_gazprom_approved: bool = False
    gazprom_registry_number: str | None = Field(default=None, max_length=128)
    status: WeldingMaterialStatusEnum = WeldingMaterialStatusEnum.ADMITTED
    sort_order: int = 0


class WeldingMaterialUpdate(BaseModel):
    version: int = Field(ge=1)
    facility_id: uuid.UUID | None = None
    object_name: str | None = Field(default=None, max_length=255)
    brand_and_diameter: str | None = None
    diameter_mm: float | None = Field(default=None, gt=0.0, le=50.0)
    electrode_length_mm: float | None = Field(default=None, gt=0.0, le=2000.0)
    material_type: WeldingMaterialTypeEnum | None = None
    welding_method: WeldingTypeEnum | None = None
    batch_number: str | None = None
    certificate_number: str | None = None
    incoming_control_act: str | None = None
    incoming_control_date: date | None = None
    lrv_code: str | None = Field(default=None, max_length=128)
    incoming_control_act_id: uuid.UUID | None = None
    electrode_coating_type: str | None = Field(default=None, max_length=16)
    is_gazprom_approved: bool | None = None
    gazprom_registry_number: str | None = Field(default=None, max_length=128)
    status: WeldingMaterialStatusEnum | None = None
    sort_order: int | None = None


class WeldingMaterialOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: uuid.UUID
    legacy_id: str | None = None
    facility_id: uuid.UUID | None = None
    object_name: str | None = None
    brand_and_diameter: str
    diameter_mm: float | None = None
    electrode_length_mm: float | None = None
    material_type: WeldingMaterialTypeEnum
    welding_method: WeldingTypeEnum
    batch_number: str
    certificate_number: str
    incoming_control_act: str
    incoming_control_date: date | None = None
    lrv_code: str | None = None
    incoming_control_act_id: uuid.UUID | None = None
    electrode_coating_type: str | None = None
    is_gazprom_approved: bool = False
    gazprom_registry_number: str | None = None
    status: WeldingMaterialStatusEnum
    sort_order: int
    record_status: RecordStatusEnum = RecordStatusEnum.DRAFT
    created_by_id: uuid.UUID | None = None
    version: int
    created_at: datetime | None = None
    updated_at: datetime | None = None

    @field_validator("is_gazprom_approved", mode="before")
    @classmethod
    def _coerce_none_gazprom_approved(cls, value: Any) -> bool:
        return False if value is None else bool(value)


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


class ResponsibleForemanCreate(BaseModel):
    full_name: str = Field(min_length=1, max_length=255)
    position: str = Field(default="", max_length=255)
    naks_level: str = Field(default="", max_length=64)
    cert_number: str = Field(default="", max_length=128)
    cert_date: date | None = None
    naks_expiry_date: date | None = None
    opo_groups: list[NaksOpoGroupScope] | None = None


class ResponsibleForemanUpdate(BaseModel):
    version: int = Field(ge=1)
    full_name: str | None = Field(default=None, min_length=1, max_length=255)
    position: str | None = Field(default=None, max_length=255)
    naks_level: str | None = Field(default=None, max_length=64)
    cert_number: str | None = Field(default=None, max_length=128)
    cert_date: date | None = None
    naks_expiry_date: date | None = None
    opo_groups: list[NaksOpoGroupScope] | None = None


class ResponsibleForemanOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: uuid.UUID
    full_name: str
    position: str = ""
    naks_level: str
    cert_number: str
    cert_date: date | None = None
    naks_expiry_date: date | None = None
    opo_groups: list[NaksOpoGroupScope] | None = None
    record_status: RecordStatusEnum = RecordStatusEnum.DRAFT
    created_by_id: uuid.UUID | None = None
    version: int
    created_at: datetime | None = None
    updated_at: datetime | None = None


# ---------------------------------------------------------------------------
# Weld Joints (Normalized, Row-Level OCC + Domain Validation + Field RBAC)
# ---------------------------------------------------------------------------
