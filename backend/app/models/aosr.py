from __future__ import annotations

import uuid
from datetime import datetime
from typing import Any

from sqlalchemy import DateTime, ForeignKey, Integer, String, func
from sqlalchemy.dialects.postgresql import JSONB, UUID
from sqlalchemy.orm import Mapped, mapped_column

from app.core.database import Base


class AosrAct(Base):
    """Hidden Work Inspection Act (АОСР — Приказ Минстроя РФ № 344/пр, Приложение № 3) per pipeline line."""

    __tablename__ = "aosr_acts"

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), primary_key=True, default=uuid.uuid4
    )
    line_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("project_lines.id", ondelete="CASCADE"),
        nullable=False,
        unique=True,
        index=True,
    )
    act_number: Mapped[str] = mapped_column(String(128), nullable=False, default="")
    act_date: Mapped[str] = mapped_column(String(32), nullable=False, default="")
    work_mode: Mapped[str] = mapped_column(
        String(32), nullable=False, default="subcontractor"
    )
    payload_json: Mapped[dict[str, Any]] = mapped_column(
        JSONB, nullable=False, default=dict
    )
    version: Mapped[int] = mapped_column(Integer, nullable=False, default=1)
    updated_by_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("users.id", ondelete="SET NULL"),
        nullable=True,
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )
