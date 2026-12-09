from __future__ import annotations

import uuid
from datetime import date, datetime
from typing import Any

from sqlalchemy import (
    Boolean,
    CheckConstraint,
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
    text,
)
from sqlalchemy.dialects.postgresql import JSONB, UUID
from sqlalchemy.orm import Mapped, deferred, mapped_column, relationship

from app.core.database import Base
from app.models.enums import (
    RecordStatusEnum,
    pg_enum,
)


class IncomingControlAct(Base):
    """Incoming quality control act (Form 2.1 SP 392 / Form 3.3 VSN 012-88)."""

    __tablename__ = "incoming_control_acts"
    __table_args__ = (
        UniqueConstraint("facility_id", "act_number", name="uq_ic_act_facility_number"),
    )

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), primary_key=True, default=uuid.uuid4
    )
    facility_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("facilities.id", ondelete="RESTRICT"),
        nullable=False,
        index=True,
    )
    object_name: Mapped[str] = mapped_column(String(255), nullable=False)
    act_number: Mapped[str] = mapped_column(String(128), nullable=False, index=True)
    act_date: Mapped[date] = mapped_column(Date, nullable=False, index=True)
    form_type: Mapped[str] = mapped_column(
        String(32), nullable=False, default="FORM_2_1", index=True
    )
    inspection_type: Mapped[str] = mapped_column(
        String(64),
        nullable=False,
        default="Сплошной",
        server_default="Сплошной",
    )
    rd_code: Mapped[str | None] = mapped_column(String(255), nullable=True, index=True)
    org_ministry: Mapped[str | None] = mapped_column(String(512), nullable=True)
    org_trust: Mapped[str | None] = mapped_column(String(512), nullable=True)
    org_smu: Mapped[str | None] = mapped_column(String(512), nullable=True)
    org_site: Mapped[str | None] = mapped_column(String(512), nullable=True)
    construction_project: Mapped[str | None] = mapped_column(String(512), nullable=True)
    construction_object: Mapped[str | None] = mapped_column(String(512), nullable=True)
    pipeline_binding: Mapped[str | None] = mapped_column(String(255), nullable=True)
    supporting_docs: Mapped[list[dict[str, Any]]] = mapped_column(
        JSONB, nullable=False, default=list, server_default=text("'[]'::jsonb")
    )
    supplier_name: Mapped[str | None] = mapped_column(String(255), nullable=True)
    contract_or_waybill: Mapped[str | None] = mapped_column(String(255), nullable=True)
    otk_codes: Mapped[str | None] = mapped_column(String(512), nullable=True)
    rd_spec_ref: Mapped[str | None] = mapped_column(String(512), nullable=True)
    commission_members: Mapped[list[dict[str, Any]]] = mapped_column(
        JSONB, nullable=False, default=list, server_default=text("'[]'::jsonb")
    )
    conclusion_text: Mapped[str | None] = mapped_column(Text, nullable=True)
    notes: Mapped[str | None] = mapped_column(Text, nullable=True)

    record_status: Mapped[RecordStatusEnum] = mapped_column(
        pg_enum(RecordStatusEnum, "record_status_enum"),
        nullable=False,
        default=RecordStatusEnum.DRAFT,
        index=True,
    )
    created_by_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("users.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )
    created_by_name: Mapped[str | None] = mapped_column(String(255), nullable=True)
    version: Mapped[int] = mapped_column(Integer, nullable=False, default=1)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        server_default=func.now(),
        onupdate=func.now(),
    )

    items: Mapped[list[IncomingControlActItem]] = relationship(
        back_populates="act",
        cascade="all, delete-orphan",
        order_by="IncomingControlActItem.sort_order.asc()",
    )
    doc_links: Mapped[list[IncomingControlActDocLink]] = relationship(
        back_populates="act",
        cascade="all, delete-orphan",
        order_by="IncomingControlActDocLink.sort_order.asc()",
    )


class IncomingControlActItem(Base):
    """Minimal line item inside an incoming control act, bound strictly to an LRV code."""

    __tablename__ = "incoming_control_act_items"
    __table_args__ = (
        CheckConstraint("quantity > 0", name="ck_ic_act_item_qty_positive"),
    )

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), primary_key=True, default=uuid.uuid4
    )
    act_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("incoming_control_acts.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    lrv_item_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("lrv_items.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )
    lrv_code: Mapped[str] = mapped_column(String(128), nullable=False, index=True)
    rd_code: Mapped[str] = mapped_column(String(255), nullable=False, default="", index=True)
    product_name: Mapped[str] = mapped_column(String(512), nullable=False)
    geometry: Mapped[str | None] = mapped_column(String(255), nullable=True)
    quantity: Mapped[float] = mapped_column(Float, nullable=False)
    unit: Mapped[str] = mapped_column(String(32), nullable=False, default="шт")
    secondary_qty_note: Mapped[str | None] = mapped_column(String(128), nullable=True)
    certificate_title: Mapped[str | None] = mapped_column(String(255), nullable=True)
    certificate_number: Mapped[str] = mapped_column(String(255), nullable=False, default="")
    certificate_date: Mapped[date | None] = mapped_column(Date, nullable=True)
    manufacturing_ntd: Mapped[str] = mapped_column(String(255), nullable=False, default="")
    manufacturing_ntd_2: Mapped[str | None] = mapped_column(String(255), nullable=True)
    manufacturer: Mapped[str | None] = mapped_column(String(255), nullable=True)
    heat_number: Mapped[str | None] = mapped_column(String(255), nullable=True)
    batch_number: Mapped[str | None] = mapped_column(String(255), nullable=True)
    bundle_number: Mapped[str | None] = mapped_column(String(255), nullable=True)
    serial_numbers: Mapped[list[str]] = mapped_column(
        JSONB, nullable=False, default=list, server_default=text("'[]'::jsonb")
    )
    verdict: Mapped[str] = mapped_column(String(32), nullable=False, default="accepted")
    rejection_reason: Mapped[str | None] = mapped_column(String(1024), nullable=True)
    notes: Mapped[str | None] = mapped_column(String(1024), nullable=True)
    sort_order: Mapped[int] = mapped_column(Integer, nullable=False, default=0)

    act: Mapped[IncomingControlAct] = relationship(back_populates="items")


class IncomingControlDocument(Base):
    """Binary PDF/image storage for VK act scans and reusable facility document library."""

    __tablename__ = "incoming_control_documents"

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), primary_key=True, default=uuid.uuid4
    )
    facility_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("facilities.id", ondelete="RESTRICT"),
        nullable=False,
        index=True,
    )
    scope: Mapped[str] = mapped_column(
        String(32), nullable=False, default="LIBRARY", index=True
    )  # LIBRARY | ACT_LOCAL
    doc_type: Mapped[str] = mapped_column(
        String(32), nullable=False, default="FACTORY_CERT", index=True
    )
    doc_number: Mapped[str | None] = mapped_column(String(255), nullable=True, index=True)
    doc_date: Mapped[date | None] = mapped_column(Date, nullable=True)
    issuer: Mapped[str | None] = mapped_column(String(255), nullable=True)
    title: Mapped[str | None] = mapped_column(String(255), nullable=True)
    original_filename: Mapped[str] = mapped_column(String(255), nullable=False)
    mime_type: Mapped[str] = mapped_column(String(128), nullable=False)
    file_size_bytes: Mapped[int] = mapped_column(Integer, nullable=False)
    sha256_hash: Mapped[str] = mapped_column(String(64), nullable=False, index=True)
    file_data: Mapped[bytes] = deferred(mapped_column(LargeBinary, nullable=False))
    notes: Mapped[str | None] = mapped_column(Text, nullable=True)
    uploaded_by_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("users.id", ondelete="SET NULL"),
        nullable=True,
    )
    uploaded_by_name: Mapped[str | None] = mapped_column(String(255), nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )

    act_links: Mapped[list[IncomingControlActDocLink]] = relationship(
        back_populates="document",
        cascade="all, delete-orphan",
    )


class IncomingControlActDocLink(Base):
    """Many-to-many link associating VK acts with act-specific scans and reusable library docs."""

    __tablename__ = "incoming_control_act_docs"
    __table_args__ = (
        UniqueConstraint("act_id", "document_id", name="uq_ic_act_doc_pair"),
    )

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), primary_key=True, default=uuid.uuid4
    )
    act_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("incoming_control_acts.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    document_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("incoming_control_documents.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    sort_order: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )

    act: Mapped[IncomingControlAct] = relationship(back_populates="doc_links")
    document: Mapped[IncomingControlDocument] = relationship(back_populates="act_links")


class IncomingControlCommissionTemplate(Base):
    """Reusable incoming control commission signatory template per facility."""

    __tablename__ = "incoming_control_commissions"

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), primary_key=True, default=uuid.uuid4
    )
    facility_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("facilities.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    name: Mapped[str] = mapped_column(String(255), nullable=False)
    is_default: Mapped[bool] = mapped_column(
        Boolean, nullable=False, default=False, server_default="false"
    )
    members: Mapped[list[dict[str, Any]]] = mapped_column(
        JSONB, nullable=False, default=list, server_default=text("'[]'::jsonb")
    )
    created_by_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("users.id", ondelete="SET NULL"),
        nullable=True,
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        server_default=func.now(),
        onupdate=func.now(),
    )


class IncomingControlResponsiblePerson(Base):
    """Catalog of responsible persons (signatories from various organizations) per facility."""

    __tablename__ = "incoming_control_responsible_persons"

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), primary_key=True, default=uuid.uuid4
    )
    facility_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("facilities.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    organization: Mapped[str] = mapped_column(String(255), nullable=False)
    position: Mapped[str] = mapped_column(String(255), nullable=False)
    full_name: Mapped[str] = mapped_column(String(255), nullable=False)
    role_label: Mapped[str] = mapped_column(
        String(128), nullable=False, default="", server_default=""
    )
    created_by_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("users.id", ondelete="SET NULL"),
        nullable=True,
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        server_default=func.now(),
        onupdate=func.now(),
    )
