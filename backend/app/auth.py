"""JWT authentication utilities."""

from datetime import datetime, timedelta, timezone
from typing import Optional

import bcrypt
from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from jose import JWTError, jwt
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from .config import settings
from .database import get_db
from .models import User
from .redis_client import cache_user_session, get_cached_session

bearer_scheme = HTTPBearer()


def hash_password(password: str) -> str:
    return bcrypt.hashpw(password.encode("utf-8"), bcrypt.gensalt()).decode("utf-8")


def verify_password(plain: str, hashed: str) -> bool:
    return bcrypt.checkpw(plain.encode("utf-8"), hashed.encode("utf-8"))


def create_access_token(data: dict, expires_delta: Optional[timedelta] = None) -> str:
    to_encode = data.copy()
    expire = datetime.now(timezone.utc) + (expires_delta or timedelta(minutes=settings.ACCESS_TOKEN_EXPIRE_MINUTES))
    to_encode.update({"exp": expire})
    return jwt.encode(to_encode, settings.SECRET_KEY, algorithm=settings.ALGORITHM)


async def get_current_user(
    credentials: HTTPAuthorizationCredentials = Depends(bearer_scheme),
    db: AsyncSession = Depends(get_db),
) -> User:
    """Decode JWT, check Redis cache, or fall back to DB lookup."""
    token = credentials.credentials
    credentials_exception = HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="Invalid or expired token",
        headers={"WWW-Authenticate": "Bearer"},
    )
    try:
        payload = jwt.decode(token, settings.SECRET_KEY, algorithms=[settings.ALGORITHM])
        user_id: str = payload.get("sub")
        if user_id is None:
            raise credentials_exception
    except JWTError:
        raise credentials_exception

    # Try Redis cache first
    cached = await get_cached_session(user_id)
    if cached:
        user = User(
            id=cached["id"],
            name=cached["name"],
            email=cached["email"],
            role=cached["role"],
            institution=cached["institution"],
        )
        return user

    # Fallback to DB
    result = await db.execute(select(User).where(User.id == user_id))
    user = result.scalar_one_or_none()
    if user is None:
        raise credentials_exception

    # Cache session
    await cache_user_session(user_id, {
        "id": str(user.id),
        "name": user.name,
        "email": user.email,
        "role": user.role if isinstance(user.role, str) else user.role.value,
        "institution": user.institution,
    })

    return user


def require_role(*roles):
    """Dependency factory that restricts access to specific roles."""
    async def checker(user: User = Depends(get_current_user)):
        user_role = user.role if isinstance(user.role, str) else user.role.value
        role_values = [r.value if hasattr(r, 'value') else r for r in roles]
        if user_role not in role_values:
            raise HTTPException(status_code=403, detail="Insufficient permissions")
        return user
    return checker
