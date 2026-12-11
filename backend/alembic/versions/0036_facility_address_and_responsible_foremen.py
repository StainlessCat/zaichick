"""Add facility address column and responsible_foremen table.

Revision ID: 0036_facility_address_and_responsible_foremen
Revises: 0035_tc_layer_electrode_diams
Create Date: 2026-12-11
"""
from __future__ import annotations

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision = "0036_facility_address_and_responsible_foremen"
down_revision = "0035_tc_layer_electrode_diams"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column(
        "facilities",
        sa.Column("address", sa.String(length=512), nullable=False, server_default=""),
    )

    op.create_table(
        "responsible_foremen",
        sa.Column("id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("full_name", sa.String(length=255), nullable=False),
        sa.Column("naks_level", sa.String(length=64), nullable=False, server_default=""),
        sa.Column("cert_number", sa.String(length=128), nullable=False, server_default=""),
        sa.Column("cert_date", sa.Date(), nullable=True),
        sa.Column(
            "record_status",
            postgresql.ENUM(
                "DRAFT",
                "VERIFIED",
                "LOCKED",
                name="record_status_enum",
                create_type=False,
            ),
            nullable=False,
            server_default="DRAFT",
        ),
        sa.Column("created_by_id", postgresql.UUID(as_uuid=True), nullable=True),
        sa.Column("version", sa.Integer(), nullable=False, server_default="1"),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.text("now()"),
        ),
        sa.Column(
            "updated_at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.text("now()"),
        ),
        sa.ForeignKeyConstraint(["created_by_id"], ["users.id"], ondelete="SET NULL"),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index(
        op.f("ix_responsible_foremen_full_name"),
        "responsible_foremen",
        ["full_name"],
        unique=False,
    )
    op.create_index(
        op.f("ix_responsible_foremen_record_status"),
        "responsible_foremen",
        ["record_status"],
        unique=False,
    )
    op.create_index(
        op.f("ix_responsible_foremen_created_by_id"),
        "responsible_foremen",
        ["created_by_id"],
        unique=False,
    )


def downgrade() -> None:
    op.drop_index(op.f("ix_responsible_foremen_created_by_id"), table_name="responsible_foremen")
    op.drop_index(op.f("ix_responsible_foremen_record_status"), table_name="responsible_foremen")
    op.drop_index(op.f("ix_responsible_foremen_full_name"), table_name="responsible_foremen")
    op.drop_table("responsible_foremen")
    op.drop_column("facilities", "address")
