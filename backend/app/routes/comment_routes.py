"""Discussion comment routes for chapter-level conversations."""

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from ..auth import get_current_user
from ..database import get_db
from ..models import Chapter, Comment, Dissertation, User
from ..schemas import CommentCreate, CommentOut
from .notification_routes import create_notification

router = APIRouter(prefix="/comments", tags=["Comments"])


def get_role(user):
    return user.role if isinstance(user.role, str) else user.role.value


@router.get("/chapter/{chapter_id}", response_model=list[CommentOut])
async def list_comments(
    chapter_id: str,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """List all comments for a chapter."""
    result = await db.execute(
        select(Chapter)
        .where(Chapter.id == chapter_id)
        .options(selectinload(Chapter.dissertation))
    )
    chapter = result.scalar_one_or_none()
    if not chapter:
        raise HTTPException(status_code=404, detail="Chapter not found")

    # Check access
    role = get_role(user)
    if role == "student" and chapter.dissertation.student_id != user.id:
        raise HTTPException(status_code=403, detail="Access denied")
    elif role != "student" and chapter.dissertation.institution != user.institution:
        raise HTTPException(status_code=403, detail="Access denied")

    result = await db.execute(
        select(Comment)
        .where(Comment.chapter_id == chapter_id)
        .order_by(Comment.created_at)
    )
    return result.scalars().all()


@router.post("/chapter/{chapter_id}", response_model=CommentOut, status_code=201)
async def create_comment(
    chapter_id: str,
    data: CommentCreate,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Add a discussion comment to a chapter."""
    result = await db.execute(
        select(Chapter)
        .where(Chapter.id == chapter_id)
        .options(selectinload(Chapter.dissertation))
    )
    chapter = result.scalar_one_or_none()
    if not chapter:
        raise HTTPException(status_code=404, detail="Chapter not found")

    role = get_role(user)
    if role == "student" and chapter.dissertation.student_id != user.id:
        raise HTTPException(status_code=403, detail="Access denied")
    elif role != "student" and chapter.dissertation.institution != user.institution:
        raise HTTPException(status_code=403, detail="Access denied")

    comment = Comment(
        chapter_id=chapter_id,
        user_id=user.id,
        user_name=user.name,
        user_role=role,
        content=data.content,
    )
    db.add(comment)

    # Notify the other party
    if role == "student":
        # Notify the guide
        if chapter.dissertation.guide_id:
            await create_notification(
                db, chapter.dissertation.guide_id,
                f'💬 {user.name} commented on "{chapter.title}": {data.content[:80]}...',
                type="system",
                link="/guide",
            )
    else:
        # Notify the student
        await create_notification(
            db, chapter.dissertation.student_id,
            f'💬 {user.name} ({role}) commented on "{chapter.title}": {data.content[:80]}...',
            type="system",
            link="/student",
        )

    await db.commit()
    await db.refresh(comment)
    return comment
