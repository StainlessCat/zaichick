"""Create line_specifications and line_specification_items tables (GOST 32569-2013 Form 1).

Revision ID: 0038_line_specifications
Revises: 0037_responsible_foremen_itr_fields
Create Date: 2026-12-21
"""
from __future__ import annotations

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision = "0038_line_specifications"
down_revision = "0037_responsible_foremen_itr_fields"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "line_specifications",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True, nullable=False),
        sa.Column(
            "line_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("project_lines.id", ondelete="CASCADE"),
            nullable=False,
            unique=True,
        ),
        sa.Column("mounting_lead_name", sa.String(length=255), nullable=False, server_default=""),
        sa.Column("version", sa.Integer(), nullable=False, server_default="1"),
        sa.Column(
            "updated_by_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("users.id", ondelete="SET NULL"),
            nullable=True,
        ),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.func.now(),
        ),
        sa.Column(
            "updated_at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.func.now(),
        ),
    )
    op.create_index("ix_line_specifications_line_id", "line_specifications", ["line_id"], unique=True)

    op.create_table(
        "line_specification_items",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True, nullable=False),
        sa.Column(
            "specification_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("line_specifications.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("section_no", sa.Integer(), nullable=False),
        sa.Column("position_number", sa.String(length=32), nullable=False, server_default=""),
        sa.Column("lrv_code", sa.String(length=128), nullable=True),
        sa.Column("name", sa.Text(), nullable=False, server_default=""),
        sa.Column("size_text", sa.String(length=128), nullable=False, server_default=""),
        sa.Column("pn_text", sa.String(length=128), nullable=False, server_default=""),
        sa.Column("material_ntd", sa.Text(), nullable=False, server_default=""),
        sa.Column("quantity_text", sa.String(length=128), nullable=False, server_default=""),
        sa.Column("sort_order", sa.Integer(), nullable=False, server_default="0"),
        sa.CheckConstraint(
            "section_no IN (1, 2, 3)",
            name="ck_line_specification_items_section_no",
        ),
    )
    op.create_index(
        "ix_line_specification_items_specification_id",
        "line_specification_items",
        ["specification_id"],
    )


def downgrade() -> None:
    op.drop_index(
        "ix_line_specification_items_specification_id",
        table_name="line_specification_items",
    )
    op.drop_table("line_specification_items")
    op.drop_index("ix_line_specifications_line_id", table_name="line_specifications")
    op.drop_table("line_specifications")
