"""Audit log routes and helper for ThesisAtlas."""

import json
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Request
from sqlalchemy import select, func
from sqlalchemy.ext.asyncio import AsyncSession

from ..auth import get_current_user
from ..database import get_db
from ..models import AuditLog, User
from ..schemas import AuditLogOut

router = APIRouter(prefix="/audit", tags=["Audit"])


def get_role(user):
    return user.role if isinstance(user.role, str) else user.role.value


async def log_action(
    db: AsyncSession,
    user: Optional[User],
    action: str,
    target_type: Optional[str] = None,
    target_id: Optional[str] = None,
    detail: Optional[str] = None,
    ip_address: Optional[str] = None,
):
    """Helper to create an audit log entry. Call from other routes."""
    entry = AuditLog(
        user_id=user.id if user else None,
        user_name=user.name if user else None,
        user_role=get_role(user) if user else None,
        action=action,
        target_type=target_type,
        target_id=target_id,
        detail=detail,
        ip_address=ip_address,
    )
    db.add(entry)
    # Don't commit — let the caller's transaction handle it


@router.get("/logs", response_model=list[AuditLogOut])
async def list_audit_logs(
    limit: int = 50,
    offset: int = 0,
    action: Optional[str] = None,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """List audit logs (HoD only). Supports filtering by action and pagination."""
    if get_role(user) != "hod":
        raise HTTPException(status_code=403, detail="HoD access required")

    query = select(AuditLog).order_by(AuditLog.created_at.desc())

    if action:
        query = query.where(AuditLog.action == action)

    query = query.offset(offset).limit(limit)
    result = await db.execute(query)
    return result.scalars().all()


@router.get("/logs/count")
async def audit_log_count(
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Get total audit log count (HoD only)."""
    if get_role(user) != "hod":
        raise HTTPException(status_code=403, detail="HoD access required")

    result = await db.execute(select(func.count(AuditLog.id)))
    return {"count": result.scalar() or 0}


@router.get("/logs/actions")
async def list_action_types(
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Get distinct action types for filtering."""
    if get_role(user) != "hod":
        raise HTTPException(status_code=403, detail="HoD access required")

    result = await db.execute(
        select(AuditLog.action).distinct().order_by(AuditLog.action)
    )
    return {"actions": [row[0] for row in result.all()]}
