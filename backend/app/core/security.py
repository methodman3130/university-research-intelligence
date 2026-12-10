"""
Password hashing, JWT session tokens, password-reset tokens, and the
"who is calling this endpoint" dependency used across the API.

Deliberately plain, matching the rest of this codebase: bcrypt directly
(not passlib — passlib is unmaintained and its bcrypt backend is broken
against current bcrypt releases) and python-jose for JWTs. No refresh
tokens, no token blacklist/revocation list — see docs/AUTH.md for what's
here and what's intentionally deferred.
"""

import hashlib
import secrets
from datetime import datetime, timedelta, timezone

import bcrypt
from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from jose import JWTError, jwt

from app.core.config import settings
from app.core.database import get_db

bearer_scheme = HTTPBearer(auto_error=False)


def hash_password(plain_password: str) -> str:
    return bcrypt.hashpw(
        plain_password.encode("utf-8"),
        bcrypt.gensalt(),
    ).decode("utf-8")


def verify_password(plain_password: str, password_hash: str) -> bool:
    if not password_hash:
        return False
    return bcrypt.checkpw(
        plain_password.encode("utf-8"),
        password_hash.encode("utf-8"),
    )


def generate_reset_token() -> tuple[str, str]:
    """Return (raw_token, token_hash) for a password-reset link.

    Only the SHA-256 hash is ever stored (see password_resets in
    database.py). A raw token in that collection would itself be a
    bearer credential for the account it belongs to — anyone who could
    read the database (a backup, a misconfigured export) could use it
    directly, exactly like a leaked password. SHA-256 rather than bcrypt
    is correct here and only here: the input is 32 random bytes with no
    guessing margin, so there is nothing for a slow hash to defend
    against, and a fast hash keeps the reset lookup a single indexed
    query instead of a bcrypt comparison per stored token.
    """
    raw_token = secrets.token_urlsafe(32)
    return raw_token, hash_reset_token(raw_token)


def hash_reset_token(raw_token: str) -> str:
    return hashlib.sha256(raw_token.encode("utf-8")).hexdigest()


def create_access_token(user_id: int, email: str) -> str:
    expires_at = datetime.now(timezone.utc) + timedelta(
        minutes=settings.access_token_expire_minutes
    )
    payload = {
        "sub": str(user_id),
        "email": email,
        "exp": expires_at,
    }
    return jwt.encode(payload, settings.secret_key, algorithm=settings.jwt_algorithm)


def decode_access_token(token: str) -> dict:
    try:
        return jwt.decode(
            token,
            settings.secret_key,
            algorithms=[settings.jwt_algorithm],
        )
    except JWTError:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid or expired session token",
        )


def get_current_user(
    credentials: HTTPAuthorizationCredentials = Depends(bearer_scheme),
    db=Depends(get_db),
) -> dict:
    """FastAPI dependency: require a valid Bearer token and return the
    calling user's row. Raise 401 with no valid token, 403 if the
    account has been deactivated."""
    if credentials is None:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Not authenticated",
        )

    payload = decode_access_token(credentials.credentials)

    try:
        user_id = int(payload.get("sub"))
    except (TypeError, ValueError):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid or expired session token",
        )

    user = db.users.find_one({"_id": user_id})

    if not user:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Account no longer exists",
        )

    if not user["active"]:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Account has been deactivated",
        )

    user["id"] = user["_id"]
    return user
