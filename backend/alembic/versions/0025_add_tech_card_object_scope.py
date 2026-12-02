"""Add facility_id and object_name scope columns to tech_cards.

Revision ID: 0025_add_tech_card_object_scope
Revises: 0024_add_incoming_control_module
Create Date: 2026-12-02
"""
from __future__ import annotations

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

revision = "0025_add_tech_card_object_scope"
down_revision = "0024_add_incoming_control_module"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column(
        "tech_cards",
        sa.Column(
            "facility_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("facilities.id", ondelete="SET NULL"),
            nullable=True,
        ),
    )
    op.add_column(
        "tech_cards",
        sa.Column("object_name", sa.String(length=255), nullable=True),
    )
    op.create_index("ix_tech_cards_facility_id", "tech_cards", ["facility_id"])
    op.create_index("ix_tech_cards_object_name", "tech_cards", ["object_name"])


def downgrade() -> None:
    op.drop_index("ix_tech_cards_object_name", table_name="tech_cards")
    op.drop_index("ix_tech_cards_facility_id", table_name="tech_cards")
    op.drop_column("tech_cards", "object_name")
    op.drop_column("tech_cards", "facility_id")
