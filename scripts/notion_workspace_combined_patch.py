from __future__ import annotations

import json
import mimetypes
import os
import re
import zipfile
from datetime import datetime
from pathlib import Path
from urllib.parse import unquote
from uuid import uuid4

from sqlalchemy import select

from app.database import SessionLocal
from app.models import Activity, Attachment, Category, User


PREVIEW_PATH = Path(os.environ.get("WORKSPACE_ACTIVITIES_PREVIEW", "/tmp/workspace_activities_preview.json"))
ZIP_PATH = Path(os.environ.get("WORKSPACE_NOTION_ZIP", "/tmp/workspace_notion.zip"))
RESULT_PATH = Path(os.environ.get("WORKSPACE_COMBINED_RESULT", "/tmp/workspace_combined_result.json"))
UPLOAD_DIR = Path(os.environ.get("UPLOAD_DIR", "/app/data/uploads"))
CATEGORY_NAME = "Notion Archive"
COMMIT = os.environ.get("COMMIT") == "1"

TARGET_ROWS = {222, 224, 285, 293, 305, 374, 385, 391, 544, 574}
TITLE_ONLY_ROWS = {374}
IMAGE_EXTENSIONS = {".png", ".jpg", ".jpeg", ".webp", ".gif"}
IMAGE_RE = re.compile(r"!\[([^\]]*)\]\(([^)]+)\)")


def parse_date(value: str | None):
    if not value:
        return None
    try:
        return datetime.strptime(value, "%Y-%m-%d").date()
    except ValueError:
        return None


def source_marker(row: int) -> str:
    return f"- Source row: {row}"


def markdown_marker(notes: str) -> str:
    match = re.search(r"^- Notion markdown: (.+)$", notes or "", flags=re.M)
    return match.group(1).strip() if match else ""


def markdown_body(zip_file: zipfile.ZipFile, name: str) -> str:
    if not name:
        return ""
    try:
        text = zip_file.read(name).decode("utf-8-sig", errors="replace")
    except KeyError:
        return ""
    lines = text.splitlines()
    body_start = 0
    for index, line in enumerate(lines[:30]):
        if not line.strip():
            body_start = index + 1
            break
    return "\n".join(lines[body_start:]).strip()


def notes_for(item: dict, body: str) -> str:
    chunks = [
        "## Notion Workspace Metadata",
        f"- Source row: {item['source_row']}",
        f"- Activity Type: {item.get('source_activity_type') or '-'}",
        f"- Notion Status: {item.get('source_status') or '-'}",
        f"- Date: {item.get('source_date') or '-'}",
        f"- Deadline: {item.get('source_deadline') or '-'}",
        f"- Priority: {item.get('priority') or '-'}",
        f"- Opti: {item.get('opti') or '-'}",
        f"- Parent item: {item.get('parent_item') or '-'}",
        f"- Sub-item: {item.get('sub_item') or '-'}",
    ]
    if item.get("markdown_file"):
        chunks.append(f"- Notion markdown: {item['markdown_file']}")
    if body:
        chunks.extend(["", "## Notion Body", body])
    return "\n".join(chunks).strip()


def first_user_id(db) -> int:
    user_id = db.scalar(select(User.id).order_by(User.id))
    if not user_id:
        raise RuntimeError("No user found for attachment ownership")
    return int(user_id)


def ensure_category(db) -> Category:
    category = db.scalar(select(Category).where(Category.module == "workspace", Category.name == CATEGORY_NAME))
    if category:
        return category
    category = Category(module="workspace", name=CATEGORY_NAME, color="#A0AEC0", sort_order=999)
    db.add(category)
    db.flush()
    return category


def find_zip_entry(zip_names: set[str], md_path: str, target: str) -> str:
    raw = target.strip()
    if not raw or raw.startswith(("#", "http://", "https://", "/api/", "/media/")):
        return ""
    decoded = unquote(raw)
    if Path(decoded).suffix.lower() not in IMAGE_EXTENSIONS:
        return ""
    base_dir = str(Path(md_path).parent).replace("\\", "/")
    candidates = [raw, decoded, Path(decoded).name, Path(raw).name]
    if base_dir and base_dir != ".":
        candidates.extend([f"{base_dir}/{raw}", f"{base_dir}/{decoded}"])
    normalized = {name.lower(): name for name in zip_names}
    for candidate in candidates:
        key = candidate.replace("\\", "/").lower()
        if key in normalized:
            return normalized[key]
    basename = Path(decoded).name.lower()
    matches = [name for name in zip_names if Path(name).name.lower() == basename]
    return matches[0] if len(matches) == 1 else ""


def existing_attachment(db, activity_id: int, original_name: str) -> Attachment | None:
    return db.scalar(
        select(Attachment).where(
            Attachment.entity_type == "activity",
            Attachment.entity_id == activity_id,
            Attachment.original_name == original_name,
        )
    )


def write_attachment(db, activity_id: int, original_name: str, payload: bytes, uploaded_by: int) -> Attachment:
    extension = Path(original_name).suffix.lower()
    mime_type = mimetypes.guess_type(original_name)[0] or "application/octet-stream"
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
        entity_type="activity",
        entity_id=activity_id,
        original_name=original_name,
        stored_name=stored_name,
        relative_path=str(relative_dir / stored_name),
        mime_type=mime_type,
        file_size=len(payload),
        uploaded_by=uploaded_by,
    )
    db.add(item)
    return item


def import_skipped_items(db, zip_file: zipfile.ZipFile, preview: list[dict]) -> dict:
    category = ensure_category(db)
    created = []
    duplicates = []
    missing_preview_rows = []
    by_row = {int(item["source_row"]): item for item in preview}
    for row in sorted(TARGET_ROWS):
        item = by_row.get(row)
        if not item:
            missing_preview_rows.append(row)
            continue
        duplicate = db.scalar(select(Activity).where(Activity.module == "workspace", Activity.notes.contains(source_marker(row))))
        if duplicate:
            duplicates.append({"source_row": row, "activity_id": duplicate.id, "title": duplicate.title})
            continue
        body = "" if row in TITLE_ONLY_ROWS else markdown_body(zip_file, item.get("markdown_file") or "")
        activity = Activity(
            module="workspace",
            category_id=category.id,
            activity_type=item.get("activity_type") or "general_task",
            title=(item.get("title") or "").strip()[:240],
            notes=notes_for(item, body),
            outcome="",
            quadrant=item.get("quadrant") or "Q2",
            status="archived",
            timebox_date=parse_date(item.get("timebox_date")),
            timebox_start=None,
            timebox_end=None,
            estimate_minutes=max(0, int(item.get("estimate_minutes") or 0)),
            actual_minutes=max(0, int(item.get("actual_minutes") or 0)),
        )
        db.add(activity)
        db.flush()
        created.append({"source_row": row, "activity_id": activity.id, "title": activity.title, "title_only": row in TITLE_ONLY_ROWS})
    return {"created": created, "duplicates": duplicates, "missing_preview_rows": missing_preview_rows}


def rewrite_activity_images(db, zip_file: zipfile.ZipFile, uploaded_by: int) -> dict:
    category = ensure_category(db)
    zip_names = set(zip_file.namelist())
    activities = db.scalars(
        select(Activity).where(
            Activity.module == "workspace",
            Activity.category_id == category.id,
            Activity.status == "archived",
            Activity.notes.contains("Notion Workspace Metadata"),
        )
    ).all()
    touched = []
    missing = []
    created_count = 0
    duplicate_count = 0
    reference_count = 0
    for activity in activities:
        if source_marker(374) in (activity.notes or ""):
            continue
        md_path = markdown_marker(activity.notes)
        if not md_path:
            continue
        replacements = {}
        for match in IMAGE_RE.finditer(activity.notes or ""):
            target = match.group(2).strip()
            if target.startswith(("/api/", "/media/", "http://", "https://")):
                continue
            zip_entry = find_zip_entry(zip_names, md_path, target)
            if not zip_entry:
                if Path(unquote(target)).suffix.lower() in IMAGE_EXTENSIONS:
                    missing.append({"activity_id": activity.id, "title": activity.title, "target": target, "markdown_file": md_path})
                continue
            reference_count += 1
            original_name = Path(unquote(target)).name or Path(zip_entry).name
            attachment = existing_attachment(db, activity.id, original_name)
            if attachment:
                duplicate_count += 1
            else:
                created_count += 1
                if COMMIT:
                    attachment = write_attachment(db, activity.id, original_name, zip_file.read(zip_entry), uploaded_by)
                else:
                    attachment = None
            replacements[target] = f"/api/attachments/{attachment.id}/preview" if attachment else "/api/attachments/dry-run/preview"
        if replacements:
            updated_notes = activity.notes
            for old, new in replacements.items():
                updated_notes = updated_notes.replace(f"]({old})", f"]({new})")
            if updated_notes != activity.notes:
                activity.notes = updated_notes
                touched.append({"activity_id": activity.id, "title": activity.title, "images": len(replacements)})
    return {
        "activities_scanned": len(activities),
        "activities_touched": touched,
        "image_references": reference_count,
        "attachments_created": created_count,
        "attachments_existing": duplicate_count,
        "missing_images": missing,
    }


def main() -> None:
    if not PREVIEW_PATH.exists():
        raise SystemExit(f"Preview JSON not found: {PREVIEW_PATH}")
    if not ZIP_PATH.exists():
        raise SystemExit(f"Workspace zip not found: {ZIP_PATH}")

    preview = json.loads(PREVIEW_PATH.read_text(encoding="utf-8"))
    with zipfile.ZipFile(ZIP_PATH) as zip_file:
        db = SessionLocal()
        try:
            uploaded_by = first_user_id(db)
            skipped_result = import_skipped_items(db, zip_file, preview)
            image_result = rewrite_activity_images(db, zip_file, uploaded_by)
            result = {
                "commit": COMMIT,
                "skipped_items": skipped_result,
                "images": image_result,
            }
            if COMMIT:
                db.commit()
            else:
                db.rollback()
            RESULT_PATH.write_text(json.dumps(result, ensure_ascii=False, indent=2), encoding="utf-8")
            print(json.dumps(result, ensure_ascii=False, indent=2))
        except Exception:
            db.rollback()
            raise
        finally:
            db.close()


if __name__ == "__main__":
    main()
