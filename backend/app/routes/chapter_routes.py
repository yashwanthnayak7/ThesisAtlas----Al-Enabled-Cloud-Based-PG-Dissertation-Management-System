"""Chapter management + file upload routes."""

import os
import random
import re
import uuid as uuid_mod
from datetime import datetime, timezone
from pathlib import Path

import aiofiles
from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile
from fastapi.responses import FileResponse, StreamingResponse
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from ..auth import get_current_user
from ..config import settings
from ..database import get_db
from ..models import Chapter, ChapterFile, ChapterStatus, Dissertation, RubricScore, User
from ..schemas import ChapterOut, ChapterReview, ChapterReviewWithRubrics, PlagiarismResult, PlagiarismHighlight
from ..storage import save_file, read_file, file_exists, get_download_path, generate_presigned_url
from .notification_routes import create_notification
from .audit_routes import log_action

router = APIRouter(prefix="/chapters", tags=["Chapters"])


def get_role(user):
    return user.role if isinstance(user.role, str) else user.role.value


# ─── Create chapter with file upload ─────────────────────────────────
@router.post("/upload", response_model=ChapterOut, status_code=201)
async def upload_chapter(
    dissertation_id: str = Form(...),
    title: str = Form(...),
    chapter_number: int = Form(...),
    file: UploadFile = File(...),
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Upload a new chapter with its file (students only)."""
    if get_role(user) != "student":
        raise HTTPException(status_code=403, detail="Only students can upload chapters")

    result = await db.execute(
        select(Dissertation).where(Dissertation.id == dissertation_id)
    )
    dissertation = result.scalar_one_or_none()
    if not dissertation or dissertation.student_id != user.id:
        raise HTTPException(status_code=404, detail="Dissertation not found")

    if file.size and file.size > settings.MAX_FILE_SIZE:
        raise HTTPException(status_code=400, detail="File too large (max 25MB)")

    filename = file.filename or "unknown"
    ext = filename.rsplit(".", 1)[-1].lower() if "." in filename else ""
    if ext not in ("pdf", "docx"):
        raise HTTPException(status_code=400, detail="Only PDF and DOCX files are accepted")

    file_id = str(uuid_mod.uuid4())
    safe_filename = f"{file_id}.{ext}"
    relative_path = f"{dissertation.id}/{safe_filename}"

    content = await file.read()
    storage_ref = await save_file(relative_path, content)

    chapter = Chapter(
        dissertation_id=dissertation.id,
        title=title,
        chapter_number=chapter_number,
        status=ChapterStatus.SUBMITTED.value,
        version=1,
    )
    db.add(chapter)
    await db.flush()

    chapter_file = ChapterFile(
        chapter_id=chapter.id,
        filename=filename,
        file_path=storage_ref,
        file_size=len(content),
        file_type=ext,
        version=1,
    )
    db.add(chapter_file)

    # Notify guides in the same institution
    guide_result = await db.execute(
        select(User).where(User.role == "guide", User.institution == dissertation.institution)
    )
    guides = guide_result.scalars().all()
    for guide in guides:
        await create_notification(
            db, guide.id,
            f'New chapter "{title}" submitted by {user.name} for "{dissertation.title}"',
            type="chapter_submitted",
            link="/guide",
        )

    await log_action(db, user, "chapter_uploaded", "chapter", chapter.id,
                     f'Uploaded "{title}" (ch.{chapter_number}) for dissertation "{dissertation.title}"')

    await db.commit()

    result = await db.execute(
        select(Chapter)
        .where(Chapter.id == chapter.id)
        .options(
            selectinload(Chapter.files),
            selectinload(Chapter.comments),
            selectinload(Chapter.rubric_scores),
        )
    )
    return result.scalar_one()


# ─── Upload revised file for a chapter ────────────────────────────────
@router.post("/{chapter_id}/revise", response_model=ChapterOut)
async def upload_revision(
    chapter_id: str,
    file: UploadFile = File(...),
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Upload a revised version (student resubmission after revision request)."""
    if get_role(user) != "student":
        raise HTTPException(status_code=403, detail="Only students can upload revisions")

    result = await db.execute(
        select(Chapter)
        .where(Chapter.id == chapter_id)
        .options(
            selectinload(Chapter.files),
            selectinload(Chapter.dissertation),
        )
    )
    chapter = result.scalar_one_or_none()
    if not chapter:
        raise HTTPException(status_code=404, detail="Chapter not found")
    if chapter.dissertation.student_id != user.id:
        raise HTTPException(status_code=403, detail="Access denied")
    if chapter.status != ChapterStatus.REVISION_NEEDED.value:
        raise HTTPException(status_code=400, detail="Chapter is not in 'Revision Needed' status")

    filename = file.filename or "unknown"
    ext = filename.rsplit(".", 1)[-1].lower() if "." in filename else ""
    if ext not in ("pdf", "docx"):
        raise HTTPException(status_code=400, detail="Only PDF and DOCX files are accepted")

    file_id = str(uuid_mod.uuid4())
    safe_filename = f"{file_id}.{ext}"
    relative_path = f"{chapter.dissertation_id}/{safe_filename}"

    content = await file.read()
    storage_ref = await save_file(relative_path, content)

    chapter.version += 1
    chapter.status = ChapterStatus.SUBMITTED.value
    chapter.feedback = None

    chapter_file = ChapterFile(
        chapter_id=chapter.id,
        filename=filename,
        file_path=storage_ref,
        file_size=len(content),
        file_type=ext,
        version=chapter.version,
    )
    db.add(chapter_file)

    # Notify guides
    guide_result = await db.execute(
        select(User).where(User.role == "guide", User.institution == chapter.dissertation.institution)
    )
    guides = guide_result.scalars().all()
    for guide in guides:
        await create_notification(
            db, guide.id,
            f'Revised "{chapter.title}" (v{chapter.version}) resubmitted by {user.name}',
            type="chapter_submitted",
            link="/guide",
        )

    await log_action(db, user, "chapter_revised", "chapter", chapter.id,
                     f'Revised "{chapter.title}" to v{chapter.version}')

    await db.commit()

    result = await db.execute(
        select(Chapter)
        .where(Chapter.id == chapter.id)
        .options(
            selectinload(Chapter.files),
            selectinload(Chapter.comments),
            selectinload(Chapter.rubric_scores),
        )
    )
    return result.scalar_one()


# ─── Guide reviews a chapter ─────────────────────────────────────────
@router.put("/{chapter_id}/review", response_model=ChapterOut)
async def review_chapter(
    chapter_id: str,
    review: ChapterReview,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Guide approves or requests revision of a chapter."""
    if get_role(user) != "guide":
        raise HTTPException(status_code=403, detail="Only guides can review chapters")

    result = await db.execute(
        select(Chapter)
        .where(Chapter.id == chapter_id)
        .options(
            selectinload(Chapter.files),
            selectinload(Chapter.dissertation),
        )
    )
    chapter = result.scalar_one_or_none()
    if not chapter:
        raise HTTPException(status_code=404, detail="Chapter not found")
    if chapter.dissertation.institution != user.institution:
        raise HTTPException(status_code=403, detail="Can only review within your institution")

    chapter.status = review.status
    chapter.feedback = review.feedback
    chapter.score = review.score

    if review.status == ChapterStatus.REVISION_NEEDED.value:
        chapter.version += 1

    # Notify the student
    if review.status == ChapterStatus.APPROVED.value:
        await create_notification(
            db, chapter.dissertation.student_id,
            f'Your chapter "{chapter.title}" has been approved by {user.name}! Score: {review.score}/10',
            type="chapter_approved",
            link="/student",
        )
    elif review.status == ChapterStatus.REVISION_NEEDED.value:
        await create_notification(
            db, chapter.dissertation.student_id,
            f'Revision requested for "{chapter.title}" by {user.name}: {review.feedback or "Please revise."}',
            type="revision_requested",
            link="/student",
        )

    await log_action(db, user, "chapter_reviewed", "chapter", chapter.id,
                     f'{review.status}: "{chapter.title}" - Score: {review.score}')

    await db.commit()

    # Check if all chapters in this dissertation are now approved
    all_chapters_result = await db.execute(
        select(Chapter).where(Chapter.dissertation_id == chapter.dissertation_id)
    )
    all_chapters = all_chapters_result.scalars().all()
    if all_chapters and all(c.status == ChapterStatus.APPROVED.value for c in all_chapters):
        diss = chapter.dissertation
        diss.completed = True
        await create_notification(
            db, diss.student_id,
            f'🎉 All chapters of "{diss.title}" have been approved! Your dissertation is complete.',
            type="dissertation_completed",
            link="/student",
        )
        await db.commit()

    result = await db.execute(
        select(Chapter)
        .where(Chapter.id == chapter.id)
        .options(
            selectinload(Chapter.files),
            selectinload(Chapter.comments),
            selectinload(Chapter.rubric_scores),
        )
    )
    return result.scalar_one()


# ─── Enhanced review with rubric scores ──────────────────────────────
@router.put("/{chapter_id}/review-rubric", response_model=ChapterOut)
async def review_chapter_with_rubrics(
    chapter_id: str,
    review: ChapterReviewWithRubrics,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Guide reviews a chapter with multi-criteria rubric scores."""
    if get_role(user) != "guide":
        raise HTTPException(status_code=403, detail="Only guides can review chapters")

    result = await db.execute(
        select(Chapter)
        .where(Chapter.id == chapter_id)
        .options(
            selectinload(Chapter.files),
            selectinload(Chapter.dissertation),
        )
    )
    chapter = result.scalar_one_or_none()
    if not chapter:
        raise HTTPException(status_code=404, detail="Chapter not found")
    if chapter.dissertation.institution != user.institution:
        raise HTTPException(status_code=403, detail="Can only review within your institution")

    chapter.status = review.status
    chapter.feedback = review.feedback
    chapter.score = review.score

    # Save rubric scores
    for rs in review.rubric_scores:
        rubric = RubricScore(
            chapter_id=chapter.id,
            criterion=rs.criterion,
            score=rs.score,
            max_score=rs.max_score,
        )
        db.add(rubric)

    if review.status == ChapterStatus.REVISION_NEEDED.value:
        chapter.version += 1

    # Notify the student
    if review.status == ChapterStatus.APPROVED.value:
        await create_notification(
            db, chapter.dissertation.student_id,
            f'Your chapter "{chapter.title}" has been approved by {user.name}! Score: {review.score}/10',
            type="chapter_approved",
            link="/student",
        )
    elif review.status == ChapterStatus.REVISION_NEEDED.value:
        await create_notification(
            db, chapter.dissertation.student_id,
            f'Revision requested for "{chapter.title}" by {user.name}: {review.feedback or "Please revise."}',
            type="revision_requested",
            link="/student",
        )

    await log_action(db, user, "chapter_reviewed_rubric", "chapter", chapter.id,
                     f'{review.status}: "{chapter.title}" - Rubric scores: {len(review.rubric_scores)} criteria')

    await db.commit()

    # Check if all chapters approved
    all_chapters_result = await db.execute(
        select(Chapter).where(Chapter.dissertation_id == chapter.dissertation_id)
    )
    all_chapters = all_chapters_result.scalars().all()
    if all_chapters and all(c.status == ChapterStatus.APPROVED.value for c in all_chapters):
        diss = chapter.dissertation
        diss.completed = True
        await create_notification(
            db, diss.student_id,
            f'🎉 All chapters of "{diss.title}" have been approved! Your dissertation is complete.',
            type="dissertation_completed",
            link="/student",
        )
        await db.commit()

    result = await db.execute(
        select(Chapter)
        .where(Chapter.id == chapter.id)
        .options(
            selectinload(Chapter.files),
            selectinload(Chapter.comments),
            selectinload(Chapter.rubric_scores),
        )
    )
    return result.scalar_one()


# ─── Text extraction helpers ─────────────────────────────────────────
SIMULATED_SOURCES = [
    "Wikipedia – Introduction to Research Methods",
    "Smith et al., 2022 – Journal of Applied Studies",
    "IEEE Proceedings, Vol. 14, 2021",
    "ResearchGate – Survey of Modern Techniques",
    "Open-access thesis repository – University of Oxford",
    "Taylor & Francis Online – Chapter 3 review",
    "Springer Handbook of Data Science, 2023",
    "arXiv preprint 2301.04567",
]


def extract_text_from_pdf(file_path: str) -> str:
    """Extract text from a PDF file using PyMuPDF."""
    import pymupdf
    text_parts = []
    try:
        doc = pymupdf.open(file_path)
        for page in doc:
            text_parts.append(page.get_text())
        doc.close()
    except Exception:
        return ""
    return "\n".join(text_parts)


def extract_text_from_docx(file_path: str) -> str:
    """Extract text from a DOCX file using python-docx."""
    from docx import Document
    try:
        doc = Document(file_path)
        return "\n".join(p.text for p in doc.paragraphs if p.text.strip())
    except Exception:
        return ""


def extract_text(file_path: str, file_type: str) -> str:
    """Extract text from a file based on its type."""
    if file_type == "pdf":
        return extract_text_from_pdf(file_path)
    elif file_type == "docx":
        return extract_text_from_docx(file_path)
    return ""


def simulate_highlights(text: str, target_score: float) -> list[dict]:
    """
    Simulate plagiarism highlights by picking random sentences.
    In production, this would come from an actual plagiarism detection API.
    """
    # Split text into sentences
    sentences = re.split(r'(?<=[.!?])\s+', text)
    # Filter out very short fragments
    sentences = [s for s in sentences if len(s.strip()) > 30]

    if not sentences:
        return []

    # Determine how many passages to flag based on the score
    flag_ratio = min(target_score / 100.0, 0.5)
    num_to_flag = max(1, int(len(sentences) * flag_ratio))
    num_to_flag = min(num_to_flag, 8)

    # Pick random sentences to flag
    flagged_indices = sorted(random.sample(
        range(len(sentences)), min(num_to_flag, len(sentences))
    ))

    highlights = []
    for idx in flagged_indices:
        sentence = sentences[idx]
        start = text.find(sentence)
        if start == -1:
            continue
        end = start + len(sentence)
        similarity = round(random.uniform(
            max(target_score - 10, 20), min(target_score + 25, 95)
        ), 1)
        source = random.choice(SIMULATED_SOURCES)

        highlights.append({
            "start": start,
            "end": end,
            "text": sentence,
            "similarity": similarity,
            "source": source,
        })

    return highlights


# ─── Plagiarism check (simulated with text extraction) ───────────────
@router.post("/{chapter_id}/plagiarism-check", response_model=PlagiarismResult)
async def plagiarism_check(
    chapter_id: str,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Run a simulated plagiarism check on a chapter with text highlighting."""
    result = await db.execute(
        select(Chapter)
        .where(Chapter.id == chapter_id)
        .options(
            selectinload(Chapter.files),
            selectinload(Chapter.dissertation),
        )
    )
    chapter = result.scalar_one_or_none()
    if not chapter:
        raise HTTPException(status_code=404, detail="Chapter not found")

    # Extract text from the latest file
    document_text = ""
    highlights = []
    if chapter.files:
        latest_file = sorted(chapter.files, key=lambda f: f.version, reverse=True)[0]
        if file_exists(latest_file.file_path):
            # For S3, download to a temp file; for local, use path directly
            local_path = get_download_path(latest_file.file_path)
            if local_path:
                document_text = extract_text(local_path, latest_file.file_type)
            else:
                # S3: download to temp file for text extraction
                import tempfile
                content_bytes = await read_file(latest_file.file_path)
                with tempfile.NamedTemporaryFile(suffix=f".{latest_file.file_type}", delete=False) as tmp:
                    tmp.write(content_bytes)
                    tmp_path = tmp.name
                try:
                    document_text = extract_text(tmp_path, latest_file.file_type)
                finally:
                    os.unlink(tmp_path)

    # Simulate plagiarism score
    score = round(random.uniform(2.0, 35.0), 1)

    # Generate simulated highlights from the actual text
    if document_text:
        highlights = simulate_highlights(document_text, score)
        if highlights:
            avg_sim = sum(h["similarity"] for h in highlights) / len(highlights)
            highlighted_chars = sum(h["end"] - h["start"] for h in highlights)
            coverage = highlighted_chars / max(len(document_text), 1)
            score = round(avg_sim * coverage * 2, 1)
            score = max(2.0, min(score, 45.0))

    chapter.plagiarism_score = score
    chapter.plagiarism_checked_at = datetime.now(timezone.utc)

    if score < 15:
        status_label = "clean"
    elif score < 30:
        status_label = "warning"
    else:
        status_label = "flagged"

    await create_notification(
        db, chapter.dissertation.student_id,
        f'Plagiarism check completed for "{chapter.title}": {score}% similarity ({status_label})',
        type="plagiarism_checked",
        link="/student",
    )

    await db.commit()

    return PlagiarismResult(
        chapter_id=chapter.id,
        plagiarism_score=score,
        checked_at=chapter.plagiarism_checked_at,
        status=status_label,
        highlights=[PlagiarismHighlight(**h) for h in highlights],
        document_text=document_text[:50000],
    )


# ─── Download file ────────────────────────────────────────────────────
@router.get("/files/{file_id}/download")
async def download_file(
    file_id: str,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Download a chapter file."""
    result = await db.execute(
        select(ChapterFile)
        .where(ChapterFile.id == file_id)
        .options(selectinload(ChapterFile.chapter).selectinload(Chapter.dissertation))
    )
    chapter_file = result.scalar_one_or_none()
    if not chapter_file:
        raise HTTPException(status_code=404, detail="File not found")

    dissertation = chapter_file.chapter.dissertation
    if get_role(user) == "student":
        if dissertation.student_id != user.id:
            raise HTTPException(status_code=403, detail="Access denied")
    elif dissertation.institution != user.institution:
        raise HTTPException(status_code=403, detail="Access denied")

    if not file_exists(chapter_file.file_path):
        raise HTTPException(status_code=404, detail="File not found in storage")

    media_type = "application/pdf" if chapter_file.file_type == "pdf" else \
        "application/vnd.openxmlformats-officedocument.wordprocessingml.document"

    # For S3 storage, redirect to a presigned URL or stream the file
    local_path = get_download_path(chapter_file.file_path)
    if local_path:
        return FileResponse(
            path=local_path,
            filename=chapter_file.filename,
            media_type=media_type,
        )
    else:
        # S3: generate presigned URL for direct download
        presigned_url = generate_presigned_url(chapter_file.file_path)
        if presigned_url:
            from fastapi.responses import RedirectResponse
            return RedirectResponse(url=presigned_url)
        # Fallback: stream from S3 through the server
        from io import BytesIO
        content = await read_file(chapter_file.file_path)
        return StreamingResponse(
            BytesIO(content),
            media_type=media_type,
            headers={"Content-Disposition": f'attachment; filename="{chapter_file.filename}"'},
        )


# ─── Get chapters for a dissertation ─────────────────────────────────
@router.get("/dissertation/{dissertation_id}", response_model=list[ChapterOut])
async def list_chapters(
    dissertation_id: str,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """List all chapters for a dissertation."""
    result = await db.execute(
        select(Chapter)
        .where(Chapter.dissertation_id == dissertation_id)
        .options(
            selectinload(Chapter.files),
            selectinload(Chapter.comments),
            selectinload(Chapter.rubric_scores),
        )
        .order_by(Chapter.chapter_number)
    )
    return result.scalars().all()


# ─── Set chapter deadline ────────────────────────────────────────────
@router.put("/{chapter_id}/deadline")
async def set_chapter_deadline(
    chapter_id: str,
    data: dict,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Set or update a deadline for a chapter (guides and HoD only)."""
    role = get_role(user)
    if role == "student":
        raise HTTPException(status_code=403, detail="Only guides/HoD can set deadlines")

    result = await db.execute(
        select(Chapter)
        .where(Chapter.id == chapter_id)
        .options(selectinload(Chapter.dissertation))
    )
    chapter = result.scalar_one_or_none()
    if not chapter:
        raise HTTPException(status_code=404, detail="Chapter not found")
    if chapter.dissertation.institution != user.institution:
        raise HTTPException(status_code=403, detail="Access denied")

    deadline_str = data.get("deadline")
    if deadline_str:
        try:
            chapter.deadline = datetime.fromisoformat(deadline_str.replace("Z", "+00:00"))
        except (ValueError, AttributeError):
            raise HTTPException(status_code=400, detail="Invalid date format")
    else:
        chapter.deadline = None

    await log_action(db, user, "deadline_set", "chapter", chapter.id,
                     f'Deadline set for "{chapter.title}": {deadline_str}')
    await db.commit()
    return {"status": "ok", "deadline": str(chapter.deadline) if chapter.deadline else None}
