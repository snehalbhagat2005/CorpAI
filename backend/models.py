from pydantic import BaseModel, field_validator
from typing import Optional, List

# ── Auth ──────────────────────────────────────────────────────────────────────
class RegisterRequest(BaseModel):
    username: str = ""
    email:    str = ""
    password: str = ""

    @field_validator("username")
    @classmethod
    def username_valid(cls, v):
        return (v or "").strip().lower()

    @field_validator("password")
    @classmethod
    def password_valid(cls, v):
        return (v or "").strip()

class LoginRequest(BaseModel):
    username: str
    password: str

class TokenResponse(BaseModel):
    access_token: str
    token_type:   str = "bearer"
    user:         dict

# ── Sessions ──────────────────────────────────────────────────────────────────
class CreateSessionRequest(BaseModel):
    title: Optional[str] = "New chat"

class RenameSessionRequest(BaseModel):
    title: str

# ── Chat ──────────────────────────────────────────────────────────────────────
class ChatRequest(BaseModel):
    message: str

    @field_validator("message")
    @classmethod
    def message_not_empty(cls, v):
        if not v.strip():
            raise ValueError("Message cannot be empty")
        return v.strip()

class FeedbackRequest(BaseModel):
    value: int  # 1 = thumbs up, -1 = thumbs down, 0 = reset

# ── Documents ────────────────────────────────────────────────────────────────
class SummariseRequest(BaseModel):
    filename: str

class CompareRequest(BaseModel):
    file1:  str
    file2:  str
    aspect: Optional[str] = "overall content and key findings"

# ── Admin ────────────────────────────────────────────────────────────────────
class UpdateRoleRequest(BaseModel):
    role: str

    @field_validator("role")
    @classmethod
    def role_valid(cls, v):
        if v not in ("admin", "manager", "employee"):
            raise ValueError("Role must be admin, manager, or employee")
        return v
