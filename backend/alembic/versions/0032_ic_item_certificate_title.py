"""Add certificate_title column to incoming_control_act_items.

Revision ID: 0032_ic_item_certificate_title
Revises: 0031_add_lab_full_cycle
Create Date: 2026-12-08
"""
from __future__ import annotations

import sqlalchemy as sa
from alembic import op

revision = "0032_ic_item_certificate_title"
down_revision = "0031_add_lab_full_cycle"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column(
        "incoming_control_act_items",
        sa.Column("certificate_title", sa.String(length=255), nullable=True),
    )


def downgrade() -> None:
    op.drop_column("incoming_control_act_items", "certificate_title")
