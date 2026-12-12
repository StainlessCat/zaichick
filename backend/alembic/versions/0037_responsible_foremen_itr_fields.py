"""Add position, naks_expiry_date, and opo_groups to responsible_foremen.

Revision ID: 0037_responsible_foremen_itr_fields
Revises: 0036_facility_address_and_responsible_foremen
Create Date: 2026-12-12
"""
from __future__ import annotations

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision = "0037_responsible_foremen_itr_fields"
down_revision = "0036_facility_address_and_responsible_foremen"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column(
        "responsible_foremen",
        sa.Column("position", sa.String(length=255), nullable=False, server_default=""),
    )
    op.add_column(
        "responsible_foremen",
        sa.Column("naks_expiry_date", sa.Date(), nullable=True),
    )
    op.add_column(
        "responsible_foremen",
        sa.Column("opo_groups", postgresql.JSONB(astext_type=sa.Text()), nullable=True),
    )


def downgrade() -> None:
    op.drop_column("responsible_foremen", "opo_groups")
    op.drop_column("responsible_foremen", "naks_expiry_date")
    op.drop_column("responsible_foremen", "position")
