"""Add full NDT laboratory (ЛНК) lifecycle tables and enriched request metadata.

Revision ID: 0031_add_lab_full_cycle
Revises: 0030_ic_ministry_and_binding
Create Date: 2026-12-05
"""
from __future__ import annotations

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision = "0031_add_lab_full_cycle"
down_revision = "0030_ic_ministry_and_binding"
branch_labels = None
depends_on = None


def upgrade() -> None:
    with op.get_context().autocommit_block():
        op.execute("ALTER TYPE ndt_method_enum ADD VALUE IF NOT EXISTS 'МПК'")

    op.add_column(
        "ndt_lab_requests",
        sa.Column(
            "metadata_json",
            postgresql.JSONB(astext_type=sa.Text()),
            nullable=False,
            server_default=sa.text("'{}'::jsonb"),
        ),
    )

    op.create_table(
        "lab_profiles",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True, nullable=False),
        sa.Column(
            "facility_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("facilities.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("lab_name", sa.String(length=512), nullable=False, server_default=""),
        sa.Column("attestation_number", sa.String(length=128), nullable=False, server_default=""),
        sa.Column("attestation_valid_until", sa.Date(), nullable=True),
        sa.Column("lab_head", sa.String(length=255), nullable=False, server_default=""),
        sa.Column("customer_name", sa.String(length=512), nullable=False, server_default=""),
        sa.Column("contractor_name", sa.String(length=512), nullable=False, server_default=""),
        sa.Column("default_ntd", sa.String(length=255), nullable=False, server_default="СТО Газпром 15-1.3-004-2023"),
        sa.Column("notes", sa.Text(), nullable=True),
        sa.Column("version", sa.Integer(), nullable=False, server_default="1"),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        sa.UniqueConstraint("facility_id", name="uq_lab_profiles_facility_id"),
    )
    op.create_index("ix_lab_profiles_facility_id", "lab_profiles", ["facility_id"])

    op.create_table(
        "lab_personnel",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True, nullable=False),
        sa.Column(
            "facility_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("facilities.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("full_name", sa.String(length=255), nullable=False),
        sa.Column("cert_level", sa.String(length=32), nullable=False, server_default="II"),
        sa.Column("cert_number", sa.String(length=128), nullable=False, server_default=""),
        sa.Column("cert_expiry", sa.Date(), nullable=True),
        sa.Column("experience_years", sa.Integer(), nullable=False, server_default="3"),
        sa.Column(
            "allowed_methods",
            postgresql.JSONB(astext_type=sa.Text()),
            nullable=False,
            server_default=sa.text("'[]'::jsonb"),
        ),
        sa.Column("can_conduct", sa.Boolean(), nullable=False, server_default=sa.text("true")),
        sa.Column("can_issue_conclusion", sa.Boolean(), nullable=False, server_default=sa.text("true")),
        sa.Column("is_active", sa.Boolean(), nullable=False, server_default=sa.text("true")),
        sa.Column("notes", sa.Text(), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
    )
    op.create_index("ix_lab_personnel_facility_id", "lab_personnel", ["facility_id"])

    op.create_table(
        "lab_equipment_items",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True, nullable=False),
        sa.Column(
            "facility_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("facilities.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("category", sa.String(length=64), nullable=False),
        sa.Column("method", sa.String(length=32), nullable=False),
        sa.Column("name", sa.String(length=255), nullable=False),
        sa.Column("serial_or_batch", sa.String(length=128), nullable=False, server_default=""),
        sa.Column(
            "params_json",
            postgresql.JSONB(astext_type=sa.Text()),
            nullable=False,
            server_default=sa.text("'{}'::jsonb"),
        ),
        sa.Column("calibration_date", sa.Date(), nullable=True),
        sa.Column("valid_until", sa.Date(), nullable=True),
        sa.Column("temp_range", sa.String(length=128), nullable=True),
        sa.Column("is_active", sa.Boolean(), nullable=False, server_default=sa.text("true")),
        sa.Column("notes", sa.Text(), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
    )
    op.create_index("ix_lab_equipment_items_facility_id", "lab_equipment_items", ["facility_id"])
    op.create_index("ix_lab_equipment_items_method", "lab_equipment_items", ["method"])

    op.create_table(
        "lab_otk_cards",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True, nullable=False),
        sa.Column(
            "facility_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("facilities.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("otk_code", sa.String(length=128), nullable=False),
        sa.Column("title", sa.String(length=512), nullable=False, server_default=""),
        sa.Column("method", sa.String(length=32), nullable=False),
        sa.Column("quality_level", sa.String(length=16), nullable=False, server_default="А"),
        sa.Column("min_diameter_mm", sa.Float(), nullable=True),
        sa.Column("max_diameter_mm", sa.Float(), nullable=True),
        sa.Column("min_wall_mm", sa.Float(), nullable=True),
        sa.Column("max_wall_mm", sa.Float(), nullable=True),
        sa.Column("steel_groups", sa.String(length=255), nullable=True),
        sa.Column("welding_type", sa.String(length=64), nullable=True),
        sa.Column("edge_prep", sa.String(length=128), nullable=True),
        sa.Column("sensitivity_spec", sa.String(length=255), nullable=True),
        sa.Column(
            "default_equipment_ids",
            postgresql.JSONB(astext_type=sa.Text()),
            nullable=False,
            server_default=sa.text("'[]'::jsonb"),
        ),
        sa.Column("notes", sa.Text(), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        sa.UniqueConstraint("facility_id", "otk_code", name="uq_lab_otk_cards_facility_code"),
    )
    op.create_index("ix_lab_otk_cards_facility_id", "lab_otk_cards", ["facility_id"])

    record_status_enum = postgresql.ENUM(
        "DRAFT", "VERIFIED", "LOCKED", name="record_status_enum", create_type=False
    )

    op.create_table(
        "lab_conclusions",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True, nullable=False),
        sa.Column(
            "facility_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("facilities.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column(
            "joint_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("weld_joints.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column(
            "request_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("ndt_lab_requests.id", ondelete="SET NULL"),
            nullable=True,
        ),
        sa.Column("method", sa.String(length=16), nullable=False),
        sa.Column("stage", sa.String(length=32), nullable=False, server_default="primary"),
        sa.Column("repair_seq", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("report_number", sa.String(length=128), nullable=False),
        sa.Column("report_date", sa.Date(), nullable=False),
        sa.Column("result", sa.String(length=32), nullable=False),
        sa.Column("is_dno", sa.Boolean(), nullable=False, server_default=sa.text("false")),
        sa.Column("quality_level", sa.String(length=16), nullable=False, server_default="А"),
        sa.Column("control_volume_pct", sa.Integer(), nullable=False, server_default="100"),
        sa.Column(
            "otk_card_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("lab_otk_cards.id", ondelete="SET NULL"),
            nullable=True,
        ),
        sa.Column("otk_code", sa.String(length=128), nullable=True),
        sa.Column("prior_vik_number", sa.String(length=128), nullable=True),
        sa.Column("prior_vik_date", sa.Date(), nullable=True),
        sa.Column(
            "conducted_by_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("lab_personnel.id", ondelete="SET NULL"),
            nullable=True,
        ),
        sa.Column("conducted_by_name", sa.String(length=255), nullable=False, server_default=""),
        sa.Column("conducted_by_level", sa.String(length=32), nullable=False, server_default=""),
        sa.Column("conducted_by_cert", sa.String(length=128), nullable=False, server_default=""),
        sa.Column(
            "issued_by_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("lab_personnel.id", ondelete="SET NULL"),
            nullable=True,
        ),
        sa.Column("issued_by_name", sa.String(length=255), nullable=False, server_default=""),
        sa.Column("issued_by_level", sa.String(length=32), nullable=False, server_default=""),
        sa.Column("issued_by_cert", sa.String(length=128), nullable=False, server_default=""),
        sa.Column(
            "equipment_snapshot",
            postgresql.JSONB(astext_type=sa.Text()),
            nullable=False,
            server_default=sa.text("'{}'::jsonb"),
        ),
        sa.Column(
            "method_params",
            postgresql.JSONB(astext_type=sa.Text()),
            nullable=False,
            server_default=sa.text("'{}'::jsonb"),
        ),
        sa.Column(
            "defects",
            postgresql.JSONB(astext_type=sa.Text()),
            nullable=False,
            server_default=sa.text("'[]'::jsonb"),
        ),
        sa.Column(
            "sketch_data",
            postgresql.JSONB(astext_type=sa.Text()),
            nullable=False,
            server_default=sa.text("'{}'::jsonb"),
        ),
        sa.Column("notes", sa.Text(), nullable=True),
        sa.Column("record_status", record_status_enum, nullable=False, server_default="DRAFT"),
        sa.Column(
            "created_by_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("users.id", ondelete="SET NULL"),
            nullable=True,
        ),
        sa.Column("version", sa.Integer(), nullable=False, server_default="1"),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        sa.UniqueConstraint(
            "joint_id",
            "method",
            "stage",
            "repair_seq",
            name="uq_lab_conclusions_joint_method_stage_seq",
        ),
    )
    op.create_index("ix_lab_conclusions_facility_id", "lab_conclusions", ["facility_id"])
    op.create_index("ix_lab_conclusions_joint_id", "lab_conclusions", ["joint_id"])
    op.create_index("ix_lab_conclusions_report_number", "lab_conclusions", ["report_number"])

    op.create_table(
        "lab_documents",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True, nullable=False),
        sa.Column(
            "facility_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("facilities.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("scope", sa.String(length=32), nullable=False, server_default="LIBRARY"),
        sa.Column("doc_type", sa.String(length=32), nullable=False, server_default="CONCLUSION_SCAN"),
        sa.Column("doc_number", sa.String(length=128), nullable=True),
        sa.Column("doc_date", sa.Date(), nullable=True),
        sa.Column("method", sa.String(length=16), nullable=True),
        sa.Column("joint_marking", sa.String(length=255), nullable=True),
        sa.Column("rd_code", sa.String(length=255), nullable=True),
        sa.Column("issuer", sa.String(length=255), nullable=True),
        sa.Column("title", sa.String(length=512), nullable=True),
        sa.Column("original_filename", sa.String(length=255), nullable=False),
        sa.Column("mime_type", sa.String(length=128), nullable=False),
        sa.Column("file_size_bytes", sa.Integer(), nullable=False),
        sa.Column("sha256_hash", sa.String(length=64), nullable=False),
        sa.Column("file_bytes", sa.LargeBinary(), nullable=False),
        sa.Column("notes", sa.Text(), nullable=True),
        sa.Column(
            "uploaded_by_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("users.id", ondelete="SET NULL"),
            nullable=True,
        ),
        sa.Column("uploaded_by_name", sa.String(length=255), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
    )
    op.create_index("ix_lab_documents_facility_id", "lab_documents", ["facility_id"])
    op.create_index("ix_lab_documents_doc_type", "lab_documents", ["doc_type"])
    op.create_index("ix_lab_documents_doc_number", "lab_documents", ["doc_number"])
    op.create_index("ix_lab_documents_method", "lab_documents", ["method"])

    op.create_table(
        "lab_conclusion_doc_links",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True, nullable=False),
        sa.Column(
            "conclusion_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("lab_conclusions.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column(
            "document_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("lab_documents.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("role", sa.String(length=32), nullable=False, server_default="SIGNED_SCAN"),
        sa.Column("sort_order", sa.Integer(), nullable=False, server_default="0"),
        sa.UniqueConstraint("conclusion_id", "document_id", name="uq_lab_conclusion_doc_link"),
    )
    op.create_index(
        "ix_lab_conclusion_doc_links_conclusion_id",
        "lab_conclusion_doc_links",
        ["conclusion_id"],
    )
    op.create_index(
        "ix_lab_conclusion_doc_links_document_id",
        "lab_conclusion_doc_links",
        ["document_id"],
    )


def downgrade() -> None:
    op.drop_table("lab_conclusion_doc_links")
    op.drop_table("lab_documents")
    op.drop_table("lab_conclusions")
    op.drop_table("lab_otk_cards")
    op.drop_table("lab_equipment_items")
    op.drop_table("lab_personnel")
    op.drop_table("lab_profiles")
    op.drop_column("ndt_lab_requests", "metadata_json")
