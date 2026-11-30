"""Add welder_documents table for storing NAKS certificate & admission sheet scans.

Revision ID: 0022_add_welder_documents
Revises: 0021_add_welder_admission_sheets
Create Date: 2026-11-30
"""
from __future__ import annotations

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

revision = "0022_add_welder_documents"
down_revision = "0021_add_welder_admission_sheets"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "welder_documents",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True, nullable=False),
        sa.Column(
            "welder_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("welders.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("doc_type", sa.String(length=32), nullable=False),
        sa.Column("document_ref", sa.String(length=128), nullable=True),
        sa.Column("title", sa.String(length=255), nullable=True),
        sa.Column("original_filename", sa.String(length=255), nullable=False),
        sa.Column("mime_type", sa.String(length=128), nullable=False),
        sa.Column("file_size_bytes", sa.Integer(), nullable=False),
        sa.Column("sha256_hash", sa.String(length=64), nullable=False),
        sa.Column("file_data", sa.LargeBinary(), nullable=False),
        sa.Column("notes", sa.Text(), nullable=True),
        sa.Column(
            "uploaded_by_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("users.id", ondelete="SET NULL"),
            nullable=True,
        ),
        sa.Column("uploaded_by_name", sa.String(length=255), nullable=True),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.func.now(),
            nullable=False,
        ),
    )
    op.create_index("ix_welder_documents_welder_id", "welder_documents", ["welder_id"])
    op.create_index("ix_welder_documents_doc_type", "welder_documents", ["doc_type"])
    op.create_index("ix_welder_documents_document_ref", "welder_documents", ["document_ref"])


def downgrade() -> None:
    op.drop_index("ix_welder_documents_document_ref", table_name="welder_documents")
    op.drop_index("ix_welder_documents_doc_type", table_name="welder_documents")
    op.drop_index("ix_welder_documents_welder_id", table_name="welder_documents")
    op.drop_table("welder_documents")
