from __future__ import annotations

import uuid
from datetime import datetime
from typing import TYPE_CHECKING

from sqlalchemy import CheckConstraint, DateTime, ForeignKey, Integer, String, Text, func
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.database import Base

if TYPE_CHECKING:
    from app.models.line import ProjectLine


class LineSpecification(Base):
    """Спецификация изделий на технологическую линию (ГОСТ 32569-2013, Форма 1), 1:1 с ProjectLine."""

    __tablename__ = "line_specifications"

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
    mounting_lead_name: Mapped[str] = mapped_column(
        String(255), nullable=False, default="", server_default=""
    )
    version: Mapped[int] = mapped_column(Integer, nullable=False, default=1, server_default="1")
    updated_by_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("users.id", ondelete="SET NULL"),
        nullable=True,
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        server_default=func.now(),
        onupdate=func.now(),
    )

    line: Mapped[ProjectLine] = relationship()
    items: Mapped[list[LineSpecificationItem]] = relationship(
        back_populates="specification",
        cascade="all, delete-orphan",
        order_by="LineSpecificationItem.sort_order",
    )


class LineSpecificationItem(Base):
    """Позиция спецификации изделий (Блок 1 — трубы, Блок 2 — детали/арматура, Блок 3 — крепёж/прокладки/опоры)."""

    __tablename__ = "line_specification_items"
    __table_args__ = (
        CheckConstraint(
            "section_no IN (1, 2, 3)",
            name="ck_line_specification_items_section_no",
        ),
    )

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), primary_key=True, default=uuid.uuid4
    )
    specification_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("line_specifications.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    section_no: Mapped[int] = mapped_column(Integer, nullable=False)
    position_number: Mapped[str] = mapped_column(
        String(32), nullable=False, default="", server_default=""
    )
    lrv_code: Mapped[str | None] = mapped_column(String(128), nullable=True)
    name: Mapped[str] = mapped_column(Text, nullable=False, default="", server_default="")
    size_text: Mapped[str] = mapped_column(
        String(128), nullable=False, default="", server_default=""
    )
    pn_text: Mapped[str] = mapped_column(
        String(128), nullable=False, default="", server_default=""
    )
    material_ntd: Mapped[str] = mapped_column(Text, nullable=False, default="", server_default="")
    quantity_text: Mapped[str] = mapped_column(
        String(128), nullable=False, default="", server_default=""
    )
    sort_order: Mapped[int] = mapped_column(Integer, nullable=False, default=0, server_default="0")

    specification: Mapped[LineSpecification] = relationship(back_populates="items")
