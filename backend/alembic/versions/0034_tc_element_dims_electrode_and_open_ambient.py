"""Add Element 1/2 dimensions, electrode diameter range, and open-lower-bound ambient_min_c.

Revision ID: 0034_tc_element_dims_electrode_and_open_ambient
Revises: 0033_facility_passport_and_subobjects
Create Date: 2026-12-09
"""
from __future__ import annotations

import sqlalchemy as sa
from alembic import op

revision = "0034_tc_element_dims_electrode_and_open_ambient"
down_revision = "0033_facility_passport_and_subobjects"
branch_labels = None
depends_on = None


def upgrade() -> None:
    # 1. Per-element dimensions and electrode diameter range on tech_cards
    op.add_column("tech_cards", sa.Column("elem1_min_diameter_mm", sa.Float(), nullable=True))
    op.add_column("tech_cards", sa.Column("elem1_max_diameter_mm", sa.Float(), nullable=True))
    op.add_column("tech_cards", sa.Column("elem1_min_wall_thickness_mm", sa.Float(), nullable=True))
    op.add_column("tech_cards", sa.Column("elem1_max_wall_thickness_mm", sa.Float(), nullable=True))
    op.add_column("tech_cards", sa.Column("elem2_min_diameter_mm", sa.Float(), nullable=True))
    op.add_column("tech_cards", sa.Column("elem2_max_diameter_mm", sa.Float(), nullable=True))
    op.add_column("tech_cards", sa.Column("elem2_min_wall_thickness_mm", sa.Float(), nullable=True))
    op.add_column("tech_cards", sa.Column("elem2_max_wall_thickness_mm", sa.Float(), nullable=True))
    op.add_column("tech_cards", sa.Column("min_electrode_diameter_mm", sa.Float(), nullable=True))
    op.add_column("tech_cards", sa.Column("max_electrode_diameter_mm", sa.Float(), nullable=True))

    # 2. Nullable ambient_min_c for open lower bound (e.g. <= -30 C)
    op.drop_constraint(
        "ck_tech_card_preheat_rules_ambient_range_valid",
        "tech_card_preheat_rules",
        type_="check",
    )
    op.alter_column(
        "tech_card_preheat_rules",
        "ambient_min_c",
        existing_type=sa.Float(),
        nullable=True,
    )
    op.create_check_constraint(
        "ck_tech_card_preheat_rules_ambient_range_valid",
        "tech_card_preheat_rules",
        "ambient_min_c IS NULL OR ambient_max_c >= ambient_min_c",
    )


def downgrade() -> None:
    op.drop_constraint(
        "ck_tech_card_preheat_rules_ambient_range_valid",
        "tech_card_preheat_rules",
        type_="check",
    )
    op.execute(
        "UPDATE tech_card_preheat_rules SET ambient_min_c = -60.0 WHERE ambient_min_c IS NULL"
    )
    op.alter_column(
        "tech_card_preheat_rules",
        "ambient_min_c",
        existing_type=sa.Float(),
        nullable=False,
    )
    op.create_check_constraint(
        "ck_tech_card_preheat_rules_ambient_range_valid",
        "tech_card_preheat_rules",
        "ambient_max_c >= ambient_min_c",
    )

    op.drop_column("tech_cards", "max_electrode_diameter_mm")
    op.drop_column("tech_cards", "min_electrode_diameter_mm")
    op.drop_column("tech_cards", "elem2_max_wall_thickness_mm")
    op.drop_column("tech_cards", "elem2_min_wall_thickness_mm")
    op.drop_column("tech_cards", "elem2_max_diameter_mm")
    op.drop_column("tech_cards", "elem2_min_diameter_mm")
    op.drop_column("tech_cards", "elem1_max_wall_thickness_mm")
    op.drop_column("tech_cards", "elem1_min_wall_thickness_mm")
    op.drop_column("tech_cards", "elem1_max_diameter_mm")
    op.drop_column("tech_cards", "elem1_min_diameter_mm")
