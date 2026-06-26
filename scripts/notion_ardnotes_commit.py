from __future__ import annotations

import base64
import json
import mimetypes
import os
from datetime import datetime
from pathlib import Path
from uuid import uuid4

from sqlalchemy import create_engine, select
from sqlalchemy.orm import Session

from app.database import Base
from app.models import Attachment, Note, NoteCategory, User


DATA_PATH = Path(os.environ.get("IMPORT_PREVIEW", "/tmp/notion_ardnotes_import_preview.json"))
DATABASE_URL = os.environ.get("DATABASE_URL", "sqlite:////app/data/kendali.db")
UPLOAD_DIR = Path(os.environ.get("UPLOAD_DIR", "/app/data/uploads"))


def parse_date(value: str | None):
    if not value:
        return datetime.utcnow().date()
    return datetime.strptime(value, "%Y-%m-%d").date()


def existing_category(db: Session, name: str) -> NoteCategory | None:
    return db.scalar(select(NoteCategory).where(NoteCategory.name == name))


def ensure_category(db: Session, name: str, color: str) -> tuple[NoteCategory, bool]:
    found = existing_category(db, name)
    if found:
        return found, False
    item = NoteCategory(name=name, color=color or "#ED8936")
    db.add(item)
    db.flush()
    return item, True


def existing_note(db: Session, slug: str) -> Note | None:
    return db.scalar(select(Note).where(Note.slug == slug))


def first_user_id(db: Session) -> int:
    user_id = db.scalar(select(User.id).order_by(User.id))
    if not user_id:
        raise RuntimeError("No user found for attachment ownership")
    return int(user_id)


def write_attachment(db: Session, note_id: int, attachment: dict, uploaded_by: int) -> tuple[Attachment, str]:
    payload = base64.b64decode(attachment["data_b64"])
    original_name = Path(attachment.get("original_name") or "file").name
    extension = Path(original_name).suffix.lower() or mimetypes.guess_extension(attachment.get("mime_type") or "") or ".bin"
    file_id = str(uuid4())
    stored_name = f"{file_id}{extension}"
    now = datetime.utcnow()
    relative_dir = Path(str(now.year), f"{now.month:02d}")
    target_dir = UPLOAD_DIR / relative_dir
    target_dir.mkdir(parents=True, exist_ok=True)
    target_path = target_dir / stored_name
    target_path.write_bytes(payload)
    item = Attachment(
        id=file_id,
        entity_type="note",
        entity_id=note_id,
        original_name=original_name,
        stored_name=stored_name,
        relative_path=str(relative_dir / stored_name),
        mime_type=attachment.get("mime_type") or mimetypes.guess_type(original_name)[0] or "application/octet-stream",
        file_size=len(payload),
        uploaded_by=uploaded_by,
    )
    db.add(item)
    return item, f"/api/attachments/{file_id}/preview"


def main() -> None:
    preview = json.loads(DATA_PATH.read_text(encoding="utf-8"))
    engine = create_engine(DATABASE_URL)
    Base.metadata.create_all(bind=engine)
    created = {"category": 0, "note": 0, "attachment": 0}
    skipped = {"category": 0, "note": 0, "attachment": 0}

    with Session(engine) as db:
        uploaded_by = first_user_id(db)
        for item in preview:
            category, category_created = ensure_category(db, item["category"], item.get("category_color") or "#ED8936")
            if category_created:
                created["category"] += 1
            if existing_note(db, item["slug"]):
                skipped["note"] += 1
                skipped["attachment"] += len(item.get("attachments") or [])
                continue

            note = Note(
                category_id=category.id,
                entry_type=item.get("entry_type") or "journal",
                title=item["title"],
                slug=item["slug"],
                content=item.get("content") or "",
                keywords=item.get("keywords") or "",
                status=item.get("status") or "draft",
                visibility="internal",
                note_date=parse_date(item.get("note_date")),
                published_at=None,
            )
            db.add(note)
            db.flush()

            content = note.content
            for attachment in item.get("attachments") or []:
                db_item, preview_url = write_attachment(db, note.id, attachment, uploaded_by)
                content = content.replace(f"]({attachment['markdown_target']})", f"]({preview_url})")
                created["attachment"] += 1
            note.content = content
            created["note"] += 1

        db.commit()

    print(json.dumps({"ok": True, "created": created, "skipped": skipped}, indent=2))


if __name__ == "__main__":
    main()
