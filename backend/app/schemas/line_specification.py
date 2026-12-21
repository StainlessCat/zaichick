from __future__ import annotations

import uuid
from datetime import datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field


class LineSpecificationItemIn(BaseModel):
    section_no: Literal[1, 2, 3]
    position_number: str = Field(default="", max_length=32)
    lrv_code: str | None = Field(default=None, max_length=128)
    name: str = Field(default="")
    size_text: str = Field(default="", max_length=128)
    pn_text: str = Field(default="", max_length=128)
    material_ntd: str = Field(default="")
    quantity_text: str = Field(default="", max_length=128)
    sort_order: int = Field(default=0, ge=0)


class LineSpecificationItemOut(LineSpecificationItemIn):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    specification_id: uuid.UUID


class LineSpecificationUpsert(BaseModel):
    version: int | None = Field(default=None, ge=1)
    mounting_lead_name: str = Field(default="", max_length=255)
    items: list[LineSpecificationItemIn] = Field(default_factory=list)


class LineSpecificationOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    line_id: uuid.UUID
    mounting_lead_name: str
    version: int
    updated_by_id: uuid.UUID | None = None
    created_at: datetime
    updated_at: datetime
    items: list[LineSpecificationItemOut] = Field(default_factory=list)
