import re
from datetime import datetime, timezone, date
from pathlib import Path
from urllib.parse import urlparse

from fastapi import HTTPException, Request
from sqlalchemy import select
from sqlalchemy.orm import Session

from .config import get_settings
from .auth import AuthContext, get_auth_context
from ..models import Project, Task, Activity, Note, WorkAsset, Attachment, AISettings, Category

settings = get_settings()

def dt(value: datetime | None) -> str | None:
    return value.isoformat() if value else None

def d(value: date | None) -> str | None:
    return value.isoformat() if value else None

def current_auth_or_none(request: Request, db: Session) -> AuthContext | None:
    try:
        return get_auth_context(request, db)
    except HTTPException:
        return None

def slugify(value: str) -> str:
    value = value.strip().lower()
    value = re.sub(r"[^a-z0-9]+", "-", value).strip("-")
    return value or f"note-{int(datetime.now(timezone.utc).timestamp())}"

def unique_slug(db: Session, proposed: str, ignore_id: int | None = None) -> str:
    base = slugify(proposed)
    candidate = base
    counter = 2
    while True:
        query = select(Note).where(Note.slug == candidate)
        if ignore_id:
            query = query.where(Note.id != ignore_id)
        if db.scalar(query) is None:
            return candidate
        candidate = f"{base}-{counter}"
        counter += 1

def validate_module(value: str) -> None:
    if value not in {"workspace", "ardspace"}:
        raise HTTPException(400, "Module tidak valid")

def ensure_category(db: Session, module: str, category_id: int | None) -> None:
    if module == "ardspace":
        return
    if category_id is None:
        raise HTTPException(400, "Workspace memerlukan kategori")
    category = db.get(Category, category_id)
    if not category or category.module != module:
        raise HTTPException(400, "Kategori tidak valid")

def entity_or_404(db: Session, entity_type: str, entity_id: int):
    # Bug #9 fix: tambahkan work_asset ke mapping
    mapping = {"project": Project, "task": Task, "activity": Activity, "note": Note, "work_asset": WorkAsset}
    model = mapping.get(entity_type)
    if model is None:
        raise HTTPException(400, "Entity type tidak valid")
    item = db.get(model, entity_id)
    if item is None:
        raise HTTPException(404, "Entity tidak ditemukan")
    return item

def attachment_path(item: Attachment) -> Path:
    root = Path(settings.upload_dir).resolve()
    path = (root / item.relative_path).resolve()
    try:
        path.relative_to(root)
    except ValueError as error:
        raise HTTPException(400, "Path attachment tidak valid") from error
    if not path.is_file():
        raise HTTPException(404, "File tidak ditemukan")
    return path

def work_asset_path(item: WorkAsset) -> Path:
    root = Path(settings.upload_dir).resolve()
    path = (root / item.relative_path).resolve()
    try:
        path.relative_to(root)
    except ValueError as error:
        raise HTTPException(400, "Path asset tidak valid") from error
    if not path.is_file():
        raise HTTPException(404, "File asset tidak ditemukan")
    return path

def delete_entity_attachments(db: Session, entity_type: str, entity_id: int) -> None:
    items = db.scalars(
        select(Attachment).where(
            Attachment.entity_type == entity_type,
            Attachment.entity_id == entity_id,
        )
    ).all()
    for attachment in items:
        try:
            attachment_path(attachment).unlink(missing_ok=True)
        except HTTPException:
            pass
        db.delete(attachment)

def note_image_display_name(db: Session, entity_type: str, entity_id: int, mime_type: str, original_name: str) -> str:
    if entity_type != "note" or not mime_type.startswith("image/"):
        return original_name
    ext = {
        "image/jpeg": ".jpg",
        "image/png": ".png",
        "image/webp": ".webp",
        "image/gif": ".gif",
    }.get(mime_type, Path(original_name).suffix.lower() or ".png")
    numbers = []
    existing = db.scalars(
        select(Attachment.original_name)
        .where(Attachment.entity_type == "note", Attachment.entity_id == entity_id, Attachment.mime_type.like("image/%"))
    ).all()
    for name in existing:
        stem = Path(name).stem
        if stem.isdigit():
            numbers.append(int(stem))
    return f"{(max(numbers) if numbers else 0) + 1}{ext}"

def ai_settings_row(db: Session) -> AISettings:
    row = db.get(AISettings, 1)
    if row is None:
        row = AISettings(id=1)
        db.add(row)
        db.commit()
        db.refresh(row)
    return row

def apply_lifecycle_transition(item, previous_status: str, previous_timebox_date, now: datetime) -> None:
    """Maintain deferred/completed lifecycle fields on Task/Activity status change.

    - Entering 'deferred': record original_scheduled_date (the date before this
      change) and deferred_at, unless already deferred (avoid clobbering the
      original date on a second edit while still deferred).
    - Staying 'deferred' with a new timebox_date: record it as rescheduled_date.
    - Leaving 'deferred' into an active/done state clears deferred-only fields
      (no residual state while the item is back in the active workflow).
    - Entering 'done': stamp completed_at once. Leaving 'done' back to an
      active state (todo/pending/doing/deferred) clears it, since the item is
      no longer currently completed.
    - Archiving is the historical-record step: it must never fabricate or
      wipe completed_at / deferred fields — whatever was true right before
      archiving is preserved as-is (see Archive Lifecycle Contract).
    """
    if item.status == "deferred":
        if previous_status != "deferred":
            item.deferred_at = now
            item.original_scheduled_date = previous_timebox_date
            item.rescheduled_date = None
        elif item.timebox_date and item.timebox_date != previous_timebox_date:
            item.rescheduled_date = item.timebox_date
    elif item.status != "archived":
        item.deferred_at = None
        item.original_scheduled_date = None
        item.rescheduled_date = None

    if item.status == "done":
        if item.completed_at is None:
            item.completed_at = now
    elif item.status != "archived":
        item.completed_at = None


def validate_webhook_url(url: str) -> None:
    if not url:
        return
    parsed = urlparse(url)
    if parsed.scheme not in {"http", "https"} or not parsed.netloc:
        raise HTTPException(400, "Webhook URL tidak valid")
