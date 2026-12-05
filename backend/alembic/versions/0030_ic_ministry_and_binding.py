"""Add org_ministry and pipeline_binding columns to incoming_control_acts.

Revision ID: 0030_ic_ministry_and_binding
Revises: 0029_svok_actual_revision
Create Date: 2026-12-05
"""
from __future__ import annotations

from alembic import op
import sqlalchemy as sa

revision = "0030_ic_ministry_and_binding"
down_revision = "0029_svok_actual_revision"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column(
        "incoming_control_acts",
        sa.Column("org_ministry", sa.String(length=512), nullable=True),
    )
    op.add_column(
        "incoming_control_acts",
        sa.Column("pipeline_binding", sa.String(length=255), nullable=True),
    )


def downgrade() -> None:
    op.drop_column("incoming_control_acts", "pipeline_binding")
    op.drop_column("incoming_control_acts", "org_ministry")
