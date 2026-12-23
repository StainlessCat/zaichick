"""Create aosr_acts table for Hidden Work Inspection Acts (Order 344/pr Form 3)

Revision ID: 0040_aosr_acts
Revises: 0039_welding_materials_facility_scope
Create Date: 2026-12-23
"""

from __future__ import annotations

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision = "0040_aosr_acts"
down_revision = "0039_welding_materials_facility_scope"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "aosr_acts",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True, nullable=False),
        sa.Column(
            "line_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("project_lines.id", ondelete="CASCADE"),
            nullable=False,
            unique=True,
        ),
        sa.Column("act_number", sa.String(length=128), nullable=False, server_default=""),
        sa.Column("act_date", sa.String(length=32), nullable=False, server_default=""),
        sa.Column(
            "work_mode",
            sa.String(length=32),
            nullable=False,
            server_default="subcontractor",
        ),
        sa.Column(
            "payload_json",
            postgresql.JSONB(astext_type=sa.Text()),
            nullable=False,
            server_default=sa.text("'{}'::jsonb"),
        ),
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
    op.create_index("ix_aosr_acts_line_id", "aosr_acts", ["line_id"], unique=True)


def downgrade() -> None:
    op.drop_index("ix_aosr_acts_line_id", table_name="aosr_acts")
    op.drop_table("aosr_acts")
