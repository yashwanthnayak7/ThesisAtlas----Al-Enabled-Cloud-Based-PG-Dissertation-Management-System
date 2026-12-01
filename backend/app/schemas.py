"""Pydantic schemas for request/response validation."""

from datetime import datetime
from typing import Optional

from pydantic import BaseModel, EmailStr

from .models import ChapterStatus, NotificationType, UserRole


# ─── Auth ────────────────────────────────────────────────────────────
class UserRegister(BaseModel):
    name: str
    email: EmailStr
    password: str
    role: UserRole
    institution: str


class UserLogin(BaseModel):
    email: EmailStr
    password: str


class Token(BaseModel):
    access_token: str
    token_type: str = "bearer"


class UserOut(BaseModel):
    id: str
    name: str
    email: str
    role: str
    institution: str
    created_at: Optional[datetime] = None

    class Config:
        from_attributes = True


class ProfileUpdate(BaseModel):
    name: Optional[str] = None
    institution: Optional[str] = None


# ─── Dissertation ────────────────────────────────────────────────────
class DissertationCreate(BaseModel):
    title: str


class DissertationOut(BaseModel):
    id: str
    title: str
    student_id: str
    guide_id: Optional[str] = None
    institution: str
    completed: bool = False
    hod_approved: bool = False
    hod_approved_at: Optional[datetime] = None
    deadline: Optional[datetime] = None
    created_at: Optional[datetime] = None
    updated_at: Optional[datetime] = None
    student: Optional[UserOut] = None
    guide: Optional[UserOut] = None
    chapters: list["ChapterOut"] = []

    class Config:
        from_attributes = True


# ─── Chapter ─────────────────────────────────────────────────────────
class ChapterCreate(BaseModel):
    title: str
    chapter_number: int


class ChapterOut(BaseModel):
    id: str
    dissertation_id: str
    title: str
    chapter_number: int
    status: str
    version: int
    feedback: Optional[str] = None
    score: Optional[float] = None
    plagiarism_score: Optional[float] = None
    plagiarism_checked_at: Optional[datetime] = None
    created_at: Optional[datetime] = None
    updated_at: Optional[datetime] = None
    files: list["ChapterFileOut"] = []
    comments: list["CommentOut"] = []
    rubric_scores: list["RubricScoreOut"] = []
    deadline: Optional[datetime] = None

    class Config:
        from_attributes = True


class ChapterReview(BaseModel):
    status: str
    feedback: Optional[str] = None
    score: Optional[float] = None


# ─── Chapter File ────────────────────────────────────────────────────
class ChapterFileOut(BaseModel):
    id: str
    chapter_id: str
    filename: str
    file_size: int
    file_type: str
    version: int
    uploaded_at: Optional[datetime] = None

    class Config:
        from_attributes = True


# ─── Notifications ───────────────────────────────────────────────────
class NotificationOut(BaseModel):
    id: str
    user_id: str
    message: str
    type: str
    read: bool
    link: Optional[str] = None
    created_at: Optional[datetime] = None

    class Config:
        from_attributes = True


# ─── Plagiarism ──────────────────────────────────────────────────────
class PlagiarismHighlight(BaseModel):
    start: int          # character offset in extracted text
    end: int            # character offset end
    text: str           # the flagged passage
    similarity: float   # similarity % for this passage
    source: str         # simulated source label

class PlagiarismResult(BaseModel):
    chapter_id: str
    plagiarism_score: float
    checked_at: datetime
    status: str  # "clean", "warning", "flagged"
    highlights: list[PlagiarismHighlight] = []
    document_text: str = ""  # full extracted text for display


# ─── Analytics ───────────────────────────────────────────────────────
class StageCount(BaseModel):
    stage: str
    count: int


class InstitutionStats(BaseModel):
    institution: str
    total_students: int
    approved_chapters: int
    total_chapters: int
    avg_approved_per_student: float


class AnalyticsOut(BaseModel):
    total_students: int
    total_chapters: int
    approved_chapters: int
    awaiting_review: int
    revision_requested: int
    stage_counts: list[StageCount]
    institution_stats: list[InstitutionStats] = []


# ─── Public institution live view ────────────────────────────────────
class InstitutionListItem(BaseModel):
    institution: str
    student_count: int
    dissertation_count: int


class LiveDissertationInfo(BaseModel):
    id: str
    title: str
    student_name: str
    guide_name: Optional[str] = None
    chapter_count: int
    approved_count: int
    status: str  # "In Progress", "Completed", "Not Started"
    latest_activity: Optional[datetime] = None


class InstitutionLiveOut(BaseModel):
    institution: str
    total_students: int
    total_guides: int
    total_dissertations: int
    total_chapters: int
    approved_chapters: int
    awaiting_review: int
    revision_requested: int
    completion_rate: float
    stage_counts: list[StageCount]
    dissertations: list[LiveDissertationInfo] = []


# ─── Comments ────────────────────────────────────────────────────────
class CommentCreate(BaseModel):
    content: str


class CommentOut(BaseModel):
    id: str
    chapter_id: str
    user_id: str
    user_name: str
    user_role: str
    content: str
    created_at: Optional[datetime] = None

    class Config:
        from_attributes = True


# ─── Rubric Scores ───────────────────────────────────────────────────
class RubricScoreOut(BaseModel):
    id: str
    chapter_id: str
    criterion: str
    score: float
    max_score: float
    created_at: Optional[datetime] = None

    class Config:
        from_attributes = True


class RubricScoreCreate(BaseModel):
    criterion: str
    score: float
    max_score: float = 10.0


# ─── Audit Log ───────────────────────────────────────────────────────
class AuditLogOut(BaseModel):
    id: str
    user_id: Optional[str] = None
    user_name: Optional[str] = None
    user_role: Optional[str] = None
    action: str
    target_type: Optional[str] = None
    target_id: Optional[str] = None
    detail: Optional[str] = None
    ip_address: Optional[str] = None
    created_at: Optional[datetime] = None

    class Config:
        from_attributes = True


# ─── Deadlines ───────────────────────────────────────────────────────
class DeadlineUpdate(BaseModel):
    deadline: Optional[datetime] = None


# ─── Format Compliance ──────────────────────────────────────────────
class ComplianceIssue(BaseModel):
    severity: str  # "error", "warning", "info"
    message: str
    details: Optional[str] = None


class ComplianceResult(BaseModel):
    chapter_id: str
    total_issues: int
    errors: int
    warnings: int
    infos: int
    word_count: int
    page_estimate: int
    issues: list[ComplianceIssue] = []


# ─── Enhanced Chapter Review with Rubrics ────────────────────────────
class ChapterReviewWithRubrics(BaseModel):
    status: str
    feedback: Optional[str] = None
    score: Optional[float] = None
    rubric_scores: list[RubricScoreCreate] = []
