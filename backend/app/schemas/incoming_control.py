from __future__ import annotations

import uuid
from datetime import date, datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field

from app.models.enums import RecordStatusEnum

IncomingControlFormType = Literal["FORM_2_1", "FORM_3_3"]
IncomingControlDocScope = Literal["LIBRARY", "ACT_LOCAL"]
IncomingControlDocType = Literal[
    "SIGNED_ACT",
    "FACTORY_CERT",
    "NAKS_CERT",
    "STS_ACT",
    "LETTER",
    "SPEC_EXCERPT",
    "OTHER",
]
IncomingControlUnit = Literal["шт", "м", "кг", "т", "м³", "м²", "л", "упак", "компл"]
IncomingControlItemVerdict = Literal["accepted", "rejected"]


class SupportingDocSchema(BaseModel):
    model_config = ConfigDict(extra="ignore")
    id: str = Field(default="", max_length=64)
    title: str = Field(default="", max_length=512)
    number: str = Field(default="", max_length=128)
    date: str | None = Field(default=None, max_length=32)


class CommissionMemberSchema(BaseModel):
    model_config = ConfigDict(extra="ignore")
    roleLabel: str = Field(default="", max_length=128)
    organization: str = Field(default="", max_length=255)
    position: str = Field(default="", max_length=255)
    fullName: str = Field(default="", max_length=255)


class IncomingControlDocumentOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: uuid.UUID
    facility_id: uuid.UUID
    scope: str
    doc_type: str
    doc_number: str | None = None
    doc_date: date | None = None
    issuer: str | None = None
    title: str | None = None
    original_filename: str
    mime_type: str
    file_size_bytes: int
    sha256_hash: str
    notes: str | None = None
    uploaded_by_id: uuid.UUID | None = None
    uploaded_by_name: str | None = None
    linked_acts_count: int = 0
    created_at: datetime | None = None


class IncomingControlActItemIn(BaseModel):
    lrv_item_id: uuid.UUID | None = None
    lrv_code: str = Field(min_length=1, max_length=128)
    rd_code: str = Field(default="", max_length=255)
    product_name: str = Field(min_length=1, max_length=512)
    geometry: str | None = Field(default=None, max_length=255)
    quantity: float = Field(gt=0.0)
    unit: IncomingControlUnit = "шт"
    secondary_qty_note: str | None = Field(default=None, max_length=128)
    certificate_title: str | None = Field(default=None, max_length=255)
    certificate_number: str = Field(default="", max_length=255)
    certificate_date: date | None = None
    manufacturing_ntd: str = Field(default="", max_length=255)
    manufacturing_ntd_2: str | None = Field(default=None, max_length=255)
    manufacturer: str | None = Field(default=None, max_length=255)
    heat_number: str | None = Field(default=None, max_length=255)
    batch_number: str | None = Field(default=None, max_length=255)
    bundle_number: str | None = Field(default=None, max_length=255)
    serial_numbers: list[str] = Field(default_factory=list)
    verdict: IncomingControlItemVerdict = "accepted"
    rejection_reason: str | None = Field(default=None, max_length=1024)
    notes: str | None = Field(default=None, max_length=1024)
    sort_order: int = 0


class IncomingControlActItemOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: uuid.UUID
    act_id: uuid.UUID
    lrv_item_id: uuid.UUID | None = None
    lrv_code: str
    rd_code: str
    product_name: str
    geometry: str | None = None
    quantity: float
    unit: str
    secondary_qty_note: str | None = None
    certificate_title: str | None = None
    certificate_number: str
    certificate_date: date | None = None
    manufacturing_ntd: str
    manufacturing_ntd_2: str | None = None
    manufacturer: str | None = None
    heat_number: str | None = None
    batch_number: str | None = None
    bundle_number: str | None = None
    serial_numbers: list[str] = Field(default_factory=list)
    verdict: str
    rejection_reason: str | None = None
    notes: str | None = None
    sort_order: int


class IncomingControlActCreate(BaseModel):
    facility_id: uuid.UUID
    object_name: str = Field(min_length=1, max_length=255)
    act_number: str = Field(min_length=1, max_length=128)
    act_date: date
    form_type: IncomingControlFormType = "FORM_2_1"
    inspection_type: str = Field(default="Сплошной", max_length=64)
    rd_code: str | None = Field(default=None, max_length=255)
    org_ministry: str | None = Field(default=None, max_length=512)
    org_trust: str | None = Field(default=None, max_length=512)
    org_smu: str | None = Field(default=None, max_length=512)
    org_site: str | None = Field(default=None, max_length=512)
    construction_project: str | None = Field(default=None, max_length=512)
    construction_object: str | None = Field(default=None, max_length=512)
    pipeline_binding: str | None = Field(default=None, max_length=255)
    supporting_docs: list[SupportingDocSchema] = Field(default_factory=list)
    supplier_name: str | None = Field(default=None, max_length=255)
    contract_or_waybill: str | None = Field(default=None, max_length=255)
    otk_codes: str | None = Field(default=None, max_length=512)
    rd_spec_ref: str | None = Field(default=None, max_length=512)
    commission_members: list[CommissionMemberSchema] = Field(default_factory=list)
    conclusion_text: str | None = Field(default=None, max_length=2000)
    notes: str | None = Field(default=None, max_length=2000)
    items: list[IncomingControlActItemIn] = Field(min_length=1, max_length=200)
    document_ids: list[uuid.UUID] = Field(default_factory=list)
    conduct_immediately: bool = False


class IncomingControlActUpdate(BaseModel):
    version: int = Field(ge=1)
    facility_id: uuid.UUID | None = None
    object_name: str | None = Field(default=None, min_length=1, max_length=255)
    act_number: str | None = Field(default=None, min_length=1, max_length=128)
    act_date: date | None = None
    form_type: IncomingControlFormType | None = None
    inspection_type: str | None = Field(default=None, max_length=64)
    rd_code: str | None = Field(default=None, max_length=255)
    org_ministry: str | None = Field(default=None, max_length=512)
    org_trust: str | None = Field(default=None, max_length=512)
    org_smu: str | None = Field(default=None, max_length=512)
    org_site: str | None = Field(default=None, max_length=512)
    construction_project: str | None = Field(default=None, max_length=512)
    construction_object: str | None = Field(default=None, max_length=512)
    pipeline_binding: str | None = Field(default=None, max_length=255)
    supporting_docs: list[SupportingDocSchema] | None = None
    supplier_name: str | None = Field(default=None, max_length=255)
    contract_or_waybill: str | None = Field(default=None, max_length=255)
    otk_codes: str | None = Field(default=None, max_length=512)
    rd_spec_ref: str | None = Field(default=None, max_length=512)
    commission_members: list[CommissionMemberSchema] | None = None
    conclusion_text: str | None = Field(default=None, max_length=2000)
    notes: str | None = Field(default=None, max_length=2000)
    items: list[IncomingControlActItemIn] | None = Field(default=None, min_length=1, max_length=200)
    document_ids: list[uuid.UUID] | None = None


class IncomingControlActOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: uuid.UUID
    facility_id: uuid.UUID
    object_name: str
    act_number: str
    act_date: date
    form_type: str
    inspection_type: str
    rd_code: str | None = None
    org_ministry: str | None = None
    org_trust: str | None = None
    org_smu: str | None = None
    org_site: str | None = None
    construction_project: str | None = None
    construction_object: str | None = None
    pipeline_binding: str | None = None
    supporting_docs: list[dict] = Field(default_factory=list)
    supplier_name: str | None = None
    contract_or_waybill: str | None = None
    otk_codes: str | None = None
    rd_spec_ref: str | None = None
    commission_members: list[dict] = Field(default_factory=list)
    conclusion_text: str | None = None
    notes: str | None = None
    record_status: RecordStatusEnum = RecordStatusEnum.DRAFT
    created_by_id: uuid.UUID | None = None
    created_by_name: str | None = None
    version: int
    items: list[IncomingControlActItemOut] = Field(default_factory=list)
    documents: list[IncomingControlDocumentOut] = Field(default_factory=list)
    created_at: datetime | None = None
    updated_at: datetime | None = None


class NextActNumberOut(BaseModel):
    facility_id: uuid.UUID
    suggested_number: str
    last_number: str | None = None


class LrvLinkedIncomingControlOut(BaseModel):
    act_id: uuid.UUID
    act_number: str
    act_date: date
    form_type: str
    record_status: RecordStatusEnum
    object_name: str
    documents: list[IncomingControlDocumentOut] = Field(default_factory=list)


class AttachDocumentRequest(BaseModel):
    document_id: uuid.UUID


class CommissionTemplateCreate(BaseModel):
    facility_id: uuid.UUID
    name: str = Field(min_length=1, max_length=255)
    is_default: bool = False
    members: list[CommissionMemberSchema] = Field(default_factory=list)


class CommissionTemplateUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=255)
    is_default: bool | None = None
    members: list[CommissionMemberSchema] | None = None


class CommissionTemplateOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: uuid.UUID
    facility_id: uuid.UUID
    name: str
    is_default: bool
    members: list[dict] = Field(default_factory=list)
    created_by_id: uuid.UUID | None = None
    created_at: datetime | None = None
    updated_at: datetime | None = None


class ResponsiblePersonCreate(BaseModel):
    facility_id: uuid.UUID
    organization: str = Field(min_length=1, max_length=255)
    position: str = Field(min_length=1, max_length=255)
    full_name: str = Field(min_length=1, max_length=255)
    role_label: str = Field(default="", max_length=128)


class ResponsiblePersonUpdate(BaseModel):
    organization: str | None = Field(default=None, min_length=1, max_length=255)
    position: str | None = Field(default=None, min_length=1, max_length=255)
    full_name: str | None = Field(default=None, min_length=1, max_length=255)
    role_label: str | None = Field(default=None, max_length=128)


class ResponsiblePersonOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: uuid.UUID
    facility_id: uuid.UUID
    organization: str
    position: str
    full_name: str
    role_label: str = ""
    created_by_id: uuid.UUID | None = None
    created_at: datetime | None = None
    updated_at: datetime | None = None


class IncomingControlHeaderDefaults(BaseModel):
    model_config = ConfigDict(extra="ignore")
    org_ministry: str = Field(default="", max_length=512)
    org_trust: str = Field(default="", max_length=512)
    org_smu: str = Field(default="", max_length=512)
    org_site: str = Field(default="", max_length=512)
    construction_project: str = Field(default="", max_length=512)
    construction_object: str = Field(default="", max_length=512)
    pipeline_binding: str = Field(default="", max_length=255)
