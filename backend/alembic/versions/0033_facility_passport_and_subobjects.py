"""Add facility passport naming hierarchy, organization requisites, and SVOK subobject.

Revision ID: 0033_facility_passport_and_subobjects
Revises: 0032_ic_item_certificate_title
Create Date: 2026-12-09
"""
from __future__ import annotations

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision = "0033_facility_passport_and_subobjects"
down_revision = "0032_ic_item_certificate_title"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column(
        "facilities",
        sa.Column("full_name", sa.String(length=1024), nullable=False, server_default=""),
    )
    op.add_column(
        "facilities",
        sa.Column("project_name", sa.String(length=512), nullable=False, server_default=""),
    )
    op.add_column(
        "facilities",
        sa.Column("object_full_name", sa.String(length=512), nullable=False, server_default=""),
    )
    op.add_column(
        "facilities",
        sa.Column("sub_object_name", sa.String(length=512), nullable=False, server_default=""),
    )
    op.add_column(
        "facilities",
        sa.Column(
            "organizations",
            postgresql.JSONB(astext_type=sa.Text()),
            nullable=False,
            server_default=sa.text("'{}'::jsonb"),
        ),
    )
    op.add_column(
        "facility_rd_codes",
        sa.Column("sub_object_name", sa.String(length=512), nullable=False, server_default=""),
    )


def downgrade() -> None:
    op.drop_column("facility_rd_codes", "sub_object_name")
    op.drop_column("facilities", "organizations")
    op.drop_column("facilities", "sub_object_name")
    op.drop_column("facilities", "object_full_name")
    op.drop_column("facilities", "project_name")
    op.drop_column("facilities", "full_name")
