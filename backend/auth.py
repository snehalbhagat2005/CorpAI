from fastapi import Depends, HTTPException, status, Response, Cookie
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from passlib.context import CryptContext
from jose import JWTError, jwt
from datetime import datetime, timedelta
import sqlite3
import hashlib

SECRET_KEY     = "CHANGE-THIS-TO-A-64-CHAR-RANDOM-STRING-IN-PRODUCTION"
ALGORITHM      = "HS256"
ACCESS_EXPIRE  = timedelta(hours=8)
REFRESH_EXPIRE = timedelta(days=7)

pwd_context = CryptContext(schemes=["bcrypt"], deprecated="auto")
bearer      = HTTPBearer()

# ── Password ─────────────────────────────────────────────────────────────────
def hash_password(plain: str) -> str:
    plain = (plain or "").strip()
    # Prototype-safe hashing path to avoid local bcrypt backend issues.
    digest = hashlib.sha256(plain.encode("utf-8")).hexdigest()
    return f"proto_sha256${digest}"

def verify_password(plain: str, hashed: str) -> bool:
    plain = (plain or "").strip()
    if (hashed or "").startswith("proto_sha256$"):
        expected = hashlib.sha256(plain.encode("utf-8")).hexdigest()
        return hashed == f"proto_sha256${expected}"
    # Backward-compatible fallback for older bcrypt hashes already in DB.
    try:
        return pwd_context.verify(plain, hashed)
    except Exception:
        return False

# ── Tokens ────────────────────────────────────────────────────────────────────
def _make_token(data: dict, expire: timedelta, token_type: str) -> str:
    payload = {**data, "exp": datetime.utcnow() + expire, "type": token_type}
    return jwt.encode(payload, SECRET_KEY, algorithm=ALGORITHM)

def create_access_token(data: dict) -> str:
    return _make_token(data, ACCESS_EXPIRE, "access")

def create_refresh_token(data: dict) -> str:
    return _make_token(data, REFRESH_EXPIRE, "refresh")

def decode_token(token: str) -> dict:
    try:
        return jwt.decode(token, SECRET_KEY, algorithms=[ALGORITHM])
    except JWTError:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Token invalid or expired",
            headers={"WWW-Authenticate": "Bearer"},
        )

# ── FastAPI Dependencies ──────────────────────────────────────────────────────
def get_current_user(creds: HTTPAuthorizationCredentials = Depends(bearer)) -> dict:
    payload = decode_token(creds.credentials)
    if payload.get("type") != "access":
        raise HTTPException(401, "Not an access token")
    return payload

def require_admin(user: dict = Depends(get_current_user)) -> dict:
    if user.get("role") != "admin":
        raise HTTPException(403, "Admin access required")
    return user

def require_manager_or_above(user: dict = Depends(get_current_user)) -> dict:
    if user.get("role") not in ("admin", "manager"):
        raise HTTPException(403, "Manager or admin access required")
    return user

# ── Cookie helpers ────────────────────────────────────────────────────────────
def set_refresh_cookie(response: Response, token: str):
    response.set_cookie(
        key="refresh_token",
        value=token,
        httponly=True,
        secure=False,       # set True in production with HTTPS
        samesite="lax",
        max_age=int(REFRESH_EXPIRE.total_seconds()),
    )

def clear_refresh_cookie(response: Response):
    response.delete_cookie("refresh_token")
