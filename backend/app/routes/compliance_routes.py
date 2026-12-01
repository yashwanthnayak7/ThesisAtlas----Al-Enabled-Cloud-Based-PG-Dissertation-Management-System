"""Format compliance checking routes."""

import os
import re
import tempfile

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from ..auth import get_current_user
from ..database import get_db
from ..models import Chapter, User
from ..schemas import ComplianceResult, ComplianceIssue
from ..storage import file_exists, get_download_path, read_file as storage_read_file

router = APIRouter(prefix="/compliance", tags=["Compliance"])


def get_role(user):
    return user.role if isinstance(user.role, str) else user.role.value


def extract_text(file_path: str, file_type: str) -> str:
    """Extract text from a file based on its type."""
    if file_type == "pdf":
        try:
            import pymupdf
            text_parts = []
            doc = pymupdf.open(file_path)
            for page in doc:
                text_parts.append(page.get_text())
            doc.close()
            return "\n".join(text_parts)
        except Exception:
            return ""
    elif file_type == "docx":
        try:
            from docx import Document
            doc = Document(file_path)
            return "\n".join(p.text for p in doc.paragraphs if p.text.strip())
        except Exception:
            return ""
    return ""


def count_pages(file_path: str, file_type: str) -> int:
    """Count pages in a document."""
    if file_type == "pdf":
        try:
            import pymupdf
            doc = pymupdf.open(file_path)
            count = len(doc)
            doc.close()
            return count
        except Exception:
            return 0
    elif file_type == "docx":
        # Estimate: ~300 words per page
        text = extract_text(file_path, file_type)
        word_count = len(text.split())
        return max(1, word_count // 300)
    return 0


def check_compliance(text: str, file_path: str, file_type: str) -> list[dict]:
    """Run all compliance checks on extracted text."""
    issues = []
    words = text.split()
    word_count = len(words)

    # 1. Word count check
    if word_count < 500:
        issues.append({
            "severity": "warning",
            "message": "Chapter is very short",
            "details": f"Only {word_count} words detected. Most chapters should be at least 1,500-3,000 words."
        })
    elif word_count < 1500:
        issues.append({
            "severity": "info",
            "message": "Chapter may be shorter than typical",
            "details": f"{word_count} words detected. Consider expanding the content."
        })

    # 2. Check for placeholder text
    placeholders = re.findall(
        r'\[(?:INSERT|ADD|TODO|FIXME|TBD|PLACEHOLDER|YOUR|FILL)[^\]]*\]',
        text, re.IGNORECASE
    )
    if placeholders:
        issues.append({
            "severity": "error",
            "message": f"Found {len(placeholders)} unresolved placeholder(s)",
            "details": "Placeholders found: " + ", ".join(placeholders[:5])
        })

    # 3. Check for TODO/FIXME comments
    todos = re.findall(r'\b(?:TODO|FIXME|XXX|HACK)\b', text, re.IGNORECASE)
    if todos:
        issues.append({
            "severity": "warning",
            "message": f"Found {len(todos)} TODO/FIXME marker(s)",
            "details": "Remove all TODO/FIXME markers before final submission."
        })

    # 4. Check for broken references (e.g., "??" or "[?]")
    broken_refs = re.findall(r'\?\?|\[\?\]|\[ref\]|\[citation needed\]', text, re.IGNORECASE)
    if broken_refs:
        issues.append({
            "severity": "error",
            "message": f"Found {len(broken_refs)} broken reference(s)",
            "details": "Unresolved references like '??', '[?]', or '[citation needed]' were found."
        })

    # 5. Check for missing figure/table references
    fig_refs = re.findall(r'(?:Fig(?:ure)?|Table)\s*\.\s*$', text, re.MULTILINE | re.IGNORECASE)
    if fig_refs:
        issues.append({
            "severity": "warning",
            "message": "Possibly incomplete figure/table references",
            "details": "Found references ending with just 'Fig.' or 'Table' without a number."
        })

    # 6. Check for very long paragraphs (> 500 words without break)
    paragraphs = text.split('\n\n')
    long_paras = [i+1 for i, p in enumerate(paragraphs) if len(p.split()) > 500]
    if long_paras:
        issues.append({
            "severity": "info",
            "message": f"{len(long_paras)} very long paragraph(s) detected",
            "details": f"Consider breaking long paragraphs for readability. Paragraph(s): {long_paras[:5]}"
        })

    # 7. Check for citation format (basic check for IEEE [1] or APA (Author, Year))
    ieee_citations = re.findall(r'\[\d+\]', text)
    apa_citations = re.findall(r'\([A-Z][a-z]+(?:\s+(?:et\s+al\.|&\s+[A-Z][a-z]+))?,\s*\d{4}\)', text)
    if not ieee_citations and not apa_citations and word_count > 1000:
        issues.append({
            "severity": "warning",
            "message": "No citations detected",
            "details": "No IEEE [n] or APA (Author, Year) citations found. Academic chapters typically require citations."
        })
    elif ieee_citations and apa_citations:
        issues.append({
            "severity": "warning",
            "message": "Mixed citation formats detected",
            "details": f"Found {len(ieee_citations)} IEEE-style and {len(apa_citations)} APA-style citations. Use one consistent format."
        })

    # 8. Check for title-case headings vs sentence-case consistency
    headings = re.findall(r'^(?:#{1,4}\s+)?([A-Z][^\n]{5,80})$', text, re.MULTILINE)
    if len(headings) < 2 and word_count > 2000:
        issues.append({
            "severity": "info",
            "message": "Few section headings detected",
            "details": "Consider adding section headings to improve document structure."
        })

    # 9. Spelling of common academic misspellings
    common_errors = {
        r'\bmethadology\b': 'methodology',
        r'\bimplemntation\b': 'implementation',
        r'\bconclusion(?:s)?\s*$': None,  # skip
        r'\brefrences\b': 'references',
        r'\banalisis\b': 'analysis',
        r'\breciever\b': 'receiver',
        r'\boccured\b': 'occurred',
        r'\bseperate\b': 'separate',
    }
    for pattern, correction in common_errors.items():
        if correction and re.search(pattern, text, re.IGNORECASE):
            issues.append({
                "severity": "info",
                "message": f"Possible misspelling detected",
                "details": f"'{re.search(pattern, text, re.IGNORECASE).group()}' might be '{correction}'"
            })

    return issues


@router.post("/{chapter_id}/check", response_model=ComplianceResult)
async def check_chapter_compliance(
    chapter_id: str,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Run format compliance check on a chapter's latest file."""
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

    # Permission check
    role = get_role(user)
    if role == "student" and chapter.dissertation.student_id != user.id:
        raise HTTPException(status_code=403, detail="Access denied")
    elif role != "student" and chapter.dissertation.institution != user.institution:
        raise HTTPException(status_code=403, detail="Access denied")

    if not chapter.files:
        raise HTTPException(status_code=400, detail="No file uploaded for this chapter")

    latest_file = sorted(chapter.files, key=lambda f: f.version, reverse=True)[0]

    if not file_exists(latest_file.file_path):
        raise HTTPException(status_code=404, detail="File not found in storage")

    # Resolve to a local path for text extraction
    local_path = get_download_path(latest_file.file_path)
    tmp_path = None
    if not local_path:
        # S3: download to a temp file
        content_bytes = await storage_read_file(latest_file.file_path)
        tmp = tempfile.NamedTemporaryFile(suffix=f".{latest_file.file_type}", delete=False)
        tmp.write(content_bytes)
        tmp.close()
        local_path = tmp.name
        tmp_path = tmp.name

    try:
        text = extract_text(local_path, latest_file.file_type)
        word_count = len(text.split()) if text else 0
        page_count = count_pages(local_path, latest_file.file_type)

        issues_raw = check_compliance(text, local_path, latest_file.file_type) if text else [{
            "severity": "error",
            "message": "Could not extract text from file",
            "details": "The document appears to be empty or could not be parsed."
        }]
    finally:
        if tmp_path:
            os.unlink(tmp_path)

    issues = [ComplianceIssue(**i) for i in issues_raw]
    errors = sum(1 for i in issues if i.severity == "error")
    warnings = sum(1 for i in issues if i.severity == "warning")
    infos = sum(1 for i in issues if i.severity == "info")

    return ComplianceResult(
        chapter_id=chapter_id,
        total_issues=len(issues),
        errors=errors,
        warnings=warnings,
        infos=infos,
        word_count=word_count,
        page_estimate=page_count,
        issues=issues,
    )
