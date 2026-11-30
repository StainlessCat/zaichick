"""Add NAKS technological scope fields (seams, details, roots, positions, coatings) and Gazprom material registry fields.

Revision ID: 0019_naks_tech_scopes_mat_gp
Revises: 0018_add_naks_cert_scopes_and_gazprom
Create Date: 2026-11-30
"""
from __future__ import annotations

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

revision = "0019_naks_tech_scopes_mat_gp"
down_revision = "0018_add_naks_cert_scopes_and_gazprom"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column(
        "welder_naks_certs",
        sa.Column("seam_types", postgresql.ARRAY(sa.String(length=16)), nullable=True),
    )
    op.add_column(
        "welder_naks_certs",
        sa.Column("detail_types", postgresql.ARRAY(sa.String(length=16)), nullable=True),
    )
    op.add_column(
        "welder_naks_certs",
        sa.Column("joint_root_types", postgresql.ARRAY(sa.String(length=32)), nullable=True),
    )
    op.add_column(
        "welder_naks_certs",
        sa.Column("welding_positions", postgresql.ARRAY(sa.String(length=16)), nullable=True),
    )
    op.add_column(
        "welder_naks_certs",
        sa.Column("electrode_coating_types", postgresql.ARRAY(sa.String(length=16)), nullable=True),
    )

    op.add_column(
        "welding_materials",
        sa.Column("electrode_coating_type", sa.String(length=16), nullable=True),
    )
    op.add_column(
        "welding_materials",
        sa.Column(
            "is_gazprom_approved",
            sa.Boolean(),
            nullable=False,
            server_default=sa.false(),
        ),
    )
    op.add_column(
        "welding_materials",
        sa.Column("gazprom_registry_number", sa.String(length=128), nullable=True),
    )


def downgrade() -> None:
    op.drop_column("welding_materials", "gazprom_registry_number")
    op.drop_column("welding_materials", "is_gazprom_approved")
    op.drop_column("welding_materials", "electrode_coating_type")

    op.drop_column("welder_naks_certs", "electrode_coating_types")
    op.drop_column("welder_naks_certs", "welding_positions")
    op.drop_column("welder_naks_certs", "joint_root_types")
    op.drop_column("welder_naks_certs", "detail_types")
    op.drop_column("welder_naks_certs", "seam_types")
