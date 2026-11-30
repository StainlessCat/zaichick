"""Add welding_experience and structured admission_sheets JSONB to welders.

Revision ID: 0021_add_welder_admission_sheets
Revises: 0020_add_naks_blank_requisites
Create Date: 2026-11-30
"""
from __future__ import annotations

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

revision = "0021_add_welder_admission_sheets"
down_revision = "0020_add_naks_blank_requisites"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column(
        "welders",
        sa.Column("welding_experience", sa.String(length=128), nullable=True),
    )
    op.add_column(
        "welders",
        sa.Column("admission_sheets", postgresql.JSONB(astext_type=sa.Text()), nullable=True),
    )


def downgrade() -> None:
    op.drop_column("welders", "admission_sheets")
    op.drop_column("welders", "welding_experience")
