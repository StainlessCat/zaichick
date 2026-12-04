"""Add actual_revision column to facility_rd_codes for СВОК.

Revision ID: 0029_svok_actual_revision
Revises: 0028_naks_scope_cols_rebar
Create Date: 2026-12-04
"""
from __future__ import annotations

from alembic import op
import sqlalchemy as sa

revision = "0029_svok_actual_revision"
down_revision = "0028_naks_scope_cols_rebar"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column(
        "facility_rd_codes",
        sa.Column(
            "actual_revision",
            sa.String(length=128),
            nullable=False,
            server_default="",
        ),
    )


def downgrade() -> None:
    op.drop_column("facility_rd_codes", "actual_revision")
