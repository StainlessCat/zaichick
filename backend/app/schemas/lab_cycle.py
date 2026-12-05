from __future__ import annotations

import uuid
from datetime import date, datetime
from typing import Any

from pydantic import BaseModel, ConfigDict, Field

from app.models.enums import RecordStatusEnum


class LabProfileUpsert(BaseModel):
    facility_id: uuid.UUID
    lab_name: str = Field(default="", max_length=512)
    attestation_number: str = Field(default="", max_length=128)
    attestation_valid_until: date | None = None
    lab_head: str = Field(default="", max_length=255)
    customer_name: str = Field(default="", max_length=512)
    contractor_name: str = Field(default="", max_length=512)
    default_ntd: str = Field(default="СТО Газпром 15-1.3-004-2023", max_length=255)
    notes: str | None = None
    version: int | None = None


class LabProfileOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: uuid.UUID
    facility_id: uuid.UUID
    lab_name: str
    attestation_number: str
    attestation_valid_until: date | None = None
    lab_head: str
    customer_name: str
    contractor_name: str
    default_ntd: str
    notes: str | None = None
    version: int
    created_at: datetime | None = None
    updated_at: datetime | None = None


class LabPersonnelCreate(BaseModel):
    facility_id: uuid.UUID
    full_name: str = Field(min_length=1, max_length=255)
    cert_level: str = Field(default="II", max_length=32)
    cert_number: str = Field(default="", max_length=128)
    cert_expiry: date | None = None
    experience_years: int = Field(default=3, ge=0, le=70)
    allowed_methods: list[str] = Field(default_factory=list)
    can_conduct: bool = True
    can_issue_conclusion: bool = True
    is_active: bool = True
    notes: str | None = None


class LabPersonnelUpdate(BaseModel):
    full_name: str | None = Field(default=None, min_length=1, max_length=255)
    cert_level: str | None = Field(default=None, max_length=32)
    cert_number: str | None = Field(default=None, max_length=128)
    cert_expiry: date | None = None
    experience_years: int | None = Field(default=None, ge=0, le=70)
    allowed_methods: list[str] | None = None
    can_conduct: bool | None = None
    can_issue_conclusion: bool | None = None
    is_active: bool | None = None
    notes: str | None = None


class LabPersonnelOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: uuid.UUID
    facility_id: uuid.UUID
    full_name: str
    cert_level: str
    cert_number: str
    cert_expiry: date | None = None
    experience_years: int
    allowed_methods: list[str] = Field(default_factory=list)
    can_conduct: bool
    can_issue_conclusion: bool
    is_active: bool
    notes: str | None = None
    created_at: datetime | None = None
    updated_at: datetime | None = None


class LabEquipmentCreate(BaseModel):
    facility_id: uuid.UUID
    category: str = Field(min_length=1, max_length=64)
    method: str = Field(min_length=1, max_length=32)
    name: str = Field(min_length=1, max_length=255)
    serial_or_batch: str = Field(default="", max_length=128)
    params_json: dict[str, Any] = Field(default_factory=dict)
    calibration_date: date | None = None
    valid_until: date | None = None
    temp_range: str | None = Field(default=None, max_length=128)
    is_active: bool = True
    notes: str | None = None


class LabEquipmentUpdate(BaseModel):
    category: str | None = Field(default=None, min_length=1, max_length=64)
    method: str | None = Field(default=None, min_length=1, max_length=32)
    name: str | None = Field(default=None, min_length=1, max_length=255)
    serial_or_batch: str | None = Field(default=None, max_length=128)
    params_json: dict[str, Any] | None = None
    calibration_date: date | None = None
    valid_until: date | None = None
    temp_range: str | None = Field(default=None, max_length=128)
    is_active: bool | None = None
    notes: str | None = None


class LabEquipmentOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: uuid.UUID
    facility_id: uuid.UUID
    category: str
    method: str
    name: str
    serial_or_batch: str
    params_json: dict[str, Any] = Field(default_factory=dict)
    calibration_date: date | None = None
    valid_until: date | None = None
    temp_range: str | None = None
    is_active: bool
    notes: str | None = None
    created_at: datetime | None = None
    updated_at: datetime | None = None


class LabOtkCardCreate(BaseModel):
    facility_id: uuid.UUID
    otk_code: str = Field(min_length=1, max_length=128)
    title: str = Field(default="", max_length=512)
    method: str = Field(min_length=1, max_length=32)
    quality_level: str = Field(default="А", max_length=16)
    min_diameter_mm: float | None = None
    max_diameter_mm: float | None = None
    min_wall_mm: float | None = None
    max_wall_mm: float | None = None
    steel_groups: str | None = Field(default=None, max_length=255)
    welding_type: str | None = Field(default=None, max_length=64)
    edge_prep: str | None = Field(default=None, max_length=128)
    sensitivity_spec: str | None = Field(default=None, max_length=255)
    default_equipment_ids: list[str] = Field(default_factory=list)
    notes: str | None = None


class LabOtkCardUpdate(BaseModel):
    otk_code: str | None = Field(default=None, min_length=1, max_length=128)
    title: str | None = Field(default=None, max_length=512)
    method: str | None = Field(default=None, min_length=1, max_length=32)
    quality_level: str | None = Field(default=None, max_length=16)
    min_diameter_mm: float | None = None
    max_diameter_mm: float | None = None
    min_wall_mm: float | None = None
    max_wall_mm: float | None = None
    steel_groups: str | None = Field(default=None, max_length=255)
    welding_type: str | None = Field(default=None, max_length=64)
    edge_prep: str | None = Field(default=None, max_length=128)
    sensitivity_spec: str | None = Field(default=None, max_length=255)
    default_equipment_ids: list[str] | None = None
    notes: str | None = None


class LabOtkCardOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: uuid.UUID
    facility_id: uuid.UUID
    otk_code: str
    title: str
    method: str
    quality_level: str
    min_diameter_mm: float | None = None
    max_diameter_mm: float | None = None
    min_wall_mm: float | None = None
    max_wall_mm: float | None = None
    steel_groups: str | None = None
    welding_type: str | None = None
    edge_prep: str | None = None
    sensitivity_spec: str | None = None
    default_equipment_ids: list[str] = Field(default_factory=list)
    notes: str | None = None
    created_at: datetime | None = None
    updated_at: datetime | None = None


class LabDocumentOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: uuid.UUID
    facility_id: uuid.UUID
    scope: str
    doc_type: str
    doc_number: str | None = None
    doc_date: date | None = None
    method: str | None = None
    joint_marking: str | None = None
    rd_code: str | None = None
    issuer: str | None = None
    title: str | None = None
    original_filename: str
    mime_type: str
    file_size_bytes: int
    sha256_hash: str
    notes: str | None = None
    uploaded_by_id: uuid.UUID | None = None
    uploaded_by_name: str | None = None
    linked_conclusions_count: int = 0
    created_at: datetime | None = None


class LabConclusionDocLinkOut(BaseModel):
    id: uuid.UUID
    document_id: uuid.UUID
    role: str
    sort_order: int
    document: LabDocumentOut | None = None


class LabAttachDocumentRequest(BaseModel):
    document_id: uuid.UUID
    role: str = Field(default="SIGNED_SCAN", max_length=32)


class LabConclusionUpsert(BaseModel):
    facility_id: uuid.UUID
    joint_id: uuid.UUID
    request_id: uuid.UUID | None = None
    method: str = Field(min_length=1, max_length=16)
    stage: str = Field(default="primary", max_length=32)
    repair_seq: int = Field(default=0, ge=0)
    report_number: str = Field(min_length=1, max_length=128)
    report_date: date
    result: str = Field(min_length=1, max_length=32)
    is_dno: bool = False
    quality_level: str = Field(default="А", max_length=16)
    control_volume_pct: int = Field(default=100, ge=1, le=100)
    otk_card_id: uuid.UUID | None = None
    otk_code: str | None = Field(default=None, max_length=128)
    prior_vik_number: str | None = Field(default=None, max_length=128)
    prior_vik_date: date | None = None
    conducted_by_id: uuid.UUID | None = None
    conducted_by_name: str = Field(default="", max_length=255)
    conducted_by_level: str = Field(default="", max_length=32)
    conducted_by_cert: str = Field(default="", max_length=128)
    issued_by_id: uuid.UUID | None = None
    issued_by_name: str = Field(default="", max_length=255)
    issued_by_level: str = Field(default="", max_length=32)
    issued_by_cert: str = Field(default="", max_length=128)
    equipment_snapshot: dict[str, Any] = Field(default_factory=dict)
    method_params: dict[str, Any] = Field(default_factory=dict)
    defects: list[dict[str, Any]] = Field(default_factory=list)
    sketch_data: dict[str, Any] = Field(default_factory=dict)
    notes: str | None = None
    attached_docs: list[LabAttachDocumentRequest] = Field(default_factory=list)
    version: int | None = None
    bypass_vik_check: bool = False
    bypass_cold_hold: bool = False


class LabConclusionOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: uuid.UUID
    facility_id: uuid.UUID
    joint_id: uuid.UUID
    request_id: uuid.UUID | None = None
    method: str
    stage: str
    repair_seq: int
    report_number: str
    report_date: date
    result: str
    is_dno: bool
    quality_level: str
    control_volume_pct: int
    otk_card_id: uuid.UUID | None = None
    otk_code: str | None = None
    prior_vik_number: str | None = None
    prior_vik_date: date | None = None
    conducted_by_id: uuid.UUID | None = None
    conducted_by_name: str
    conducted_by_level: str
    conducted_by_cert: str
    issued_by_id: uuid.UUID | None = None
    issued_by_name: str
    issued_by_level: str
    issued_by_cert: str
    equipment_snapshot: dict[str, Any] = Field(default_factory=dict)
    method_params: dict[str, Any] = Field(default_factory=dict)
    defects: list[dict[str, Any]] = Field(default_factory=list)
    sketch_data: dict[str, Any] = Field(default_factory=dict)
    notes: str | None = None
    record_status: RecordStatusEnum = RecordStatusEnum.DRAFT
    created_by_id: uuid.UUID | None = None
    version: int
    created_at: datetime | None = None
    updated_at: datetime | None = None
    documents: list[LabDocumentOut] = Field(default_factory=list)
    doc_links: list[LabConclusionDocLinkOut] = Field(default_factory=list)
