"""
Storage abstraction layer — supports local filesystem and AWS S3.

Switch between backends by setting STORAGE_BACKEND in the environment:
  - "local" (default): saves files under UPLOAD_DIR on disk
  - "s3": uploads files to the configured S3 bucket

Every function accepts/returns bytes so callers don't need to care
about the underlying backend.
"""

import os
from datetime import datetime, timezone
from pathlib import Path
from typing import Optional

import aiofiles

from .config import settings

# ─── Lazy S3 client (only created when needed) ──────────────────────
_s3_client = None


def _get_s3_client():
    """Create (or return cached) boto3 S3 client."""
    global _s3_client
    if _s3_client is None:
        import boto3
        _s3_client = boto3.client(
            "s3",
            aws_access_key_id=settings.AWS_ACCESS_KEY_ID or None,
            aws_secret_access_key=settings.AWS_SECRET_ACCESS_KEY or None,
            region_name=settings.AWS_REGION,
        )
    return _s3_client


def _s3_key(relative_path: str) -> str:
    """Build an S3 object key from a relative path."""
    # Normalise Windows backslashes
    clean = relative_path.replace("\\", "/").lstrip("/")
    return f"{settings.S3_PREFIX}{clean}"


# ─── Public API ──────────────────────────────────────────────────────

async def save_file(
    relative_path: str,
    content: bytes,
) -> str:
    """
    Persist a file.

    Parameters
    ----------
    relative_path : str
        Path relative to UPLOAD_DIR (e.g. ``"<diss_id>/<uuid>.pdf"``).
    content : bytes
        Raw file bytes.

    Returns
    -------
    str
        A storage reference: the local file path for ``"local"`` backend,
        or the S3 key for ``"s3"`` backend.
    """
    if settings.STORAGE_BACKEND == "s3":
        return await _save_s3(relative_path, content)
    return await _save_local(relative_path, content)


async def read_file(reference: str) -> bytes:
    """
    Read a file previously stored with ``save_file``.

    Parameters
    ----------
    reference : str
        The reference returned by ``save_file``.

    Returns
    -------
    bytes
        The file content.
    """
    if settings.STORAGE_BACKEND == "s3":
        return await _read_s3(reference)
    return await _read_local(reference)


async def delete_file(reference: str) -> None:
    """Delete a previously stored file (best-effort, no error on missing)."""
    if settings.STORAGE_BACKEND == "s3":
        return await _delete_s3(reference)
    return await _delete_local(reference)


def file_exists(reference: str) -> bool:
    """Check whether a file exists (local only; S3 returns True)."""
    if settings.STORAGE_BACKEND == "s3":
        return True  # avoid S3 HEAD call for simplicity
    return os.path.exists(reference)


def get_download_path(reference: str) -> Optional[str]:
    """
    For local storage, return the absolute path for ``FileResponse``.
    For S3, return ``None`` (caller should use ``read_file`` or presigned URL).
    """
    if settings.STORAGE_BACKEND == "s3":
        return None
    return os.path.abspath(reference)


def generate_presigned_url(reference: str, expires_in: int = 3600) -> Optional[str]:
    """
    Generate a presigned download URL for an S3 object.
    Returns ``None`` for local storage.
    """
    if settings.STORAGE_BACKEND != "s3":
        return None
    client = _get_s3_client()
    return client.generate_presigned_url(
        "get_object",
        Params={"Bucket": settings.S3_BUCKET_NAME, "Key": reference},
        ExpiresIn=expires_in,
    )


def get_storage_info() -> dict:
    """Return metadata about the current storage configuration."""
    return {
        "backend": settings.STORAGE_BACKEND,
        "bucket": settings.S3_BUCKET_NAME if settings.STORAGE_BACKEND == "s3" else None,
        "region": settings.AWS_REGION if settings.STORAGE_BACKEND == "s3" else None,
        "upload_dir": settings.UPLOAD_DIR if settings.STORAGE_BACKEND == "local" else None,
    }


# ─── Local backend ──────────────────────────────────────────────────

async def _save_local(relative_path: str, content: bytes) -> str:
    """Save file to local filesystem under UPLOAD_DIR."""
    full_path = Path(settings.UPLOAD_DIR) / relative_path
    full_path.parent.mkdir(parents=True, exist_ok=True)
    async with aiofiles.open(full_path, "wb") as f:
        await f.write(content)
    return str(full_path)


async def _read_local(path: str) -> bytes:
    """Read file from local filesystem."""
    async with aiofiles.open(path, "rb") as f:
        return await f.read()


async def _delete_local(path: str) -> None:
    """Delete file from local filesystem."""
    try:
        os.remove(path)
    except FileNotFoundError:
        pass


# ─── S3 backend ─────────────────────────────────────────────────────

async def _save_s3(relative_path: str, content: bytes) -> str:
    """Upload file to S3."""
    import asyncio
    client = _get_s3_client()
    key = _s3_key(relative_path)
    # boto3 is synchronous — run in executor to avoid blocking the event loop
    loop = asyncio.get_running_loop()
    await loop.run_in_executor(
        None,
        lambda: client.put_object(
            Bucket=settings.S3_BUCKET_NAME,
            Key=key,
            Body=content,
        ),
    )
    return key


async def _read_s3(key: str) -> bytes:
    """Download file from S3."""
    import asyncio
    client = _get_s3_client()
    loop = asyncio.get_running_loop()
    response = await loop.run_in_executor(
        None,
        lambda: client.get_object(
            Bucket=settings.S3_BUCKET_NAME,
            Key=key,
        ),
    )
    return response["Body"].read()


async def _delete_s3(key: str) -> None:
    """Delete file from S3."""
    import asyncio
    client = _get_s3_client()
    loop = asyncio.get_running_loop()
    await loop.run_in_executor(
        None,
        lambda: client.delete_object(
            Bucket=settings.S3_BUCKET_NAME,
            Key=key,
        ),
    )

