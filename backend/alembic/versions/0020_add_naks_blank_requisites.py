"""Add NAKS blank requisites to welders and welder_naks_certs.

Revision ID: 0020_add_naks_blank_requisites
Revises: 0019_naks_tech_scopes_mat_gp
Create Date: 2026-11-30
"""
from __future__ import annotations

from alembic import op
import sqlalchemy as sa

revision = "0020_add_naks_blank_requisites"
down_revision = "0019_naks_tech_scopes_mat_gp"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column(
        "welders",
        sa.Column("birth_date", sa.Date(), nullable=True),
    )
    op.add_column(
        "welders",
        sa.Column("qualification_grade", sa.String(length=64), nullable=True),
    )

    op.add_column(
        "welder_naks_certs",
        sa.Column("protocol_number", sa.String(length=128), nullable=True),
    )
    op.add_column(
        "welder_naks_certs",
        sa.Column("protocol_date", sa.Date(), nullable=True),
    )
    op.add_column(
        "welder_naks_certs",
        sa.Column("attestation_center", sa.String(length=255), nullable=True),
    )
    op.add_column(
        "welder_naks_certs",
        sa.Column("naks_check_url", sa.String(length=512), nullable=True),
    )


def downgrade() -> None:
    op.drop_column("welder_naks_certs", "naks_check_url")
    op.drop_column("welder_naks_certs", "attestation_center")
    op.drop_column("welder_naks_certs", "protocol_date")
    op.drop_column("welder_naks_certs", "protocol_number")

    op.drop_column("welders", "qualification_grade")
    op.drop_column("welders", "birth_date")
