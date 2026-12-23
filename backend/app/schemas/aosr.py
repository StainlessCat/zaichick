from __future__ import annotations

import uuid
from datetime import datetime
from typing import Any, Literal

from pydantic import BaseModel, ConfigDict, Field


class AosrActUpsert(BaseModel):
    act_number: str = Field(default="", max_length=128)
    act_date: str = Field(default="", max_length=32)
    work_mode: Literal["contractor", "subcontractor"] = "subcontractor"
    payload_json: dict[str, Any] = Field(default_factory=dict)
    version: int | None = Field(default=None, ge=1)


class AosrActOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    line_id: uuid.UUID
    act_number: str
    act_date: str
    work_mode: str
    payload_json: dict[str, Any]
    version: int
    updated_by_id: uuid.UUID | None = None
    created_at: datetime | None = None
    updated_at: datetime | None = None
