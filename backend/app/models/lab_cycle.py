from __future__ import annotations

import uuid
from datetime import date, datetime
from typing import Any

from sqlalchemy import (
    Boolean,
    Date,
    DateTime,
    Float,
    ForeignKey,
    Integer,
    LargeBinary,
    String,
    Text,
    UniqueConstraint,
    func,
)
from sqlalchemy.dialects.postgresql import JSONB, UUID
from sqlalchemy.orm import Mapped, deferred, mapped_column, relationship

from app.core.database import Base
from app.models.enums import RecordStatusEnum, pg_enum


class LabProfileModel(Base):
    """NDT laboratory accreditation passport & header defaults per facility."""

    __tablename__ = "lab_profiles"
    __table_args__ = (
        UniqueConstraint("facility_id", name="uq_lab_profiles_facility_id"),
    )

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    facility_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("facilities.id", ondelete="CASCADE"), nullable=False, index=True
    )
    lab_name: Mapped[str] = mapped_column(String(512), nullable=False, default="")
    attestation_number: Mapped[str] = mapped_column(String(128), nullable=False, default="")
    attestation_valid_until: Mapped[date | None] = mapped_column(Date, nullable=True)
    lab_head: Mapped[str] = mapped_column(String(255), nullable=False, default="")
    customer_name: Mapped[str] = mapped_column(String(512), nullable=False, default="")
    contractor_name: Mapped[str] = mapped_column(String(512), nullable=False, default="")
    default_ntd: Mapped[str] = mapped_column(
        String(255), nullable=False, default="СТО Газпром 15-1.3-004-2023"
    )
    notes: Mapped[str | None] = mapped_column(Text, nullable=True)
    version: Mapped[int] = mapped_column(Integer, nullable=False, default=1)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now(), onupdate=func.now()
    )


class LabPersonnelModel(Base):
    """NDT specialist qualification & signature roles (Контроль провел / Заключение выдал)."""

    __tablename__ = "lab_personnel"

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    facility_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("facilities.id", ondelete="CASCADE"), nullable=False, index=True
    )
    full_name: Mapped[str] = mapped_column(String(255), nullable=False)
    cert_level: Mapped[str] = mapped_column(String(32), nullable=False, default="II")
    cert_number: Mapped[str] = mapped_column(String(128), nullable=False, default="")
    cert_expiry: Mapped[date | None] = mapped_column(Date, nullable=True)
    experience_years: Mapped[int] = mapped_column(Integer, nullable=False, default=3)
    allowed_methods: Mapped[list[str]] = mapped_column(JSONB, nullable=False, default=list)
    can_conduct: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    can_issue_conclusion: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    is_active: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    notes: Mapped[str | None] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now(), onupdate=func.now()
    )


class LabEquipmentItemModel(Base):
    """NDT equipment, radiation sources, probes, reference blocks (НО), and consumables."""

    __tablename__ = "lab_equipment_items"

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    facility_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("facilities.id", ondelete="CASCADE"), nullable=False, index=True
    )
    category: Mapped[str] = mapped_column(String(64), nullable=False)
    method: Mapped[str] = mapped_column(String(32), nullable=False, index=True)
    name: Mapped[str] = mapped_column(String(255), nullable=False)
    serial_or_batch: Mapped[str] = mapped_column(String(128), nullable=False, default="")
    params_json: Mapped[dict[str, Any]] = mapped_column(JSONB, nullable=False, default=dict)
    calibration_date: Mapped[date | None] = mapped_column(Date, nullable=True)
    valid_until: Mapped[date | None] = mapped_column(Date, nullable=True)
    temp_range: Mapped[str | None] = mapped_column(String(128), nullable=True)
    is_active: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    notes: Mapped[str | None] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now(), onupdate=func.now()
    )


class LabOtkCardModel(Base):
    """NDT operational technological card (ОТК НК, Приложение Б СТО Газпром 15-1.3-004-2023)."""

    __tablename__ = "lab_otk_cards"
    __table_args__ = (
        UniqueConstraint("facility_id", "otk_code", name="uq_lab_otk_cards_facility_code"),
    )

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    facility_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("facilities.id", ondelete="CASCADE"), nullable=False, index=True
    )
    otk_code: Mapped[str] = mapped_column(String(128), nullable=False)
    title: Mapped[str] = mapped_column(String(512), nullable=False, default="")
    method: Mapped[str] = mapped_column(String(32), nullable=False)
    quality_level: Mapped[str] = mapped_column(String(16), nullable=False, default="А")
    min_diameter_mm: Mapped[float | None] = mapped_column(Float, nullable=True)
    max_diameter_mm: Mapped[float | None] = mapped_column(Float, nullable=True)
    min_wall_mm: Mapped[float | None] = mapped_column(Float, nullable=True)
    max_wall_mm: Mapped[float | None] = mapped_column(Float, nullable=True)
    steel_groups: Mapped[str | None] = mapped_column(String(255), nullable=True)
    welding_type: Mapped[str | None] = mapped_column(String(64), nullable=True)
    edge_prep: Mapped[str | None] = mapped_column(String(128), nullable=True)
    sensitivity_spec: Mapped[str | None] = mapped_column(String(255), nullable=True)
    default_equipment_ids: Mapped[list[str]] = mapped_column(JSONB, nullable=False, default=list)
    notes: Mapped[str | None] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now(), onupdate=func.now()
    )


class LabConclusionModel(Base):
    """Detailed NDT conclusion (strictly 1 joint × 1 method × stage × repair_seq, Forms Г.1–Г.5)."""

    __tablename__ = "lab_conclusions"
    __table_args__ = (
        UniqueConstraint(
            "joint_id",
            "method",
            "stage",
            "repair_seq",
            name="uq_lab_conclusions_joint_method_stage_seq",
        ),
    )

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    facility_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("facilities.id", ondelete="CASCADE"), nullable=False, index=True
    )
    joint_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("weld_joints.id", ondelete="CASCADE"), nullable=False, index=True
    )
    request_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True), ForeignKey("ndt_lab_requests.id", ondelete="SET NULL"), nullable=True
    )
    method: Mapped[str] = mapped_column(String(16), nullable=False)
    stage: Mapped[str] = mapped_column(String(32), nullable=False, default="primary")
    repair_seq: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    report_number: Mapped[str] = mapped_column(String(128), nullable=False, index=True)
    report_date: Mapped[date] = mapped_column(Date, nullable=False)
    result: Mapped[str] = mapped_column(String(32), nullable=False)
    is_dno: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    quality_level: Mapped[str] = mapped_column(String(16), nullable=False, default="А")
    control_volume_pct: Mapped[int] = mapped_column(Integer, nullable=False, default=100)

    otk_card_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True), ForeignKey("lab_otk_cards.id", ondelete="SET NULL"), nullable=True
    )
    otk_code: Mapped[str | None] = mapped_column(String(128), nullable=True)
    prior_vik_number: Mapped[str | None] = mapped_column(String(128), nullable=True)
    prior_vik_date: Mapped[date | None] = mapped_column(Date, nullable=True)

    conducted_by_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True), ForeignKey("lab_personnel.id", ondelete="SET NULL"), nullable=True
    )
    conducted_by_name: Mapped[str] = mapped_column(String(255), nullable=False, default="")
    conducted_by_level: Mapped[str] = mapped_column(String(32), nullable=False, default="")
    conducted_by_cert: Mapped[str] = mapped_column(String(128), nullable=False, default="")

    issued_by_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True), ForeignKey("lab_personnel.id", ondelete="SET NULL"), nullable=True
    )
    issued_by_name: Mapped[str] = mapped_column(String(255), nullable=False, default="")
    issued_by_level: Mapped[str] = mapped_column(String(32), nullable=False, default="")
    issued_by_cert: Mapped[str] = mapped_column(String(128), nullable=False, default="")

    equipment_snapshot: Mapped[dict[str, Any]] = mapped_column(JSONB, nullable=False, default=dict)
    method_params: Mapped[dict[str, Any]] = mapped_column(JSONB, nullable=False, default=dict)
    defects: Mapped[list[dict[str, Any]]] = mapped_column(JSONB, nullable=False, default=list)
    sketch_data: Mapped[dict[str, Any]] = mapped_column(JSONB, nullable=False, default=dict)
    notes: Mapped[str | None] = mapped_column(Text, nullable=True)

    record_status: Mapped[RecordStatusEnum] = mapped_column(
        pg_enum(RecordStatusEnum, "record_status_enum"),
        nullable=False,
        default=RecordStatusEnum.DRAFT,
    )
    created_by_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True), ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )
    version: Mapped[int] = mapped_column(Integer, nullable=False, default=1)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now(), onupdate=func.now()
    )

    doc_links: Mapped[list[LabConclusionDocLinkModel]] = relationship(
        back_populates="conclusion",
        cascade="all, delete-orphan",
        order_by="LabConclusionDocLinkModel.sort_order.asc()",
    )


class LabDocumentModel(Base):
    """Shared LNK document & raw archive storage (scans Г.1–Г.5, Д.1–Д.2, raw RT/UT/VT files)."""

    __tablename__ = "lab_documents"

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    facility_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("facilities.id", ondelete="CASCADE"), nullable=False, index=True
    )
    scope: Mapped[str] = mapped_column(String(32), nullable=False, default="LIBRARY")
    doc_type: Mapped[str] = mapped_column(
        String(32), nullable=False, default="CONCLUSION_SCAN", index=True
    )
    doc_number: Mapped[str | None] = mapped_column(String(128), nullable=True, index=True)
    doc_date: Mapped[date | None] = mapped_column(Date, nullable=True)
    method: Mapped[str | None] = mapped_column(String(16), nullable=True, index=True)
    joint_marking: Mapped[str | None] = mapped_column(String(255), nullable=True)
    rd_code: Mapped[str | None] = mapped_column(String(255), nullable=True)
    issuer: Mapped[str | None] = mapped_column(String(255), nullable=True)
    title: Mapped[str | None] = mapped_column(String(512), nullable=True)
    original_filename: Mapped[str] = mapped_column(String(255), nullable=False)
    mime_type: Mapped[str] = mapped_column(String(128), nullable=False)
    file_size_bytes: Mapped[int] = mapped_column(Integer, nullable=False)
    sha256_hash: Mapped[str] = mapped_column(String(64), nullable=False)
    file_bytes: Mapped[bytes] = deferred(mapped_column(LargeBinary, nullable=False))
    notes: Mapped[str | None] = mapped_column(Text, nullable=True)
    uploaded_by_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True), ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )
    uploaded_by_name: Mapped[str | None] = mapped_column(String(255), nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )


class LabConclusionDocLinkModel(Base):
    """Link between a LabConclusion and attached scans / photos / raw NDT files."""

    __tablename__ = "lab_conclusion_doc_links"
    __table_args__ = (
        UniqueConstraint("conclusion_id", "document_id", name="uq_lab_conclusion_doc_link"),
    )

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    conclusion_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("lab_conclusions.id", ondelete="CASCADE"), nullable=False, index=True
    )
    document_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("lab_documents.id", ondelete="CASCADE"), nullable=False, index=True
    )
    role: Mapped[str] = mapped_column(String(32), nullable=False, default="SIGNED_SCAN")
    sort_order: Mapped[int] = mapped_column(Integer, nullable=False, default=0)

    conclusion: Mapped[LabConclusionModel] = relationship(back_populates="doc_links")
    document: Mapped[LabDocumentModel] = relationship()
