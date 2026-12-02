"""Add Incoming Control module tables, VK/OMTO departments, and expanded LRV units/scope.

Revision ID: 0024_add_incoming_control_module
Revises: 0023_extend_tech_cards_and_documents
Create Date: 2026-12-02
"""
from __future__ import annotations

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

revision = "0024_add_incoming_control_module"
down_revision = "0023_extend_tech_cards_and_documents"
branch_labels = None
depends_on = None


def upgrade() -> None:
    with op.get_context().autocommit_block():
        op.execute("ALTER TYPE department_enum ADD VALUE IF NOT EXISTS 'VK'")
        op.execute("ALTER TYPE department_enum ADD VALUE IF NOT EXISTS 'OMTO'")
        op.execute("ALTER TYPE lrv_unit_enum ADD VALUE IF NOT EXISTS 'кг'")
        op.execute("ALTER TYPE lrv_unit_enum ADD VALUE IF NOT EXISTS 'т'")
        op.execute("ALTER TYPE lrv_unit_enum ADD VALUE IF NOT EXISTS 'м³'")
        op.execute("ALTER TYPE lrv_unit_enum ADD VALUE IF NOT EXISTS 'м²'")
        op.execute("ALTER TYPE lrv_unit_enum ADD VALUE IF NOT EXISTS 'л'")
        op.execute("ALTER TYPE lrv_unit_enum ADD VALUE IF NOT EXISTS 'упак'")
        op.execute("ALTER TYPE lrv_unit_enum ADD VALUE IF NOT EXISTS 'компл'")

    op.add_column(
        "lrv_items",
        sa.Column("material_scope", sa.String(length=32), nullable=True),
    )
    op.create_index("ix_lrv_items_material_scope", "lrv_items", ["material_scope"])

    record_status_enum = postgresql.ENUM(
        "DRAFT",
        "VERIFIED",
        "LOCKED",
        name="record_status_enum",
        create_type=False,
    )

    op.create_table(
        "incoming_control_acts",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True, nullable=False),
        sa.Column(
            "facility_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("facilities.id", ondelete="RESTRICT"),
            nullable=False,
        ),
        sa.Column("object_name", sa.String(length=255), nullable=False),
        sa.Column("act_number", sa.String(length=128), nullable=False),
        sa.Column("act_date", sa.Date(), nullable=False),
        sa.Column("form_type", sa.String(length=32), nullable=False, server_default="FORM_2_1"),
        sa.Column(
            "inspection_type",
            sa.String(length=64),
            nullable=False,
            server_default="Документарный и визуально-измерительный",
        ),
        sa.Column("supplier_name", sa.String(length=255), nullable=True),
        sa.Column("contract_or_waybill", sa.String(length=255), nullable=True),
        sa.Column("otk_codes", sa.String(length=512), nullable=True),
        sa.Column("rd_spec_ref", sa.String(length=512), nullable=True),
        sa.Column(
            "commission_members",
            postgresql.JSONB(astext_type=sa.Text()),
            nullable=False,
            server_default=sa.text("'[]'::jsonb"),
        ),
        sa.Column("conclusion_text", sa.Text(), nullable=True),
        sa.Column("notes", sa.Text(), nullable=True),
        sa.Column("record_status", record_status_enum, nullable=False, server_default="DRAFT"),
        sa.Column(
            "created_by_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("users.id", ondelete="SET NULL"),
            nullable=True,
        ),
        sa.Column("created_by_name", sa.String(length=255), nullable=True),
        sa.Column("version", sa.Integer(), nullable=False, server_default="1"),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.func.now(),
            nullable=False,
        ),
        sa.Column(
            "updated_at",
            sa.DateTime(timezone=True),
            server_default=sa.func.now(),
            nullable=False,
        ),
        sa.UniqueConstraint("facility_id", "act_number", name="uq_ic_act_facility_number"),
    )
    op.create_index("ix_ic_acts_facility_id", "incoming_control_acts", ["facility_id"])
    op.create_index("ix_ic_acts_act_number", "incoming_control_acts", ["act_number"])
    op.create_index("ix_ic_acts_act_date", "incoming_control_acts", ["act_date"])
    op.create_index("ix_ic_acts_form_type", "incoming_control_acts", ["form_type"])
    op.create_index("ix_ic_acts_record_status", "incoming_control_acts", ["record_status"])

    op.create_table(
        "incoming_control_act_items",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True, nullable=False),
        sa.Column(
            "act_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("incoming_control_acts.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column(
            "lrv_item_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("lrv_items.id", ondelete="SET NULL"),
            nullable=True,
        ),
        sa.Column("lrv_code", sa.String(length=128), nullable=False),
        sa.Column("rd_code", sa.String(length=255), nullable=False, server_default=""),
        sa.Column("product_name", sa.String(length=512), nullable=False),
        sa.Column("quantity", sa.Float(), nullable=False),
        sa.Column("unit", sa.String(length=32), nullable=False, server_default="шт"),
        sa.Column("secondary_qty_note", sa.String(length=128), nullable=True),
        sa.Column("certificate_number", sa.String(length=255), nullable=False, server_default=""),
        sa.Column("certificate_date", sa.Date(), nullable=True),
        sa.Column("manufacturing_ntd", sa.String(length=255), nullable=False, server_default=""),
        sa.Column("manufacturer", sa.String(length=255), nullable=True),
        sa.Column("heat_number", sa.String(length=255), nullable=True),
        sa.Column("batch_number", sa.String(length=255), nullable=True),
        sa.Column("bundle_number", sa.String(length=255), nullable=True),
        sa.Column(
            "serial_numbers",
            postgresql.JSONB(astext_type=sa.Text()),
            nullable=False,
            server_default=sa.text("'[]'::jsonb"),
        ),
        sa.Column("verdict", sa.String(length=32), nullable=False, server_default="accepted"),
        sa.Column("rejection_reason", sa.String(length=1024), nullable=True),
        sa.Column("notes", sa.String(length=1024), nullable=True),
        sa.Column("sort_order", sa.Integer(), nullable=False, server_default="0"),
        sa.CheckConstraint("quantity > 0", name="ck_ic_act_item_qty_positive"),
    )
    op.create_index("ix_ic_act_items_act_id", "incoming_control_act_items", ["act_id"])
    op.create_index("ix_ic_act_items_lrv_item_id", "incoming_control_act_items", ["lrv_item_id"])
    op.create_index("ix_ic_act_items_lrv_code", "incoming_control_act_items", ["lrv_code"])
    op.create_index("ix_ic_act_items_rd_code", "incoming_control_act_items", ["rd_code"])

    op.create_table(
        "incoming_control_documents",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True, nullable=False),
        sa.Column(
            "facility_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("facilities.id", ondelete="RESTRICT"),
            nullable=False,
        ),
        sa.Column("scope", sa.String(length=32), nullable=False, server_default="LIBRARY"),
        sa.Column("doc_type", sa.String(length=32), nullable=False, server_default="FACTORY_CERT"),
        sa.Column("doc_number", sa.String(length=255), nullable=True),
        sa.Column("doc_date", sa.Date(), nullable=True),
        sa.Column("issuer", sa.String(length=255), nullable=True),
        sa.Column("title", sa.String(length=255), nullable=True),
        sa.Column("original_filename", sa.String(length=255), nullable=False),
        sa.Column("mime_type", sa.String(length=128), nullable=False),
        sa.Column("file_size_bytes", sa.Integer(), nullable=False),
        sa.Column("sha256_hash", sa.String(length=64), nullable=False),
        sa.Column("file_data", sa.LargeBinary(), nullable=False),
        sa.Column("notes", sa.Text(), nullable=True),
        sa.Column(
            "uploaded_by_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("users.id", ondelete="SET NULL"),
            nullable=True,
        ),
        sa.Column("uploaded_by_name", sa.String(length=255), nullable=True),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.func.now(),
            nullable=False,
        ),
    )
    op.create_index("ix_ic_docs_facility_id", "incoming_control_documents", ["facility_id"])
    op.create_index("ix_ic_docs_scope", "incoming_control_documents", ["scope"])
    op.create_index("ix_ic_docs_doc_type", "incoming_control_documents", ["doc_type"])
    op.create_index("ix_ic_docs_doc_number", "incoming_control_documents", ["doc_number"])
    op.create_index("ix_ic_docs_sha256", "incoming_control_documents", ["sha256_hash"])

    op.create_table(
        "incoming_control_act_docs",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True, nullable=False),
        sa.Column(
            "act_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("incoming_control_acts.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column(
            "document_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("incoming_control_documents.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("sort_order", sa.Integer(), nullable=False, server_default="0"),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.func.now(),
            nullable=False,
        ),
        sa.UniqueConstraint("act_id", "document_id", name="uq_ic_act_doc_pair"),
    )
    op.create_index("ix_ic_act_docs_act_id", "incoming_control_act_docs", ["act_id"])
    op.create_index("ix_ic_act_docs_document_id", "incoming_control_act_docs", ["document_id"])

    op.create_table(
        "incoming_control_commissions",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True, nullable=False),
        sa.Column(
            "facility_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("facilities.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("name", sa.String(length=255), nullable=False),
        sa.Column("is_default", sa.Boolean(), nullable=False, server_default=sa.false()),
        sa.Column(
            "members",
            postgresql.JSONB(astext_type=sa.Text()),
            nullable=False,
            server_default=sa.text("'[]'::jsonb"),
        ),
        sa.Column(
            "created_by_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("users.id", ondelete="SET NULL"),
            nullable=True,
        ),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.func.now(),
            nullable=False,
        ),
        sa.Column(
            "updated_at",
            sa.DateTime(timezone=True),
            server_default=sa.func.now(),
            nullable=False,
        ),
    )
    op.create_index("ix_ic_commissions_facility_id", "incoming_control_commissions", ["facility_id"])

    op.add_column(
        "welding_materials",
        sa.Column("lrv_code", sa.String(length=128), nullable=True),
    )
    op.add_column(
        "welding_materials",
        sa.Column(
            "incoming_control_act_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("incoming_control_acts.id", ondelete="SET NULL"),
            nullable=True,
        ),
    )
    op.create_index("ix_welding_materials_lrv_code", "welding_materials", ["lrv_code"])
    op.create_index(
        "ix_welding_materials_ic_act_id",
        "welding_materials",
        ["incoming_control_act_id"],
    )


def downgrade() -> None:
    op.drop_index("ix_welding_materials_ic_act_id", table_name="welding_materials")
    op.drop_index("ix_welding_materials_lrv_code", table_name="welding_materials")
    op.drop_column("welding_materials", "incoming_control_act_id")
    op.drop_column("welding_materials", "lrv_code")

    op.drop_index("ix_ic_commissions_facility_id", table_name="incoming_control_commissions")
    op.drop_table("incoming_control_commissions")

    op.drop_index("ix_ic_act_docs_document_id", table_name="incoming_control_act_docs")
    op.drop_index("ix_ic_act_docs_act_id", table_name="incoming_control_act_docs")
    op.drop_table("incoming_control_act_docs")

    op.drop_index("ix_ic_docs_sha256", table_name="incoming_control_documents")
    op.drop_index("ix_ic_docs_doc_number", table_name="incoming_control_documents")
    op.drop_index("ix_ic_docs_doc_type", table_name="incoming_control_documents")
    op.drop_index("ix_ic_docs_scope", table_name="incoming_control_documents")
    op.drop_index("ix_ic_docs_facility_id", table_name="incoming_control_documents")
    op.drop_table("incoming_control_documents")

    op.drop_index("ix_ic_act_items_rd_code", table_name="incoming_control_act_items")
    op.drop_index("ix_ic_act_items_lrv_code", table_name="incoming_control_act_items")
    op.drop_index("ix_ic_act_items_lrv_item_id", table_name="incoming_control_act_items")
    op.drop_index("ix_ic_act_items_act_id", table_name="incoming_control_act_items")
    op.drop_table("incoming_control_act_items")

    op.drop_index("ix_ic_acts_record_status", table_name="incoming_control_acts")
    op.drop_index("ix_ic_acts_form_type", table_name="incoming_control_acts")
    op.drop_index("ix_ic_acts_act_date", table_name="incoming_control_acts")
    op.drop_index("ix_ic_acts_act_number", table_name="incoming_control_acts")
    op.drop_index("ix_ic_acts_facility_id", table_name="incoming_control_acts")
    op.drop_table("incoming_control_acts")

    op.drop_index("ix_lrv_items_material_scope", table_name="lrv_items")
    op.drop_column("lrv_items", "material_scope")
