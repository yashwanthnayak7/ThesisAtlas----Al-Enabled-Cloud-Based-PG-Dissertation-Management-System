"""Dissertation CRUD routes + certificate generation."""

import io
from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException
from fastapi.responses import HTMLResponse
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from ..auth import get_current_user
from ..database import get_db
from ..models import Chapter, ChapterFile, ChapterStatus, Dissertation, User
from ..schemas import DissertationCreate, DissertationOut
from .notification_routes import create_notification
from .audit_routes import log_action

router = APIRouter(prefix="/dissertations", tags=["Dissertations"])


def get_role(user):
    return user.role if isinstance(user.role, str) else user.role.value


@router.post("/", response_model=DissertationOut, status_code=201)
async def create_dissertation(
    data: DissertationCreate,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Create a new dissertation (students only)."""
    if get_role(user) != "student":
        raise HTTPException(status_code=403, detail="Only students can create dissertations")

    dissertation = Dissertation(
        title=data.title,
        student_id=user.id,
        institution=user.institution,
    )
    db.add(dissertation)
    await db.flush()

    await log_action(db, user, "dissertation_created", "dissertation", dissertation.id,
                     f'Created "{data.title}"')

    await db.commit()

    # Re-query with eager loading to avoid MissingGreenlet
    result = await db.execute(
        select(Dissertation)
        .where(Dissertation.id == dissertation.id)
        .options(
            selectinload(Dissertation.chapters).selectinload(Chapter.files),
            selectinload(Dissertation.chapters).selectinload(Chapter.comments),
            selectinload(Dissertation.chapters).selectinload(Chapter.rubric_scores),
            selectinload(Dissertation.student),
            selectinload(Dissertation.guide),
        )
    )
    return result.scalar_one()


@router.get("/", response_model=list[DissertationOut])
async def list_dissertations(
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """List dissertations visible to the current user."""
    query = (
        select(Dissertation)
        .options(
            selectinload(Dissertation.chapters).selectinload(Chapter.files),
            selectinload(Dissertation.chapters).selectinload(Chapter.comments),
            selectinload(Dissertation.chapters).selectinload(Chapter.rubric_scores),
            selectinload(Dissertation.student),
            selectinload(Dissertation.guide),
        )
    )

    if get_role(user) == "student":
        query = query.where(Dissertation.student_id == user.id)
    else:
        query = query.where(Dissertation.institution == user.institution)

    result = await db.execute(query.order_by(Dissertation.created_at.desc()))
    return result.scalars().unique().all()


@router.get("/{dissertation_id}", response_model=DissertationOut)
async def get_dissertation(
    dissertation_id: str,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Get a single dissertation with its chapters and files."""
    result = await db.execute(
        select(Dissertation)
        .where(Dissertation.id == dissertation_id)
        .options(
            selectinload(Dissertation.chapters).selectinload(Chapter.files),
            selectinload(Dissertation.chapters).selectinload(Chapter.comments),
            selectinload(Dissertation.chapters).selectinload(Chapter.rubric_scores),
            selectinload(Dissertation.student),
            selectinload(Dissertation.guide),
        )
    )
    dissertation = result.scalar_one_or_none()
    if not dissertation:
        raise HTTPException(status_code=404, detail="Dissertation not found")

    if get_role(user) == "student":
        if dissertation.student_id != user.id:
            raise HTTPException(status_code=403, detail="Access denied")
    elif dissertation.institution != user.institution:
        raise HTTPException(status_code=403, detail="Access denied")

    return dissertation


@router.put("/{dissertation_id}/assign-guide", response_model=DissertationOut)
async def assign_guide(
    dissertation_id: str,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """A guide assigns themselves to a dissertation."""
    if get_role(user) != "guide":
        raise HTTPException(status_code=403, detail="Only guides can assign themselves")

    result = await db.execute(
        select(Dissertation).where(Dissertation.id == dissertation_id)
    )
    dissertation = result.scalar_one_or_none()
    if not dissertation:
        raise HTTPException(status_code=404, detail="Dissertation not found")
    if dissertation.institution != user.institution:
        raise HTTPException(status_code=403, detail="Can only guide within your institution")

    dissertation.guide_id = user.id

    # Notify the student
    await create_notification(
        db, dissertation.student_id,
        f'{user.name} has been assigned as your guide for "{dissertation.title}"',
        type="guide_assigned",
        link="/student",
    )

    await log_action(db, user, "guide_assigned", "dissertation", dissertation.id,
                     f'Guide {user.name} assigned to "{dissertation.title}"')

    await db.commit()

    # Re-query with eager loading to avoid MissingGreenlet
    result = await db.execute(
        select(Dissertation)
        .where(Dissertation.id == dissertation.id)
        .options(
            selectinload(Dissertation.chapters).selectinload(Chapter.files),
            selectinload(Dissertation.chapters).selectinload(Chapter.comments),
            selectinload(Dissertation.chapters).selectinload(Chapter.rubric_scores),
            selectinload(Dissertation.student),
            selectinload(Dissertation.guide),
        )
    )
    return result.scalar_one()


@router.put("/{dissertation_id}/hod-approve", response_model=DissertationOut)
async def hod_approve_dissertation(
    dissertation_id: str,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """HOD gives final approval to a fully-guide-approved dissertation."""
    if get_role(user) != "hod":
        raise HTTPException(status_code=403, detail="Only HOD can give final approval")

    result = await db.execute(
        select(Dissertation)
        .where(Dissertation.id == dissertation_id)
        .options(
            selectinload(Dissertation.chapters),
            selectinload(Dissertation.student),
            selectinload(Dissertation.guide),
        )
    )
    dissertation = result.scalar_one_or_none()
    if not dissertation:
        raise HTTPException(status_code=404, detail="Dissertation not found")
    if dissertation.institution != user.institution:
        raise HTTPException(status_code=403, detail="Access denied: different institution")

    # Ensure all chapters are guide-approved first
    chapters = dissertation.chapters
    if not chapters:
        raise HTTPException(status_code=400, detail="No chapters found")
    if not all(c.status == ChapterStatus.APPROVED.value for c in chapters):
        raise HTTPException(
            status_code=400,
            detail="Cannot approve: not all chapters have been approved by the guide yet",
        )

    dissertation.hod_approved = True
    dissertation.hod_approved_at = datetime.now(timezone.utc)

    # Notify student
    await create_notification(
        db, dissertation.student_id,
        f'🏛️ HOD {user.name} has given final approval for your dissertation "{dissertation.title}". '
        f'You can now download your completion certificate!',
        type="dissertation_completed",
        link="/student",
    )

    await log_action(db, user, "hod_approved", "dissertation", dissertation.id,
                     f'HOD approved "{dissertation.title}"')

    await db.commit()

    # Re-query with eager loading
    result = await db.execute(
        select(Dissertation)
        .where(Dissertation.id == dissertation.id)
        .options(
            selectinload(Dissertation.chapters).selectinload(Chapter.files),
            selectinload(Dissertation.chapters).selectinload(Chapter.comments),
            selectinload(Dissertation.chapters).selectinload(Chapter.rubric_scores),
            selectinload(Dissertation.student),
            selectinload(Dissertation.guide),
        )
    )
    return result.scalar_one()


@router.get("/{dissertation_id}/certificate")
async def get_certificate(
    dissertation_id: str,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Generate a completion certificate (requires guide approval of all chapters + HOD final sign-off)."""
    result = await db.execute(
        select(Dissertation)
        .where(Dissertation.id == dissertation_id)
        .options(
            selectinload(Dissertation.chapters),
            selectinload(Dissertation.student),
            selectinload(Dissertation.guide),
        )
    )
    dissertation = result.scalar_one_or_none()
    if not dissertation:
        raise HTTPException(status_code=404, detail="Dissertation not found")

    # Check permissions
    user_role = get_role(user)
    if user_role == "student" and dissertation.student_id != user.id:
        raise HTTPException(status_code=403, detail="Access denied")
    elif user_role != "student" and dissertation.institution != user.institution:
        raise HTTPException(status_code=403, detail="Access denied")

    # Check if all chapters are guide-approved
    chapters = dissertation.chapters
    if not chapters:
        raise HTTPException(status_code=400, detail="No chapters found")
    if not all(c.status == ChapterStatus.APPROVED.value for c in chapters):
        raise HTTPException(status_code=400, detail="Not all chapters are approved by the guide yet")

    # Check HOD final approval gate
    if not dissertation.hod_approved:
        raise HTTPException(
            status_code=400,
            detail="Certificate not yet available: awaiting HOD final approval",
        )

    student_name = dissertation.student.name if dissertation.student else "Student"
    guide_name = dissertation.guide.name if dissertation.guide else "—"
    university = dissertation.institution
    avg_score = sum(c.score or 0 for c in chapters) / max(len(chapters), 1)
    issue_date = datetime.now(timezone.utc).strftime("%B %d, %Y")
    hod_date = (
        dissertation.hod_approved_at.strftime("%B %d, %Y")
        if dissertation.hod_approved_at
        else issue_date
    )

    html = f"""<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<title>Certificate of Completion — {dissertation.title}</title>
<style>
  @import url('https://fonts.googleapis.com/css2?family=Fraunces:opsz,wght@9..144,400;9..144,600;9..144,700&family=IBM+Plex+Sans:wght@300;400;600&display=swap');
  * {{ margin: 0; padding: 0; box-sizing: border-box; }}
  body {{
    font-family: 'IBM Plex Sans', sans-serif;
    background: #0F1B2D;
    display: flex;
    justify-content: center;
    align-items: center;
    min-height: 100vh;
    padding: 40px;
  }}
  .cert {{
    background: linear-gradient(160deg, #FFFDF7 0%, #FFF9EC 50%, #FFFFFF 100%);
    border: 3px solid #A9791F;
    border-radius: 20px;
    padding: 56px 56px 48px;
    max-width: 820px;
    width: 100%;
    text-align: center;
    position: relative;
    box-shadow: 0 24px 80px rgba(0,0,0,0.35);
  }}
  .cert::before {{
    content: '';
    position: absolute; inset: 10px;
    border: 1.5px solid #D9B44A;
    border-radius: 12px;
    pointer-events: none;
    opacity: 0.6;
  }}
  .cert::after {{
    content: '\u2726';
    position: absolute;
    top: 18px; left: 18px;
    font-size: 18px;
    color: #D9B44A;
    opacity: 0.7;
  }}
  .corner-tr {{ position: absolute; top: 18px; right: 18px; font-size: 18px; color: #D9B44A; opacity: 0.7; }}
  .corner-bl {{ position: absolute; bottom: 18px; left: 18px; font-size: 18px; color: #D9B44A; opacity: 0.7; }}
  .corner-br {{ position: absolute; bottom: 18px; right: 18px; font-size: 18px; color: #D9B44A; opacity: 0.7; }}

  .university {{
    font-family: 'Fraunces', serif;
    font-size: 22px;
    font-weight: 700;
    color: #16233A;
    letter-spacing: 0.5px;
    margin-bottom: 4px;
    text-transform: uppercase;
  }}
  .university-sub {{
    font-size: 11px;
    text-transform: uppercase;
    letter-spacing: 3px;
    color: #8A6A1F;
    margin-bottom: 32px;
  }}

  .hod-approved-seal {{
    display: inline-flex;
    align-items: center;
    gap: 6px;
    font-size: 11px;
    font-weight: 600;
    color: #A9791F;
    background: #FEF3D7;
    border: 1px solid #E5C36B;
    border-radius: 999px;
    padding: 4px 14px;
    margin-bottom: 24px;
    letter-spacing: 0.5px;
  }}

  h1 {{ font-family: 'Fraunces', serif; font-size: 34px; font-weight: 700; color: #A9791F; margin-bottom: 6px; }}

  .divider {{
    display: flex;
    align-items: center;
    gap: 12px;
    margin: 20px auto;
    max-width: 400px;
  }}
  .divider-line {{ flex: 1; height: 1px; background: linear-gradient(90deg, transparent, #A9791F, transparent); }}
  .divider-diamond {{ color: #A9791F; font-size: 12px; }}

  .certify-text {{ font-size: 14px; color: #5B6B7C; margin-bottom: 6px; }}
  .student-name {{
    font-family: 'Fraunces', serif;
    font-size: 36px;
    font-weight: 700;
    color: #16233A;
    margin: 8px 0 4px;
  }}
  .roll-note {{ font-size: 12px; color: #8A9BAC; margin-bottom: 16px; }}

  .thesis-intro {{ font-size: 13px; color: #5B6B7C; margin-bottom: 8px; }}
  .thesis-title {{
    font-family: 'Fraunces', serif;
    font-size: 18px;
    font-weight: 600;
    color: #0E8074;
    font-style: italic;
    margin: 0 auto 16px;
    max-width: 600px;
    line-height: 1.5;
  }}
  .chapter-count {{ font-size: 12px; color: #8A9BAC; margin-bottom: 4px; }}

  .score-badge {{
    display: inline-flex;
    align-items: center;
    gap: 10px;
    font-family: 'Fraunces', serif;
    font-size: 20px;
    font-weight: 700;
    color: #3C8A5C;
    background: linear-gradient(135deg, #D4EFDF, #EAF7EE);
    padding: 10px 28px;
    border-radius: 999px;
    margin: 8px 0 28px;
    border: 1px solid #A8DFB8;
  }}

  .footer {{
    display: grid;
    grid-template-columns: 1fr 1px 1fr 1px 1fr;
    margin-top: 32px;
    padding-top: 24px;
    border-top: 1px solid #DDD5C4;
    text-align: center;
  }}
  .footer-divider {{ background: #DDD5C4; }}
  .footer-item {{ padding: 0 20px; }}
  .footer .label {{
    font-size: 10px;
    color: #8A9BAC;
    text-transform: uppercase;
    letter-spacing: 1.5px;
    margin-bottom: 6px;
  }}
  .footer .value {{
    font-size: 13px;
    font-weight: 600;
    color: #16233A;
    font-family: 'Fraunces', serif;
  }}
  .footer .sub {{
    font-size: 10px;
    color: #A9791F;
    margin-top: 2px;
  }}

  @media print {{
    body {{ background: white; padding: 0; }}
    .cert {{ box-shadow: none; border: 2px solid #A9791F; }}
  }}
</style>
</head>
<body>
<div class="cert">
  <span class="corner-tr">\u2726</span>
  <span class="corner-bl">\u2726</span>
  <span class="corner-br">\u2726</span>

  <div class="university">{university}</div>
  <div class="university-sub">Office of Postgraduate Studies &amp; Research</div>

  <div class="hod-approved-seal">&#127963;&#65039; HOD Approved &nbsp;&middot;&nbsp; {hod_date}</div>

  <h1>Certificate of Completion</h1>

  <div class="divider">
    <div class="divider-line"></div>
    <span class="divider-diamond">&#9670;</span>
    <div class="divider-line"></div>
  </div>

  <p class="certify-text">This is to certify that</p>
  <div class="student-name">{student_name}</div>
  <p class="roll-note">a registered postgraduate student of <b>{university}</b></p>

  <p class="thesis-intro">has successfully completed the dissertation titled</p>
  <div class="thesis-title">&ldquo;{dissertation.title}&rdquo;</div>

  <p class="chapter-count">comprising {len(chapters)} chapter{"s" if len(chapters) != 1 else ""}, all reviewed and approved by the research guide</p>

  <div class="score-badge">&#11088; Average Score: {avg_score:.1f} / 10</div>

  <div class="footer">
    <div class="footer-item">
      <div class="label">Research Guide</div>
      <div class="value">{guide_name}</div>
      <div class="sub">Guide Signature</div>
    </div>
    <div class="footer-divider"></div>
    <div class="footer-item">
      <div class="label">Certificate Issued</div>
      <div class="value">{issue_date}</div>
      <div class="sub">Date of Issue</div>
    </div>
    <div class="footer-divider"></div>
    <div class="footer-item">
      <div class="label">Department Head</div>
      <div class="value">HOD Approved</div>
      <div class="sub">{hod_date}</div>
    </div>
  </div>
</div>
</body>
</html>"""

    return HTMLResponse(content=html)



@router.put("/{dissertation_id}/deadline")
async def set_dissertation_deadline(
    dissertation_id: str,
    data: dict,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Set or update a deadline for a dissertation (guides and HoD only)."""
    role = get_role(user)
    if role == "student":
        raise HTTPException(status_code=403, detail="Only guides/HoD can set deadlines")

    result = await db.execute(
        select(Dissertation).where(Dissertation.id == dissertation_id)
    )
    dissertation = result.scalar_one_or_none()
    if not dissertation:
        raise HTTPException(status_code=404, detail="Dissertation not found")
    if dissertation.institution != user.institution:
        raise HTTPException(status_code=403, detail="Access denied")

    deadline_str = data.get("deadline")
    if deadline_str:
        try:
            dissertation.deadline = datetime.fromisoformat(deadline_str.replace("Z", "+00:00"))
        except (ValueError, AttributeError):
            raise HTTPException(status_code=400, detail="Invalid date format")
    else:
        dissertation.deadline = None

    await log_action(db, user, "deadline_set", "dissertation", dissertation.id,
                     f'Deadline set for "{dissertation.title}": {deadline_str}')
    await db.commit()
    return {"status": "ok", "deadline": str(dissertation.deadline) if dissertation.deadline else None}
