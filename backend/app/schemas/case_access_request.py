from datetime import datetime
from typing import Literal

from pydantic import BaseModel, Field, field_validator


class CaseAccessRequestCreate(BaseModel):
    reason: str = Field(..., min_length=1, max_length=500)

    @field_validator("reason")
    @classmethod
    def strip_reason(cls, value: str) -> str:
        value = value.strip()
        if not value:
            raise ValueError("A reason for requesting access is required.")
        return value


class CaseAccessDecision(BaseModel):
    decision: Literal["APPROVED", "REJECTED"]
    response: str = Field(..., min_length=1, max_length=500)

    @field_validator("response")
    @classmethod
    def strip_response(cls, value: str) -> str:
        value = value.strip()
        if not value:
            raise ValueError("An admin response is required.")
        return value


class CaseAccessRequestResponse(BaseModel):
    id: int
    case_id: int
    case_number: str
    case_name: str
    user_id: int
    username: str
    email: str
    reason: str
    status: Literal["PENDING", "APPROVED", "REJECTED"]
    requested_at: datetime
    reviewed_by: int | None = None
    reviewer_username: str | None = None
    admin_response: str | None = None
    responded_at: datetime | None = None


class CaseAccessStatusResponse(BaseModel):
    has_access: bool
    request: CaseAccessRequestResponse | None = None
