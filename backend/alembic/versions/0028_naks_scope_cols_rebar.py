"""Add scope_columns, rebar fields, and blank/protocol requisites to welder_naks_certs.

Revision ID: 0028_naks_scope_cols_rebar
Revises: 0027_tc_layers_welders_mat_dims
Create Date: 2026-12-04
"""
from __future__ import annotations

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

revision = "0028_naks_scope_cols_rebar"
down_revision = "0027_tc_layers_welders_mat_dims"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column(
        "welder_naks_certs",
        sa.Column("scope_columns", postgresql.JSONB(astext_type=sa.Text()), nullable=True),
    )
    op.add_column(
        "welder_naks_certs",
        sa.Column("welding_materials_text", sa.Text(), nullable=True),
    )
    op.add_column(
        "welder_naks_certs",
        sa.Column("rod_axis_positions", postgresql.ARRAY(sa.String(length=16)), nullable=True),
    )
    op.add_column(
        "welder_naks_certs",
        sa.Column("rebar_joint_types", postgresql.ARRAY(sa.String(length=32)), nullable=True),
    )
    op.add_column(
        "welder_naks_certs",
        sa.Column("attestation_compliance_number", sa.String(length=128), nullable=True),
    )
    op.add_column(
        "welder_naks_certs",
        sa.Column("attestation_compliance_expiry_date", sa.Date(), nullable=True),
    )
    op.add_column(
        "welder_naks_certs",
        sa.Column("protocol_kind", sa.String(length=64), nullable=True),
    )
    op.add_column(
        "welder_naks_certs",
        sa.Column("attestation_place", sa.String(length=255), nullable=True),
    )
    op.add_column(
        "welder_naks_certs",
        sa.Column("special_prep_cert", sa.String(length=255), nullable=True),
    )


def downgrade() -> None:
    op.drop_column("welder_naks_certs", "special_prep_cert")
    op.drop_column("welder_naks_certs", "attestation_place")
    op.drop_column("welder_naks_certs", "protocol_kind")
    op.drop_column("welder_naks_certs", "attestation_compliance_expiry_date")
    op.drop_column("welder_naks_certs", "attestation_compliance_number")
    op.drop_column("welder_naks_certs", "rebar_joint_types")
    op.drop_column("welder_naks_certs", "rod_axis_positions")
    op.drop_column("welder_naks_certs", "welding_materials_text")
    op.drop_column("welder_naks_certs", "scope_columns")
