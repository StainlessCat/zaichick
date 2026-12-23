"""Add facility_id and object_name scope columns to welding_materials

Revision ID: 0039_welding_materials_facility_scope
Revises: 0038_line_specifications
Create Date: 2026-12-23
"""

from __future__ import annotations

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision = "0039_welding_materials_facility_scope"
down_revision = "0038_line_specifications"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column(
        "welding_materials",
        sa.Column(
            "facility_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("facilities.id", ondelete="SET NULL"),
            nullable=True,
        ),
    )
    op.add_column(
        "welding_materials",
        sa.Column("object_name", sa.String(length=255), nullable=True),
    )
    op.create_index(
        "ix_welding_materials_facility_id",
        "welding_materials",
        ["facility_id"],
        unique=False,
    )
    op.create_index(
        "ix_welding_materials_object_name",
        "welding_materials",
        ["object_name"],
        unique=False,
    )


def downgrade() -> None:
    op.drop_index("ix_welding_materials_object_name", table_name="welding_materials")
    op.drop_index("ix_welding_materials_facility_id", table_name="welding_materials")
    op.drop_column("welding_materials", "object_name")
    op.drop_column("welding_materials", "facility_id")
