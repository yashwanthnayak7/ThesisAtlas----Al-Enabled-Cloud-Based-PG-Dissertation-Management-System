"""Authentication routes — register, login, me, profile update."""

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from ..auth import (
    create_access_token,
    get_current_user,
    hash_password,
    verify_password,
)
from ..database import get_db
from ..models import User
from ..redis_client import cache_user_session, invalidate_session
from ..schemas import ProfileUpdate, Token, UserLogin, UserOut, UserRegister
from .audit_routes import log_action

router = APIRouter(prefix="/auth", tags=["Authentication"])


def get_role_str(user):
    return user.role if isinstance(user.role, str) else user.role.value


@router.post("/register", response_model=UserOut, status_code=201)
async def register(data: UserRegister, db: AsyncSession = Depends(get_db)):
    """Register a new user (student, guide, or hod)."""
    existing = await db.execute(select(User).where(User.email == data.email))
    if existing.scalar_one_or_none():
        raise HTTPException(status_code=400, detail="Email already registered")

    user = User(
        name=data.name,
        email=data.email,
        password_hash=hash_password(data.password),
        role=data.role.value if hasattr(data.role, 'value') else data.role,
        institution=data.institution,
    )
    db.add(user)
    await db.commit()
    await db.refresh(user)

    await log_action(db, user, "user_registered", "user", str(user.id),
                     f'New {user.role} registered: {user.name} at {user.institution}')
    await db.commit()

    return user


@router.post("/login", response_model=Token)
async def login(data: UserLogin, db: AsyncSession = Depends(get_db)):
    """Authenticate and return a JWT token."""
    result = await db.execute(select(User).where(User.email == data.email))
    user = result.scalar_one_or_none()

    if not user or not verify_password(data.password, user.password_hash):
        raise HTTPException(status_code=401, detail="Invalid email or password")

    role_str = get_role_str(user)
    token = create_access_token({"sub": str(user.id), "role": role_str})

    await cache_user_session(str(user.id), {
        "id": str(user.id),
        "name": user.name,
        "email": user.email,
        "role": role_str,
        "institution": user.institution,
    })

    await log_action(db, user, "user_login", "user", str(user.id),
                     f'{user.name} logged in as {role_str}')
    await db.commit()

    return {"access_token": token}


@router.get("/me", response_model=UserOut)
async def me(user: User = Depends(get_current_user)):
    """Return the currently authenticated user."""
    return user


@router.put("/profile", response_model=UserOut)
async def update_profile(
    data: ProfileUpdate,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Update user profile fields."""
    # Re-fetch from DB since cached user might not be bound to session
    result = await db.execute(select(User).where(User.id == user.id))
    db_user = result.scalar_one_or_none()
    if not db_user:
        raise HTTPException(status_code=404, detail="User not found")

    if data.name is not None:
        db_user.name = data.name
    if data.institution is not None:
        db_user.institution = data.institution

    await db.commit()
    await db.refresh(db_user)

    # Invalidate Redis cache so next request gets fresh data
    await invalidate_session(str(db_user.id))

    return db_user
