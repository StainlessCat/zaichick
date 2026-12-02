"""Extend tech_cards & preheat rules with OTK parameters and add tech_card_documents table.

Revision ID: 0023_extend_tech_cards_and_documents
Revises: 0022_add_welder_documents
Create Date: 2026-12-01
"""
from __future__ import annotations

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

revision = "0023_extend_tech_cards_and_documents"
down_revision = "0022_add_welder_documents"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column(
        "tech_cards",
        sa.Column("element_combinations", postgresql.ARRAY(sa.String(length=32)), nullable=True),
    )
    op.add_column(
        "tech_cards",
        sa.Column("max_joined_wall_thickness_mm", sa.Float(), nullable=True),
    )
    op.add_column(
        "tech_cards",
        sa.Column("steel_strength_class", sa.String(length=64), nullable=True),
    )
    op.add_column(
        "tech_cards",
        sa.Column("max_carbon_equivalent", sa.Float(), nullable=True),
    )
    op.add_column(
        "tech_cards",
        sa.Column("required_opo_groups", postgresql.JSONB(astext_type=sa.Text()), nullable=True),
    )
    op.add_column(
        "tech_cards",
        sa.Column("required_supervisor_level", sa.String(length=64), nullable=True),
    )
    op.add_column(
        "tech_cards",
        sa.Column("thermal_weather_regime", postgresql.JSONB(astext_type=sa.Text()), nullable=True),
    )
    op.add_column(
        "tech_cards",
        sa.Column("interruption_policy", postgresql.JSONB(astext_type=sa.Text()), nullable=True),
    )
    op.add_column(
        "tech_cards",
        sa.Column("document_code", sa.String(length=128), nullable=True),
    )
    op.add_column(
        "tech_cards",
        sa.Column("revision", sa.String(length=64), nullable=True),
    )
    op.add_column(
        "tech_cards",
        sa.Column(
            "is_special_process",
            sa.Boolean(),
            nullable=False,
            server_default=sa.false(),
        ),
    )
    op.add_column(
        "tech_cards",
        sa.Column(
            "approval_status",
            sa.String(length=32),
            nullable=False,
            server_default="Утверждена",
        ),
    )
    op.add_column(
        "tech_cards",
        sa.Column("approved_date", sa.Date(), nullable=True),
    )
    op.add_column(
        "tech_cards",
        sa.Column("approval_signatories", postgresql.JSONB(astext_type=sa.Text()), nullable=True),
    )

    op.add_column(
        "tech_card_preheat_rules",
        sa.Column("max_preheat_temp_c", sa.Float(), nullable=True),
    )

    op.create_table(
        "tech_card_documents",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True, nullable=False),
        sa.Column(
            "tech_card_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("tech_cards.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("doc_type", sa.String(length=32), nullable=False),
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
    op.create_index("ix_tech_card_documents_tech_card_id", "tech_card_documents", ["tech_card_id"])
    op.create_index("ix_tech_card_documents_doc_type", "tech_card_documents", ["doc_type"])


def downgrade() -> None:
    op.drop_index("ix_tech_card_documents_doc_type", table_name="tech_card_documents")
    op.drop_index("ix_tech_card_documents_tech_card_id", table_name="tech_card_documents")
    op.drop_table("tech_card_documents")

    op.drop_column("tech_card_preheat_rules", "max_preheat_temp_c")

    op.drop_column("tech_cards", "approval_signatories")
    op.drop_column("tech_cards", "approved_date")
    op.drop_column("tech_cards", "approval_status")
    op.drop_column("tech_cards", "is_special_process")
    op.drop_column("tech_cards", "revision")
    op.drop_column("tech_cards", "document_code")
    op.drop_column("tech_cards", "interruption_policy")
    op.drop_column("tech_cards", "thermal_weather_regime")
    op.drop_column("tech_cards", "required_supervisor_level")
    op.drop_column("tech_cards", "required_opo_groups")
    op.drop_column("tech_cards", "max_carbon_equivalent")
    op.drop_column("tech_cards", "steel_strength_class")
    op.drop_column("tech_cards", "max_joined_wall_thickness_mm")
    op.drop_column("tech_cards", "element_combinations")
