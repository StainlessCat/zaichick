"""Add layer-specific materials and min_welders_count to tech_cards,
plus diameter_mm and electrode_length_mm to welding_materials.

Revision ID: 0027_tc_layers_welders_mat_dims
Revises: 0026_update_incoming_control_v2
Create Date: 2026-12-03
"""
from __future__ import annotations

from alembic import op
import sqlalchemy as sa

revision = "0027_tc_layers_welders_mat_dims"
down_revision = "0026_update_incoming_control_v2"
branch_labels = None
depends_on = None


def upgrade() -> None:
    # 1. Layer-specific materials & minimum welders count on tech_cards
    op.add_column("tech_cards", sa.Column("root_pass_materials", sa.Text(), nullable=True))
    op.add_column("tech_cards", sa.Column("fill_pass_materials", sa.Text(), nullable=True))
    op.add_column("tech_cards", sa.Column("cap_pass_materials", sa.Text(), nullable=True))
    op.add_column("tech_cards", sa.Column("min_welders_count", sa.Integer(), nullable=True))
    op.create_check_constraint(
        "ck_tech_cards_min_welders_range",
        "tech_cards",
        "min_welders_count IS NULL OR (min_welders_count >= 1 AND min_welders_count <= 20)",
    )

    # 2. Structured diameter & electrode length L on welding_materials
    op.add_column("welding_materials", sa.Column("diameter_mm", sa.Float(), nullable=True))
    op.add_column("welding_materials", sa.Column("electrode_length_mm", sa.Float(), nullable=True))
    op.create_check_constraint(
        "ck_welding_materials_diameter_positive",
        "welding_materials",
        "diameter_mm IS NULL OR (diameter_mm > 0 AND diameter_mm <= 50)",
    )
    op.create_check_constraint(
        "ck_welding_materials_length_positive",
        "welding_materials",
        "electrode_length_mm IS NULL OR (electrode_length_mm > 0 AND electrode_length_mm <= 2000)",
    )


def downgrade() -> None:
    op.drop_constraint(
        "ck_welding_materials_length_positive",
        "welding_materials",
        type_="check",
    )
    op.drop_constraint(
        "ck_welding_materials_diameter_positive",
        "welding_materials",
        type_="check",
    )
    op.drop_column("welding_materials", "electrode_length_mm")
    op.drop_column("welding_materials", "diameter_mm")

    op.drop_constraint(
        "ck_tech_cards_min_welders_range",
        "tech_cards",
        type_="check",
    )
    op.drop_column("tech_cards", "min_welders_count")
    op.drop_column("tech_cards", "cap_pass_materials")
    op.drop_column("tech_cards", "fill_pass_materials")
    op.drop_column("tech_cards", "root_pass_materials")
