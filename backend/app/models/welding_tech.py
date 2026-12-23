from __future__ import annotations

import uuid
from datetime import date, datetime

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
)
from sqlalchemy.dialects.postgresql import ARRAY, JSONB, UUID
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.database import Base
from app.models.enums import (
    ElementCombinationEnum,
    JointKindEnum,
    RecordStatusEnum,
    WeldingMaterialStatusEnum,
    WeldingMaterialTypeEnum,
    WeldingTypeEnum,
    pg_enum,
)


class Welder(Base):
    """Welder or welding brigade profile with primary NAKS attestation scope."""

    __tablename__ = "welders"
    __table_args__ = (UniqueConstraint("stamp", name="uq_welders_stamp"),)

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), primary_key=True, default=uuid.uuid4
    )
    legacy_id: Mapped[str | None] = mapped_column(String(128), unique=True, nullable=True)
    stamp: Mapped[str] = mapped_column(String(64), nullable=False, index=True)
    is_brigade: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    brigade_members: Mapped[list[str] | None] = mapped_column(ARRAY(String(64)), nullable=True)
    full_name: Mapped[str] = mapped_column(String(255), nullable=False)
    birth_date: Mapped[date | None] = mapped_column(Date, nullable=True)
    qualification_grade: Mapped[str | None] = mapped_column(String(64), nullable=True)
    welding_experience: Mapped[str | None] = mapped_column(String(128), nullable=True)

    cert_number: Mapped[str] = mapped_column(String(128), nullable=False, default="")
    cert_issue_date: Mapped[date | None] = mapped_column(Date, nullable=True)
    cert_expiry_date: Mapped[date | None] = mapped_column(Date, nullable=True)
    last_work_confirmation_date: Mapped[date | None] = mapped_column(Date, nullable=True)
    attestation_area: Mapped[str | None] = mapped_column(Text, nullable=True)
    admission_sheet_number: Mapped[str | None] = mapped_column(String(128), nullable=True)
    admission_sheet_date: Mapped[date | None] = mapped_column(Date, nullable=True)
    admission_sheets: Mapped[list[dict] | None] = mapped_column(JSONB, nullable=True)

    allowed_methods: Mapped[list[str]] = mapped_column(
        ARRAY(String(32)), nullable=False, default=list
    )
    crew_foreman: Mapped[str] = mapped_column(String(255), nullable=False, default="")
    steel_groups: Mapped[list[str] | None] = mapped_column(ARRAY(String(32)), nullable=True)
    min_diameter_mm: Mapped[float | None] = mapped_column(Float, nullable=True)
    max_diameter_mm: Mapped[float | None] = mapped_column(Float, nullable=True)
    min_wall_thickness_mm: Mapped[float | None] = mapped_column(Float, nullable=True)
    max_wall_thickness_mm: Mapped[float | None] = mapped_column(Float, nullable=True)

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
    sort_order: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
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

    naks_certs: Mapped[list[WelderNaksCert]] = relationship(
        back_populates="welder", cascade="all, delete-orphan"
    )
    documents: Mapped[list[WelderDocument]] = relationship(
        back_populates="welder",
        cascade="all, delete-orphan",
        passive_deletes=True,
        order_by="WelderDocument.created_at.desc()",
    )


class WelderDocument(Base):
    """Binary scan attachment (NAKS certificate, admission sheet, or other document) linked to a Welder."""

    __tablename__ = "welder_documents"

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), primary_key=True, default=uuid.uuid4
    )
    welder_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("welders.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    doc_type: Mapped[str] = mapped_column(String(32), nullable=False, index=True)
    document_ref: Mapped[str | None] = mapped_column(String(128), nullable=True, index=True)
    title: Mapped[str | None] = mapped_column(String(255), nullable=True)
    original_filename: Mapped[str] = mapped_column(String(255), nullable=False)
    mime_type: Mapped[str] = mapped_column(String(128), nullable=False)
    file_size_bytes: Mapped[int] = mapped_column(Integer, nullable=False)
    sha256_hash: Mapped[str] = mapped_column(String(64), nullable=False)
    file_data: Mapped[bytes] = mapped_column(LargeBinary, nullable=False, deferred=True)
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

    welder: Mapped[Welder] = relationship(back_populates="documents")


class WelderNaksCert(Base):
    """Per-welding-method NAKS attestation certificate for a Welder."""

    __tablename__ = "welder_naks_certs"

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), primary_key=True, default=uuid.uuid4
    )
    welder_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("welders.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    welding_type: Mapped[WeldingTypeEnum] = mapped_column(
        pg_enum(WeldingTypeEnum, "welding_type_enum"), nullable=False
    )
    cert_number: Mapped[str] = mapped_column(String(128), nullable=False)
    issue_date: Mapped[date | None] = mapped_column(Date, nullable=True)
    expiry_date: Mapped[date | None] = mapped_column(Date, nullable=True)
    admission_sheet_number: Mapped[str | None] = mapped_column(String(128), nullable=True)
    admission_sheet_date: Mapped[date | None] = mapped_column(Date, nullable=True)
    min_diameter_mm: Mapped[float | None] = mapped_column(Float, nullable=True)
    max_diameter_mm: Mapped[float | None] = mapped_column(Float, nullable=True)
    min_wall_thickness_mm: Mapped[float | None] = mapped_column(Float, nullable=True)
    max_wall_thickness_mm: Mapped[float | None] = mapped_column(Float, nullable=True)
    steel_groups: Mapped[list[str] | None] = mapped_column(ARRAY(String(32)), nullable=True)
    is_gazprom_attested: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    opo_groups: Mapped[list[dict] | None] = mapped_column(JSONB, nullable=True)
    material_scopes: Mapped[list[dict] | None] = mapped_column(JSONB, nullable=True)
    last_work_confirmation_date: Mapped[date | None] = mapped_column(Date, nullable=True)
    seam_types: Mapped[list[str] | None] = mapped_column(ARRAY(String(16)), nullable=True)
    detail_types: Mapped[list[str] | None] = mapped_column(ARRAY(String(16)), nullable=True)
    joint_root_types: Mapped[list[str] | None] = mapped_column(ARRAY(String(32)), nullable=True)
    welding_positions: Mapped[list[str] | None] = mapped_column(ARRAY(String(16)), nullable=True)
    electrode_coating_types: Mapped[list[str] | None] = mapped_column(ARRAY(String(16)), nullable=True)
    welding_materials_text: Mapped[str | None] = mapped_column(Text, nullable=True)
    rod_axis_positions: Mapped[list[str] | None] = mapped_column(ARRAY(String(16)), nullable=True)
    rebar_joint_types: Mapped[list[str] | None] = mapped_column(ARRAY(String(32)), nullable=True)
    scope_columns: Mapped[list[dict] | None] = mapped_column(JSONB, nullable=True)
    protocol_number: Mapped[str | None] = mapped_column(String(128), nullable=True)
    protocol_date: Mapped[date | None] = mapped_column(Date, nullable=True)
    protocol_kind: Mapped[str | None] = mapped_column(String(64), nullable=True)
    attestation_place: Mapped[str | None] = mapped_column(String(255), nullable=True)
    special_prep_cert: Mapped[str | None] = mapped_column(String(255), nullable=True)
    attestation_center: Mapped[str | None] = mapped_column(String(255), nullable=True)
    attestation_compliance_number: Mapped[str | None] = mapped_column(String(128), nullable=True)
    attestation_compliance_expiry_date: Mapped[date | None] = mapped_column(Date, nullable=True)
    naks_check_url: Mapped[str | None] = mapped_column(String(512), nullable=True)

    welder: Mapped[Welder] = relationship(back_populates="naks_certs")


class TechCard(Base):
    """Welding Procedure Specification / Tech Card (ТК / WPS)."""

    __tablename__ = "tech_cards"
    __table_args__ = (
        UniqueConstraint("number", name="uq_tech_cards_number"),
        CheckConstraint("min_diameter_mm >= 0", name="min_diameter_non_negative"),
        CheckConstraint("max_diameter_mm >= min_diameter_mm", name="max_ge_min_diameter"),
        CheckConstraint("min_wall_thickness_mm >= 0", name="min_wall_non_negative"),
        CheckConstraint("max_wall_thickness_mm >= min_wall_thickness_mm", name="max_ge_min_wall"),
        CheckConstraint(
            "min_welders_count IS NULL OR (min_welders_count >= 1 AND min_welders_count <= 20)",
            name="ck_tech_cards_min_welders_range",
        ),
    )

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), primary_key=True, default=uuid.uuid4
    )
    legacy_id: Mapped[str | None] = mapped_column(String(128), unique=True, nullable=True)
    facility_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("facilities.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )
    object_name: Mapped[str | None] = mapped_column(String(255), nullable=True, index=True)
    number: Mapped[str] = mapped_column(String(128), nullable=False, index=True)
    title: Mapped[str] = mapped_column(String(512), nullable=False)
    welding_type: Mapped[WeldingTypeEnum] = mapped_column(
        pg_enum(WeldingTypeEnum, "welding_type_enum"), nullable=False
    )
    joint_kind: Mapped[JointKindEnum] = mapped_column(
        pg_enum(JointKindEnum, "joint_kind_enum"), nullable=False
    )
    element_combination: Mapped[ElementCombinationEnum] = mapped_column(
        pg_enum(ElementCombinationEnum, "element_combination_enum"), nullable=False
    )
    ntd: Mapped[str] = mapped_column(String(255), nullable=False)
    steel_group: Mapped[str] = mapped_column(String(255), nullable=False, default="")
    min_diameter_mm: Mapped[float] = mapped_column(Float, nullable=False, default=0.0)
    max_diameter_mm: Mapped[float] = mapped_column(Float, nullable=False, default=9999.0)
    min_wall_thickness_mm: Mapped[float] = mapped_column(Float, nullable=False, default=0.0)
    max_wall_thickness_mm: Mapped[float] = mapped_column(Float, nullable=False, default=999.0)
    elem1_min_diameter_mm: Mapped[float | None] = mapped_column(Float, nullable=True)
    elem1_max_diameter_mm: Mapped[float | None] = mapped_column(Float, nullable=True)
    elem1_min_wall_thickness_mm: Mapped[float | None] = mapped_column(Float, nullable=True)
    elem1_max_wall_thickness_mm: Mapped[float | None] = mapped_column(Float, nullable=True)
    elem2_min_diameter_mm: Mapped[float | None] = mapped_column(Float, nullable=True)
    elem2_max_diameter_mm: Mapped[float | None] = mapped_column(Float, nullable=True)
    elem2_min_wall_thickness_mm: Mapped[float | None] = mapped_column(Float, nullable=True)
    elem2_max_wall_thickness_mm: Mapped[float | None] = mapped_column(Float, nullable=True)
    recommended_materials: Mapped[str] = mapped_column(Text, nullable=False, default="")
    root_pass_materials: Mapped[str | None] = mapped_column(Text, nullable=True)
    root_pass_electrode_diameter_mm: Mapped[float | None] = mapped_column(Float, nullable=True)
    fill_pass_materials: Mapped[str | None] = mapped_column(Text, nullable=True)
    fill_pass_electrode_diameter_mm: Mapped[float | None] = mapped_column(Float, nullable=True)
    cap_pass_materials: Mapped[str | None] = mapped_column(Text, nullable=True)
    cap_pass_electrode_diameter_mm: Mapped[float | None] = mapped_column(Float, nullable=True)
    min_electrode_diameter_mm: Mapped[float | None] = mapped_column(Float, nullable=True)
    max_electrode_diameter_mm: Mapped[float | None] = mapped_column(Float, nullable=True)
    min_welders_count: Mapped[int | None] = mapped_column(Integer, nullable=True)

    element_combinations: Mapped[list[str] | None] = mapped_column(
        ARRAY(String(32)), nullable=True
    )
    max_joined_wall_thickness_mm: Mapped[float | None] = mapped_column(Float, nullable=True)
    steel_strength_class: Mapped[str | None] = mapped_column(String(64), nullable=True)
    max_carbon_equivalent: Mapped[float | None] = mapped_column(Float, nullable=True)
    required_opo_groups: Mapped[list[dict] | None] = mapped_column(JSONB, nullable=True)
    required_supervisor_level: Mapped[str | None] = mapped_column(String(64), nullable=True)
    thermal_weather_regime: Mapped[dict | None] = mapped_column(JSONB, nullable=True)
    interruption_policy: Mapped[dict | None] = mapped_column(JSONB, nullable=True)
    document_code: Mapped[str | None] = mapped_column(String(128), nullable=True)
    revision: Mapped[str | None] = mapped_column(String(64), nullable=True)
    is_special_process: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    approval_status: Mapped[str] = mapped_column(
        String(32), nullable=False, default="Утверждена"
    )
    approved_date: Mapped[date | None] = mapped_column(Date, nullable=True)
    approval_signatories: Mapped[list[dict] | None] = mapped_column(JSONB, nullable=True)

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
    sort_order: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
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

    preheat_rules: Mapped[list[TechCardPreheatRule]] = relationship(
        back_populates="tech_card", cascade="all, delete-orphan"
    )
    documents: Mapped[list[TechCardDocument]] = relationship(
        back_populates="tech_card",
        cascade="all, delete-orphan",
        passive_deletes=True,
        order_by="TechCardDocument.created_at.desc()",
    )


class TechCardDocument(Base):
    """Binary PDF or image scan attachment linked to a TechCard."""

    __tablename__ = "tech_card_documents"

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), primary_key=True, default=uuid.uuid4
    )
    tech_card_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("tech_cards.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    doc_type: Mapped[str] = mapped_column(String(32), nullable=False, index=True)
    title: Mapped[str | None] = mapped_column(String(255), nullable=True)
    original_filename: Mapped[str] = mapped_column(String(255), nullable=False)
    mime_type: Mapped[str] = mapped_column(String(128), nullable=False)
    file_size_bytes: Mapped[int] = mapped_column(Integer, nullable=False)
    sha256_hash: Mapped[str] = mapped_column(String(64), nullable=False)
    file_data: Mapped[bytes] = mapped_column(LargeBinary, nullable=False, deferred=True)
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

    tech_card: Mapped[TechCard] = relationship(back_populates="documents")


class TechCardPreheatRule(Base):
    """Ambient temperature dependent preheat requirement rule belonging to a TechCard."""

    __tablename__ = "tech_card_preheat_rules"
    __table_args__ = (
        CheckConstraint(
            "ambient_min_c IS NULL OR ambient_max_c >= ambient_min_c",
            name="ambient_range_valid",
        ),
    )

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), primary_key=True, default=uuid.uuid4
    )
    tech_card_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("tech_cards.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    ambient_min_c: Mapped[float | None] = mapped_column(Float, nullable=True)
    ambient_max_c: Mapped[float] = mapped_column(Float, nullable=False)
    min_preheat_temp_c: Mapped[float] = mapped_column(Float, nullable=False)
    max_preheat_temp_c: Mapped[float | None] = mapped_column(Float, nullable=True)
    condition_label: Mapped[str] = mapped_column(String(255), nullable=False)

    tech_card: Mapped[TechCard] = relationship(back_populates="preheat_rules")


class WeldingMaterial(Base):
    """Welding consumable certificate with incoming quality control act."""

    __tablename__ = "welding_materials"
    __table_args__ = (
        CheckConstraint(
            "diameter_mm IS NULL OR (diameter_mm > 0 AND diameter_mm <= 50)",
            name="ck_welding_materials_diameter_positive",
        ),
        CheckConstraint(
            "electrode_length_mm IS NULL OR (electrode_length_mm > 0 AND electrode_length_mm <= 2000)",
            name="ck_welding_materials_length_positive",
        ),
    )

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), primary_key=True, default=uuid.uuid4
    )
    legacy_id: Mapped[str | None] = mapped_column(String(128), unique=True, nullable=True)
    facility_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("facilities.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )
    object_name: Mapped[str | None] = mapped_column(String(255), nullable=True, index=True)
    brand_and_diameter: Mapped[str] = mapped_column(String(255), nullable=False, index=True)
    diameter_mm: Mapped[float | None] = mapped_column(Float, nullable=True)
    electrode_length_mm: Mapped[float | None] = mapped_column(Float, nullable=True)
    material_type: Mapped[WeldingMaterialTypeEnum] = mapped_column(
        pg_enum(WeldingMaterialTypeEnum, "welding_material_type_enum"), nullable=False
    )
    welding_method: Mapped[WeldingTypeEnum] = mapped_column(
        pg_enum(WeldingTypeEnum, "welding_type_enum"), nullable=False
    )
    batch_number: Mapped[str] = mapped_column(String(128), nullable=False, default="")
    certificate_number: Mapped[str] = mapped_column(String(128), nullable=False, default="")
    incoming_control_act: Mapped[str] = mapped_column(String(128), nullable=False, default="")
    incoming_control_date: Mapped[date | None] = mapped_column(Date, nullable=True)
    lrv_code: Mapped[str | None] = mapped_column(String(128), nullable=True, index=True)
    incoming_control_act_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("incoming_control_acts.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )
    electrode_coating_type: Mapped[str | None] = mapped_column(String(16), nullable=True)
    is_gazprom_approved: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    gazprom_registry_number: Mapped[str | None] = mapped_column(String(128), nullable=True)
    status: Mapped[WeldingMaterialStatusEnum] = mapped_column(
        pg_enum(WeldingMaterialStatusEnum, "welding_material_status_enum"),
        nullable=False,
        default=WeldingMaterialStatusEnum.ADMITTED,
    )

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
    sort_order: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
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


class Inspector(Base):
    """NDT / VIK laboratory inspector reference directory."""

    __tablename__ = "inspectors"
    __table_args__ = (UniqueConstraint("full_name", name="uq_inspectors_full_name"),)

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), primary_key=True, default=uuid.uuid4
    )
    full_name: Mapped[str] = mapped_column(String(255), nullable=False)
    cert_level: Mapped[str] = mapped_column(String(255), nullable=False, default="")
    lab_name: Mapped[str] = mapped_column(String(255), nullable=False, default="")
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )


class ResponsibleForeman(Base):
    """Registry of responsible site foremen / masters (прорабы и мастера) for welding works."""

    __tablename__ = "responsible_foremen"

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), primary_key=True, default=uuid.uuid4
    )
    full_name: Mapped[str] = mapped_column(String(255), nullable=False, index=True)
    position: Mapped[str] = mapped_column(String(255), nullable=False, default="")
    naks_level: Mapped[str] = mapped_column(String(64), nullable=False, default="")
    cert_number: Mapped[str] = mapped_column(String(128), nullable=False, default="")
    cert_date: Mapped[date | None] = mapped_column(Date, nullable=True)
    naks_expiry_date: Mapped[date | None] = mapped_column(Date, nullable=True)
    opo_groups: Mapped[list[dict] | None] = mapped_column(JSONB, nullable=True)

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
