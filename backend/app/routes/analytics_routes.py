"""Analytics routes for HoD dashboard."""

from fastapi import APIRouter, Depends
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from ..auth import get_current_user, require_role
from ..database import get_db
from ..models import Chapter, ChapterStatus, Dissertation, User
from ..redis_client import cache_analytics, get_cached_analytics
from ..schemas import AnalyticsOut, InstitutionStats, StageCount

router = APIRouter(prefix="/analytics", tags=["Analytics"])


def get_role(user):
    return user.role if isinstance(user.role, str) else user.role.value


@router.get("/institution", response_model=AnalyticsOut)
async def institution_analytics(
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Get analytics for the current user's institution."""
    cache_key = f"inst:{user.institution}"
    cached = await get_cached_analytics(cache_key)
    if cached:
        return AnalyticsOut(**cached)

    student_count_result = await db.execute(
        select(func.count(func.distinct(Dissertation.student_id)))
        .where(Dissertation.institution == user.institution)
    )
    total_students = student_count_result.scalar() or 0

    chapters_query = (
        select(Chapter)
        .join(Dissertation)
        .where(Dissertation.institution == user.institution)
    )
    chapters_result = await db.execute(chapters_query)
    chapters = chapters_result.scalars().all()

    total_chapters = len(chapters)
    approved = sum(1 for c in chapters if c.status == ChapterStatus.APPROVED.value)
    awaiting = sum(1 for c in chapters if c.status in (ChapterStatus.SUBMITTED.value, ChapterStatus.UNDER_REVIEW.value))
    revision = sum(1 for c in chapters if c.status == ChapterStatus.REVISION_NEEDED.value)

    stage_counts = [
        StageCount(stage=s.value, count=sum(1 for c in chapters if c.status == s.value))
        for s in ChapterStatus
    ]

    result = AnalyticsOut(
        total_students=total_students,
        total_chapters=total_chapters,
        approved_chapters=approved,
        awaiting_review=awaiting,
        revision_requested=revision,
        stage_counts=stage_counts,
    )

    await cache_analytics(cache_key, result.model_dump())
    return result


@router.get("/all", response_model=AnalyticsOut)
async def all_analytics(
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Get cross-institution analytics (HoD only)."""
    if get_role(user) != "hod":
        from fastapi import HTTPException
        raise HTTPException(status_code=403, detail="HoD access required")

    cache_key = "global"
    cached = await get_cached_analytics(cache_key)
    if cached:
        return AnalyticsOut(**cached)

    chapters_result = await db.execute(select(Chapter).join(Dissertation))
    chapters = chapters_result.scalars().all()

    diss_result = await db.execute(select(Dissertation))
    all_diss = diss_result.scalars().all()

    inst_map: dict = {}
    for d in all_diss:
        if d.institution not in inst_map:
            inst_map[d.institution] = {"students": set(), "approved": 0, "total": 0}
        inst_map[d.institution]["students"].add(str(d.student_id))

    for c in chapters:
        diss = next((d for d in all_diss if d.id == c.dissertation_id), None)
        if diss:
            inst_map.setdefault(diss.institution, {"students": set(), "approved": 0, "total": 0})
            inst_map[diss.institution]["total"] += 1
            if c.status == ChapterStatus.APPROVED.value:
                inst_map[diss.institution]["approved"] += 1

    institution_stats = [
        InstitutionStats(
            institution=inst,
            total_students=len(data["students"]),
            approved_chapters=data["approved"],
            total_chapters=data["total"],
            avg_approved_per_student=round(data["approved"] / max(len(data["students"]), 1), 1),
        )
        for inst, data in inst_map.items()
    ]

    total_chapters = len(chapters)
    approved = sum(1 for c in chapters if c.status == ChapterStatus.APPROVED.value)

    result = AnalyticsOut(
        total_students=len(set(str(d.student_id) for d in all_diss)),
        total_chapters=total_chapters,
        approved_chapters=approved,
        awaiting_review=sum(1 for c in chapters if c.status in (ChapterStatus.SUBMITTED.value, ChapterStatus.UNDER_REVIEW.value)),
        revision_requested=sum(1 for c in chapters if c.status == ChapterStatus.REVISION_NEEDED.value),
        stage_counts=[
            StageCount(stage=s.value, count=sum(1 for c in chapters if c.status == s.value))
            for s in ChapterStatus
        ],
        institution_stats=institution_stats,
    )

    await cache_analytics(cache_key, result.model_dump())
    return result


# ─── Public institution explorer endpoints (no auth required) ────────

@router.get("/institutions", response_model=list)
async def list_institutions(
    q: str = "",
    db: AsyncSession = Depends(get_db),
):
    """List all institutions (public, for the institution explorer). Optionally filter by query."""
    from ..schemas import InstitutionListItem

    query = select(
        Dissertation.institution,
        func.count(func.distinct(Dissertation.student_id)).label("student_count"),
        func.count(Dissertation.id).label("dissertation_count"),
    ).group_by(Dissertation.institution)

    if q.strip():
        query = query.where(Dissertation.institution.ilike(f"%{q.strip()}%"))

    query = query.order_by(func.count(Dissertation.id).desc()).limit(20)
    result = await db.execute(query)
    rows = result.all()

    return [
        InstitutionListItem(
            institution=row.institution,
            student_count=row.student_count,
            dissertation_count=row.dissertation_count,
        )
        for row in rows
    ]


@router.get("/live/{institution}")
async def institution_live(
    institution: str,
    db: AsyncSession = Depends(get_db),
):
    """Get full live analytics for a specific institution (public, no auth required)."""
    from sqlalchemy.orm import selectinload
    from ..schemas import InstitutionLiveOut, LiveDissertationInfo, StageCount as SC

    # Get all dissertations for this institution with eager loading
    diss_result = await db.execute(
        select(Dissertation)
        .where(Dissertation.institution == institution)
        .options(
            selectinload(Dissertation.chapters),
            selectinload(Dissertation.student),
            selectinload(Dissertation.guide),
        )
        .order_by(Dissertation.created_at.desc())
    )
    all_diss = diss_result.scalars().unique().all()

    if not all_diss:
        from fastapi import HTTPException
        raise HTTPException(status_code=404, detail=f"No data found for institution: {institution}")

    # Count guides
    guide_result = await db.execute(
        select(func.count(User.id))
        .where(User.role == "guide", User.institution == institution)
    )
    total_guides = guide_result.scalar() or 0

    # Aggregate
    all_chapters = []
    diss_info_list = []
    student_ids = set()

    for d in all_diss:
        chapters = d.chapters or []
        all_chapters.extend(chapters)
        student_ids.add(d.student_id)

        ch_count = len(chapters)
        approved_ch = sum(1 for c in chapters if c.status == ChapterStatus.APPROVED.value)

        if ch_count == 0:
            status_label = "Not Started"
        elif approved_ch == ch_count:
            status_label = "Completed"
        else:
            status_label = "In Progress"

        latest = max(
            [c.updated_at or c.created_at for c in chapters if c.updated_at or c.created_at],
            default=d.created_at,
        )

        diss_info_list.append(LiveDissertationInfo(
            id=d.id,
            title=d.title,
            student_name=d.student.name if d.student else "Unknown",
            guide_name=d.guide.name if d.guide else None,
            chapter_count=ch_count,
            approved_count=approved_ch,
            status=status_label,
            latest_activity=latest,
        ))

    total_chapters = len(all_chapters)
    approved = sum(1 for c in all_chapters if c.status == ChapterStatus.APPROVED.value)
    awaiting = sum(1 for c in all_chapters if c.status in (ChapterStatus.SUBMITTED.value, ChapterStatus.UNDER_REVIEW.value))
    revision = sum(1 for c in all_chapters if c.status == ChapterStatus.REVISION_NEEDED.value)
    completion_rate = (approved / total_chapters * 100) if total_chapters > 0 else 0.0

    stage_counts = [
        SC(stage=s.value, count=sum(1 for c in all_chapters if c.status == s.value))
        for s in ChapterStatus
    ]

    return InstitutionLiveOut(
        institution=institution,
        total_students=len(student_ids),
        total_guides=total_guides,
        total_dissertations=len(all_diss),
        total_chapters=total_chapters,
        approved_chapters=approved,
        awaiting_review=awaiting,
        revision_requested=revision,
        completion_rate=round(completion_rate, 1),
        stage_counts=stage_counts,
        dissertations=diss_info_list,
    )

