from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, Field, field_validator

from app.core.database import get_db, utcnow
from app.core.security import get_current_user, hash_password

router = APIRouter(prefix="/api/admin", tags=["admin"])


class UserUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=120)
    role: Literal["RESEARCHER", "RESEARCH_ADMIN", "SYSTEM_ADMIN"] | None = None
    active: bool | None = None


class PasswordUpdate(BaseModel):
    new_password: str = Field(min_length=8, max_length=128)

    @field_validator("new_password")
    @classmethod
    def enforce_bcrypt_byte_limit(cls, value: str) -> str:
        if len(value.encode("utf-8")) > 72:
            raise ValueError("Password must be 72 UTF-8 bytes or fewer.")
        return value


def require_system_admin(user: dict = Depends(get_current_user)) -> dict:
    if user.get("role") != "SYSTEM_ADMIN":
        raise HTTPException(status_code=403, detail="System administrator access is required.")
    return user


def _public_user(row: dict) -> dict:
    return {
        "id": row["_id"],
        "name": row.get("name", ""),
        "email": row.get("email", ""),
        "role": row.get("role", "RESEARCHER"),
        "active": bool(row.get("active", True)),
        "created_at": row.get("created_at"),
        "last_login_at": row.get("last_login_at"),
        "has_password": bool(row.get("password_hash")),
        "has_google": bool(row.get("google_sub")),
    }


@router.get("/users")
def list_users(
    q: str | None = Query(default=None, max_length=120),
    db=Depends(get_db),
    _admin: dict = Depends(require_system_admin),
):
    query: dict = {}
    if q and q.strip():
        import re
        pattern = re.escape(q.strip())
        query["$or"] = [
            {"name": {"$regex": pattern, "$options": "i"}},
            {"email": {"$regex": pattern, "$options": "i"}},
        ]
    rows = db.users.find(query).sort([("created_at", -1), ("_id", -1)]).limit(500)
    return [_public_user(row) for row in rows]


@router.patch("/users/{user_id}")
def update_user(
    user_id: int,
    payload: UserUpdate,
    db=Depends(get_db),
    admin: dict = Depends(require_system_admin),
):
    changes = payload.model_dump(exclude_unset=True)
    if not changes:
        raise HTTPException(status_code=400, detail="No user changes were provided.")

    row = db.users.find_one({"_id": user_id})
    if not row:
        raise HTTPException(status_code=404, detail="User not found.")

    if "name" in changes:
        if changes["name"] is None:
            raise HTTPException(status_code=422, detail="Name cannot be blank.")
        changes["name"] = changes["name"].strip()
        if not changes["name"]:
            raise HTTPException(status_code=422, detail="Name cannot be blank.")

    if any(changes.get(key) is None for key in ("role", "active") if key in changes):
        raise HTTPException(status_code=422, detail="Role and active status cannot be null.")

    if user_id == admin["_id"] and (
        changes.get("active") is False
        or changes.get("role", "SYSTEM_ADMIN") != "SYSTEM_ADMIN"
    ):
        raise HTTPException(status_code=400, detail="You cannot deactivate or demote your own account.")

    removes_admin = row.get("role") == "SYSTEM_ADMIN" and (
        changes.get("role", "SYSTEM_ADMIN") != "SYSTEM_ADMIN"
        or changes.get("active") is False
    )
    if removes_admin and db.users.count_documents({"role": "SYSTEM_ADMIN", "active": True}) <= 1:
        raise HTTPException(status_code=400, detail="The last active system administrator cannot be removed.")

    changes["updated_at"] = utcnow()
    db.users.update_one({"_id": user_id}, {"$set": changes})
    return _public_user(db.users.find_one({"_id": user_id}))


@router.put("/users/{user_id}/password")
def set_user_password(
    user_id: int,
    payload: PasswordUpdate,
    db=Depends(get_db),
    _admin: dict = Depends(require_system_admin),
):
    if not db.users.find_one({"_id": user_id}, {"_id": 1}):
        raise HTTPException(status_code=404, detail="User not found.")
    db.users.update_one(
        {"_id": user_id},
        {"$set": {"password_hash": hash_password(payload.new_password), "updated_at": utcnow()}},
    )
    db.password_resets.delete_many({"user_id": user_id})
    return {"status": "ok", "message": "Password updated."}


@router.delete("/users/{user_id}")
def delete_user(
    user_id: int,
    db=Depends(get_db),
    admin: dict = Depends(require_system_admin),
):
    row = db.users.find_one({"_id": user_id})
    if not row:
        raise HTTPException(status_code=404, detail="User not found.")
    if user_id == admin["_id"]:
        raise HTTPException(status_code=400, detail="You cannot delete your own account.")
    if row.get("role") == "SYSTEM_ADMIN" and db.users.count_documents({"role": "SYSTEM_ADMIN", "active": True}) <= 1:
        raise HTTPException(status_code=400, detail="The last active system administrator cannot be deleted.")

    db.password_resets.delete_many({"user_id": user_id})
    db.users.delete_one({"_id": user_id})
    return {"status": "ok", "message": "User account deleted."}
