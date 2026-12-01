"""SQLAlchemy models for ThesisAtlas."""

import uuid
from datetime import datetime

from sqlalchemy import (
    Boolean, Column, DateTime, Float, ForeignKey, Integer,
    String, Text, func
)
from sqlalchemy.orm import relationship


from .database import Base

import enum


class UserRole(str, enum.Enum):
    STUDENT = "student"
    GUIDE = "guide"
    HOD = "hod"


class ChapterStatus(str, enum.Enum):
    SUBMITTED = "Submitted"
    UNDER_REVIEW = "Under Review"
    REVISION_NEEDED = "Revision Needed"
    APPROVED = "Approved"


class NotificationType(str, enum.Enum):
    CHAPTER_SUBMITTED = "chapter_submitted"
    CHAPTER_APPROVED = "chapter_approved"
    REVISION_REQUESTED = "revision_requested"
    GUIDE_ASSIGNED = "guide_assigned"
    DISSERTATION_COMPLETED = "dissertation_completed"
    PLAGIARISM_CHECKED = "plagiarism_checked"
    SYSTEM = "system"


def gen_uuid():
    return str(uuid.uuid4())


# ─── Users ────────────────────────────────────────────────────────────
class User(Base):
    __tablename__ = "users"

    id = Column(String(36), primary_key=True, default=gen_uuid)
    name = Column(String(200), nullable=False)
    email = Column(String(320), unique=True, nullable=False)
    password_hash = Column(String(200), nullable=False)
    role = Column(String(20), nullable=False)
    institution = Column(String(300), nullable=False)
    created_at = Column(DateTime, server_default=func.now())

    # Relationships
    dissertations = relationship("Dissertation", back_populates="student", foreign_keys="Dissertation.student_id")
    guided_dissertations = relationship("Dissertation", back_populates="guide", foreign_keys="Dissertation.guide_id")
    notifications = relationship("Notification", back_populates="user", order_by="Notification.created_at.desc()")


# ─── Dissertations ───────────────────────────────────────────────────
class Dissertation(Base):
    __tablename__ = "dissertations"

    id = Column(String(36), primary_key=True, default=gen_uuid)
    title = Column(String(500), nullable=False)
    student_id = Column(String(36), ForeignKey("users.id"), nullable=False)
    guide_id = Column(String(36), ForeignKey("users.id"), nullable=True)
    institution = Column(String(300), nullable=False)
    completed = Column(Boolean, default=False, nullable=False)
    hod_approved = Column(Boolean, default=False, nullable=False)
    hod_approved_at = Column(DateTime, nullable=True)
    deadline = Column(DateTime, nullable=True)
    created_at = Column(DateTime, server_default=func.now())
    updated_at = Column(DateTime, server_default=func.now(), onupdate=func.now())

    # Relationships
    student = relationship("User", back_populates="dissertations", foreign_keys=[student_id])
    guide = relationship("User", back_populates="guided_dissertations", foreign_keys=[guide_id])
    chapters = relationship("Chapter", back_populates="dissertation", order_by="Chapter.chapter_number")


# ─── Chapters ────────────────────────────────────────────────────────
class Chapter(Base):
    __tablename__ = "chapters"

    id = Column(String(36), primary_key=True, default=gen_uuid)
    dissertation_id = Column(String(36), ForeignKey("dissertations.id"), nullable=False)
    title = Column(String(500), nullable=False)
    chapter_number = Column(Integer, nullable=False)
    status = Column(String(30), default=ChapterStatus.SUBMITTED.value, nullable=False)
    version = Column(Integer, default=1, nullable=False)
    feedback = Column(Text, nullable=True)
    score = Column(Float, nullable=True)
    plagiarism_score = Column(Float, nullable=True)
    plagiarism_checked_at = Column(DateTime, nullable=True)
    deadline = Column(DateTime, nullable=True)
    created_at = Column(DateTime, server_default=func.now())
    updated_at = Column(DateTime, server_default=func.now(), onupdate=func.now())

    # Relationships
    dissertation = relationship("Dissertation", back_populates="chapters")
    files = relationship("ChapterFile", back_populates="chapter", order_by="ChapterFile.version.desc()")
    comments = relationship("Comment", back_populates="chapter", order_by="Comment.created_at")
    rubric_scores = relationship("RubricScore", back_populates="chapter")


# ─── Chapter Files ───────────────────────────────────────────────────
class ChapterFile(Base):
    __tablename__ = "chapter_files"

    id = Column(String(36), primary_key=True, default=gen_uuid)
    chapter_id = Column(String(36), ForeignKey("chapters.id"), nullable=False)
    filename = Column(String(500), nullable=False)
    file_path = Column(String(1000), nullable=False)
    file_size = Column(Integer, nullable=False)
    file_type = Column(String(10), nullable=False)  # "pdf" or "docx"
    version = Column(Integer, nullable=False)
    uploaded_at = Column(DateTime, server_default=func.now())

    # Relationships
    chapter = relationship("Chapter", back_populates="files")


# ─── Notifications ───────────────────────────────────────────────────
class Notification(Base):
    __tablename__ = "notifications"

    id = Column(String(36), primary_key=True, default=gen_uuid)
    user_id = Column(String(36), ForeignKey("users.id"), nullable=False)
    message = Column(Text, nullable=False)
    type = Column(String(40), default=NotificationType.SYSTEM.value, nullable=False)
    read = Column(Boolean, default=False, nullable=False)
    link = Column(String(500), nullable=True)  # optional frontend route to navigate to
    created_at = Column(DateTime, server_default=func.now())

    # Relationships
    user = relationship("User", back_populates="notifications")


# ─── Audit Log ───────────────────────────────────────────────────────
class AuditLog(Base):
    __tablename__ = "audit_logs"

    id = Column(String(36), primary_key=True, default=gen_uuid)
    user_id = Column(String(36), ForeignKey("users.id"), nullable=True)
    user_name = Column(String(200), nullable=True)
    user_role = Column(String(20), nullable=True)
    action = Column(String(100), nullable=False)  # e.g. "chapter_uploaded", "review_submitted"
    target_type = Column(String(50), nullable=True)  # e.g. "chapter", "dissertation"
    target_id = Column(String(36), nullable=True)
    detail = Column(Text, nullable=True)  # JSON or descriptive text
    ip_address = Column(String(45), nullable=True)
    created_at = Column(DateTime, server_default=func.now())


# ─── Discussion Comments ─────────────────────────────────────────────
class Comment(Base):
    __tablename__ = "comments"

    id = Column(String(36), primary_key=True, default=gen_uuid)
    chapter_id = Column(String(36), ForeignKey("chapters.id"), nullable=False)
    user_id = Column(String(36), ForeignKey("users.id"), nullable=False)
    user_name = Column(String(200), nullable=False)
    user_role = Column(String(20), nullable=False)
    content = Column(Text, nullable=False)
    created_at = Column(DateTime, server_default=func.now())

    chapter = relationship("Chapter", back_populates="comments")


# ─── Rubric Scores ───────────────────────────────────────────────────
class RubricScore(Base):
    __tablename__ = "rubric_scores"

    id = Column(String(36), primary_key=True, default=gen_uuid)
    chapter_id = Column(String(36), ForeignKey("chapters.id"), nullable=False)
    criterion = Column(String(100), nullable=False)  # e.g. "Literature Review", "Methodology"
    score = Column(Float, nullable=False)
    max_score = Column(Float, default=10.0, nullable=False)
    created_at = Column(DateTime, server_default=func.now())

    chapter = relationship("Chapter", back_populates="rubric_scores")
