from __future__ import annotations

import mimetypes
import re
from pathlib import Path
from uuid import uuid4

from fastapi import HTTPException, UploadFile, status

from .config import get_settings

settings = get_settings()

ALLOWED_EXTENSIONS = {
    ".jpg", ".jpeg", ".png", ".webp", ".gif", ".pdf",
    ".txt", ".md", ".csv", ".json", ".docx", ".xlsx", ".pptx",
}
ALLOWED_MIME_TYPES = {
    "image/jpeg", "image/png", "image/webp", "image/gif", "application/pdf",
    "text/plain", "text/markdown", "text/csv", "application/json",
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    "application/vnd.openxmlformats-officedocument.presentationml.presentation",
    "application/octet-stream",  # accepted only when extension itself is whitelisted
}
PREVIEWABLE = {
    "image/jpeg", "image/png", "image/webp", "image/gif",
    "application/pdf", "text/plain", "text/markdown", "text/csv", "application/json",
}


def sanitize_name(filename: str | None) -> str:
    base = Path(filename or "file").name
    cleaned = re.sub(r"[^A-Za-z0-9._() \-\[\]]+", "_", base)
    return cleaned[:255] or "file"


def validate_signature(head: bytes, mime_type: str) -> None:
    signatures = {
        "image/jpeg": (b"\xff\xd8\xff",),
        "image/png": (b"\x89PNG\r\n\x1a\n",),
        "image/gif": (b"GIF87a", b"GIF89a"),
        "application/pdf": (b"%PDF-",),
    }
    expected = signatures.get(mime_type)
    if expected and not any(head.startswith(item) for item in expected):
        raise HTTPException(status_code=415, detail="Isi file tidak cocok dengan tipe file")
    if mime_type == "image/webp" and (len(head) < 12 or not head.startswith(b"RIFF") or head[8:12] != b"WEBP"):
        raise HTTPException(status_code=415, detail="File WebP tidak valid")


async def store_upload(upload: UploadFile, target_dir: Path) -> dict:
    original_name = sanitize_name(upload.filename)
    extension = Path(original_name).suffix.lower()
    if extension not in ALLOWED_EXTENSIONS:
        raise HTTPException(status_code=status.HTTP_415_UNSUPPORTED_MEDIA_TYPE, detail="Ekstensi file tidak diizinkan")

    guessed, _ = mimetypes.guess_type(original_name)
    declared = (upload.content_type or "").lower().strip()
    mime_type = declared if declared in ALLOWED_MIME_TYPES else (guessed or "application/octet-stream")
    if mime_type not in ALLOWED_MIME_TYPES:
        raise HTTPException(status_code=415, detail="MIME type tidak diizinkan")

    file_id = str(uuid4())
    stored_name = f"{file_id}{extension}"
    target_dir.mkdir(parents=True, exist_ok=True)
    temp_path = target_dir / f".{stored_name}.part"
    final_path = target_dir / stored_name

    total = 0
    head = b""
    try:
        with temp_path.open("wb") as destination:
            while True:
                chunk = await upload.read(1024 * 1024)
                if not chunk:
                    break
                if len(head) < 32:
                    head += chunk[: 32 - len(head)]
                total += len(chunk)
                if total > settings.max_upload_bytes:
                    raise HTTPException(status_code=413, detail="Ukuran file melebihi batas")
                destination.write(chunk)
        if total == 0:
            raise HTTPException(status_code=400, detail="File kosong")
        validate_signature(head, mime_type)
        temp_path.replace(final_path)
    except Exception:
        temp_path.unlink(missing_ok=True)
        final_path.unlink(missing_ok=True)
        raise
    finally:
        await upload.close()

    return {
        "id": file_id,
        "original_name": original_name,
        "stored_name": stored_name,
        "mime_type": mime_type,
        "file_size": total,
        "path": final_path,
    }


def is_previewable(mime_type: str) -> bool:
    return mime_type in PREVIEWABLE
