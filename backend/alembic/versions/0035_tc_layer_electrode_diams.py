"""Add per-layer electrode diameter columns to tech_cards.

Revision ID: 0035_tc_layer_electrode_diams
Revises: 0034_tc_element_dims_electrode_and_open_ambient
Create Date: 2026-12-11
"""
from __future__ import annotations

import sqlalchemy as sa
from alembic import op

revision = "0035_tc_layer_electrode_diams"
down_revision = "0034_tc_element_dims_electrode_and_open_ambient"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column("tech_cards", sa.Column("root_pass_electrode_diameter_mm", sa.Float(), nullable=True))
    op.add_column("tech_cards", sa.Column("fill_pass_electrode_diameter_mm", sa.Float(), nullable=True))
    op.add_column("tech_cards", sa.Column("cap_pass_electrode_diameter_mm", sa.Float(), nullable=True))


def downgrade() -> None:
    op.drop_column("tech_cards", "cap_pass_electrode_diameter_mm")
    op.drop_column("tech_cards", "fill_pass_electrode_diameter_mm")
    op.drop_column("tech_cards", "root_pass_electrode_diameter_mm")
