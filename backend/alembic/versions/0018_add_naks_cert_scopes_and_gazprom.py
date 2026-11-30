"""Add structured NAKS scope columns (Gazprom flag, OPO groups, per-steel-group bounds, 6-month work confirmation).

Revision ID: 0018_add_naks_cert_scopes_and_gazprom
Revises: 0017_add_site_weather_daily
Create Date: 2026-11-30 09:10:00.000000
"""

from __future__ import annotations

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects.postgresql import JSONB

revision = "0018_add_naks_cert_scopes_and_gazprom"
down_revision = "0017_add_site_weather_daily"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column(
        "welders",
        sa.Column("last_work_confirmation_date", sa.Date(), nullable=True),
    )
    op.add_column(
        "welder_naks_certs",
        sa.Column(
            "is_gazprom_attested",
            sa.Boolean(),
            nullable=False,
            server_default=sa.text("false"),
        ),
    )
    op.add_column(
        "welder_naks_certs",
        sa.Column("opo_groups", JSONB(), nullable=True),
    )
    op.add_column(
        "welder_naks_certs",
        sa.Column("material_scopes", JSONB(), nullable=True),
    )
    op.add_column(
        "welder_naks_certs",
        sa.Column("last_work_confirmation_date", sa.Date(), nullable=True),
    )


def downgrade() -> None:
    op.drop_column("welder_naks_certs", "last_work_confirmation_date")
    op.drop_column("welder_naks_certs", "material_scopes")
    op.drop_column("welder_naks_certs", "opo_groups")
    op.drop_column("welder_naks_certs", "is_gazprom_attested")
    op.drop_column("welders", "last_work_confirmation_date")
