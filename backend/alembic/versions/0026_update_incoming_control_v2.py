"""Extend incoming control acts/items for v2 workflow and add responsible persons catalog.

Revision ID: 0026_update_incoming_control_v2
Revises: 0025_add_tech_card_object_scope
Create Date: 2026-12-03
"""
from __future__ import annotations

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

revision = "0026_update_incoming_control_v2"
down_revision = "0025_add_tech_card_object_scope"
branch_labels = None
depends_on = None


def upgrade() -> None:
    # 1. Extend incoming_control_acts with RD code, header requisites, and structured supporting docs
    op.add_column(
        "incoming_control_acts",
        sa.Column("rd_code", sa.String(length=255), nullable=True),
    )
    op.add_column(
        "incoming_control_acts",
        sa.Column("org_trust", sa.String(length=512), nullable=True),
    )
    op.add_column(
        "incoming_control_acts",
        sa.Column("org_smu", sa.String(length=512), nullable=True),
    )
    op.add_column(
        "incoming_control_acts",
        sa.Column("org_site", sa.String(length=512), nullable=True),
    )
    op.add_column(
        "incoming_control_acts",
        sa.Column("construction_project", sa.String(length=512), nullable=True),
    )
    op.add_column(
        "incoming_control_acts",
        sa.Column("construction_object", sa.String(length=512), nullable=True),
    )
    op.add_column(
        "incoming_control_acts",
        sa.Column(
            "supporting_docs",
            postgresql.JSONB(astext_type=sa.Text()),
            nullable=False,
            server_default=sa.text("'[]'::jsonb"),
        ),
    )
    op.create_index("ix_ic_acts_rd_code", "incoming_control_acts", ["rd_code"])

    # 2. Extend incoming_control_act_items with geometry and optional second manufacturing NTD
    op.add_column(
        "incoming_control_act_items",
        sa.Column("geometry", sa.String(length=255), nullable=True),
    )
    op.add_column(
        "incoming_control_act_items",
        sa.Column("manufacturing_ntd_2", sa.String(length=255), nullable=True),
    )

    # 3. Create responsible persons catalog table (scoped per facility)
    op.create_table(
        "incoming_control_responsible_persons",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True, nullable=False),
        sa.Column(
            "facility_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("facilities.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("organization", sa.String(length=255), nullable=False),
        sa.Column("position", sa.String(length=255), nullable=False),
        sa.Column("full_name", sa.String(length=255), nullable=False),
        sa.Column("role_label", sa.String(length=128), nullable=False, server_default=""),
        sa.Column(
            "created_by_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("users.id", ondelete="SET NULL"),
            nullable=True,
        ),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.func.now(),
        ),
        sa.Column(
            "updated_at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.func.now(),
        ),
    )
    op.create_index(
        "ix_ic_resp_persons_facility_id",
        "incoming_control_responsible_persons",
        ["facility_id"],
    )


def downgrade() -> None:
    op.drop_index(
        "ix_ic_resp_persons_facility_id",
        table_name="incoming_control_responsible_persons",
    )
    op.drop_table("incoming_control_responsible_persons")

    op.drop_column("incoming_control_act_items", "manufacturing_ntd_2")
    op.drop_column("incoming_control_act_items", "geometry")

    op.drop_index("ix_ic_acts_rd_code", table_name="incoming_control_acts")
    op.drop_column("incoming_control_acts", "supporting_docs")
    op.drop_column("incoming_control_acts", "construction_object")
    op.drop_column("incoming_control_acts", "construction_project")
    op.drop_column("incoming_control_acts", "org_site")
    op.drop_column("incoming_control_acts", "org_smu")
    op.drop_column("incoming_control_acts", "org_trust")
    op.drop_column("incoming_control_acts", "rd_code")
