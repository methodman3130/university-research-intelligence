import logging
from datetime import timedelta

from fastapi import APIRouter, Depends, HTTPException
from google.auth.transport import requests as google_requests
from google.oauth2 import id_token as google_id_token
from pydantic import BaseModel, EmailStr

from app.core.config import settings
from app.core.database import get_db, next_id, utcnow
from app.core.security import (
    create_access_token,
    generate_reset_token,
    get_current_user,
    hash_password,
    hash_reset_token,
    verify_password,
)
from app.services.mail_service import send_password_reset_email

router = APIRouter(prefix="/api/auth")
logger = logging.getLogger(__name__)

# How long a password-reset link stays valid. Short enough that a link
# sitting unread in an inbox for days isn't still a live credential;
# long enough that someone doesn't have to race their own email client.
RESET_TOKEN_TTL_MINUTES = 30


class RegisterPayload(BaseModel):
    name: str
    email: EmailStr
    password: str


class LoginPayload(BaseModel):
    email: EmailStr
    password: str


class ForgotPasswordPayload(BaseModel):
    email: EmailStr


class ResetPasswordPayload(BaseModel):
    token: str
    new_password: str


class GooglePayload(BaseModel):
    # The ID token (a signed JWT) returned by Google Identity Services'
    # Sign In With Google button on the frontend. This is NOT an OAuth
    # authorization code — nothing here ever needs a client secret.
    credential: str


def _user_public(user: dict) -> dict:
    return {
        "id": user["_id"],
        "name": user["name"],
        "email": user["email"],
        "role": user["role"],
        "has_password": bool(user.get("password_hash")),
        "has_google": bool(user.get("google_sub")),
    }


def _issue_and_touch(db, user_row: dict) -> dict:
    db.users.update_one(
        {"_id": user_row["_id"]},
        {"$set": {"last_login_at": utcnow()}},
    )
    token = create_access_token(user_row["_id"], user_row["email"])
    return {
        "access_token": token,
        "token_type": "bearer",
        "user": _user_public(user_row),
    }


@router.post("/register")
def register(payload: RegisterPayload, db=Depends(get_db)):
    if len(payload.password) < 8:
        raise HTTPException(
            status_code=400,
            detail="Password must be at least 8 characters.",
        )

    existing = db.users.find_one({"email": payload.email})

    if existing:
        if existing.get("password_hash"):
            raise HTTPException(
                status_code=409,
                detail="An account with this email already exists.",
            )
        # Account exists from a prior Google sign-in with no password
        # yet — link a password onto it instead of erroring, so the
        # same person can sign in either way going forward.
        new_hash = hash_password(payload.password)
        new_name = payload.name or existing["name"]
        db.users.update_one(
            {"_id": existing["_id"]},
            {"$set": {"password_hash": new_hash, "name": new_name}},
        )
        existing["password_hash"] = new_hash
        existing["name"] = new_name
        return _issue_and_touch(db, existing)

    user_row = {
        "_id": next_id("users"),
        "name": payload.name,
        "email": payload.email,
        "password_hash": hash_password(payload.password),
        "google_sub": None,
        "role": "RESEARCHER",
        "active": True,
        "last_login_at": None,
        "created_at": utcnow(),
    }
    db.users.insert_one(user_row)

    return _issue_and_touch(db, user_row)


@router.post("/login")
def login(payload: LoginPayload, db=Depends(get_db)):
    user = db.users.find_one({"email": payload.email})

    if not user or not verify_password(payload.password, user.get("password_hash")):
        raise HTTPException(status_code=401, detail="Incorrect email or password.")

    if not user["active"]:
        raise HTTPException(status_code=403, detail="Account has been deactivated.")

    return _issue_and_touch(db, user)


@router.post("/password/forgot")
def forgot_password(payload: ForgotPasswordPayload, db=Depends(get_db)):
    # Same reply whether or not the address is registered — anything
    # that differed (an error for unknown emails, a different message)
    # would let a caller enumerate which emails have accounts here.
    generic_response = {
        "status": "ok",
        "message": "If an account exists for that email, a reset link has been sent to it.",
    }

    user = db.users.find_one({"email": payload.email})
    if not user or not user.get("active", True):
        return generic_response

    raw_token, token_hash = generate_reset_token()
    db.password_resets.insert_one(
        {
            "_id": next_id("password_resets"),
            "user_id": user["_id"],
            "token_hash": token_hash,
            "expires_at": utcnow() + timedelta(minutes=RESET_TOKEN_TTL_MINUTES),
            "used_at": None,
            "created_at": utcnow(),
        }
    )

    reset_link = f"{settings.web_base_url.rstrip('/')}/reset-password?token={raw_token}"
    sent = send_password_reset_email(user["email"], reset_link)

    if not sent:
        if settings.app_env == "production":
            # No RESEND_API_KEY configured in production: don't hand the
            # live token back to whoever called this endpoint — that
            # would turn "forgot password" into "anyone who knows an
            # address can take over that account," no inbox access
            # required. Log it server-side instead, so an administrator
            # with deploy-log access can relay it — strictly better than
            # the previous "edit the database by hand" path, and safe by
            # default until email is actually configured (see
            # docs/AUTH.md).
            logger.warning(
                "RESEND_API_KEY not configured — password reset link for %s: %s",
                user["email"],
                reset_link,
            )
        else:
            # Local/dev convenience only: no email account to stand up
            # just to exercise this flow.
            generic_response["dev_reset_link"] = reset_link

    return generic_response


@router.post("/password/reset")
def reset_password(payload: ResetPasswordPayload, db=Depends(get_db)):
    if len(payload.new_password) < 8:
        raise HTTPException(
            status_code=400,
            detail="Password must be at least 8 characters.",
        )

    token_hash = hash_reset_token(payload.token)
    record = db.password_resets.find_one({"token_hash": token_hash})

    if not record or record.get("used_at") or record["expires_at"] < utcnow():
        raise HTTPException(
            status_code=400,
            detail="This reset link is invalid or has expired. Request a new one.",
        )

    db.users.update_one(
        {"_id": record["user_id"]},
        {"$set": {"password_hash": hash_password(payload.new_password)}},
    )
    # Marked used rather than deleted — a used row still blocks replay
    # even if a clock skew ever left it inside its TTL window.
    db.password_resets.update_one(
        {"_id": record["_id"]},
        {"$set": {"used_at": utcnow()}},
    )

    return {"status": "ok", "message": "Password updated. You can now sign in."}


@router.post("/google")
def google_login(payload: GooglePayload, db=Depends(get_db)):
    if not settings.google_client_id:
        raise HTTPException(
            status_code=501,
            detail=(
                "Google sign-in is not configured on this server — "
                "set GOOGLE_CLIENT_ID in backend/.env. See docs/AUTH.md."
            ),
        )

    try:
        claims = google_id_token.verify_oauth2_token(
            payload.credential,
            google_requests.Request(),
            settings.google_client_id,
        )
    except ValueError:
        raise HTTPException(status_code=401, detail="Invalid Google credential.")

    if not claims.get("email_verified", False):
        raise HTTPException(
            status_code=401,
            detail="Google account email is not verified.",
        )

    email = claims["email"]
    google_sub = claims["sub"]
    name = claims.get("name") or email.split("@")[0]

    user = db.users.find_one({"$or": [{"email": email}, {"google_sub": google_sub}]})

    if user:
        if not user.get("google_sub"):
            db.users.update_one({"_id": user["_id"]}, {"$set": {"google_sub": google_sub}})
            user["google_sub"] = google_sub
        if not user["active"]:
            raise HTTPException(
                status_code=403, detail="Account has been deactivated."
            )
    else:
        user = {
            "_id": next_id("users"),
            "name": name,
            "email": email,
            "password_hash": None,
            "google_sub": google_sub,
            "role": "RESEARCHER",
            "active": True,
            "last_login_at": None,
            "created_at": utcnow(),
        }
        db.users.insert_one(user)

    return _issue_and_touch(db, user)


@router.get("/me")
def me(current_user: dict = Depends(get_current_user)):
    return _user_public(current_user)


@router.post("/logout")
def logout():
    # JWTs here are stateless and short-lived (see
    # ACCESS_TOKEN_EXPIRE_MINUTES) — there's no server-side session to
    # tear down. The frontend deletes its stored token; this endpoint
    # exists so the frontend has one consistent call to make and so a
    # future token-blacklist can be added here without changing the
    # frontend contract.
    return {"status": "logged_out"}
