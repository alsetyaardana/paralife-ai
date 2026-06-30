import re
from datetime import datetime, timezone
from pathlib import Path

import httpx
from fastapi import APIRouter, Depends, HTTPException, Request
from fastapi.responses import HTMLResponse
from fastapi.templating import Jinja2Templates
from markdown_it import MarkdownIt
from markupsafe import Markup
from sqlalchemy import select
from sqlalchemy.orm import Session

from ...core.auth import AuthContext, get_auth_context, require_csrf
from ...core.config import get_settings
from ...core.database import get_db
from ...core.helpers import (
    ai_settings_row, attachment_path, delete_entity_attachments,
    slugify, unique_slug, validate_webhook_url, d
)
from ...core.schemas import NoteCategoryIn, NoteIn
from ...core.serializers import attachment_json, serialize_note, serialize_note_category
from ...models import Attachment, Note, NoteCategory

settings = get_settings()
router = APIRouter(tags=["notes"])
BASE_DIR = Path(__file__).resolve().parent.parent.parent
templates = Jinja2Templates(directory=BASE_DIR / "templates")
md = MarkdownIt("commonmark", {"html": False, "linkify": True, "typographer": True, "breaks": True})


def note_attachment_payloads(db: Session, note_id: int, base_url: str) -> list[dict]:
    items = db.scalars(
        select(Attachment)
        .where(Attachment.entity_type == "note", Attachment.entity_id == note_id)
        .order_by(Attachment.created_at.desc())
    ).all()
    payloads = []
    for item in items:
        data = attachment_json(item)
        data["preview_url"] = f"{base_url}{data['preview_url']}"
        data["download_url"] = f"{base_url}{data['download_url']}"
        data["public_url"] = f"{base_url}{data['public_url']}"
        payloads.append(data)
    return payloads


def note_or_404(db: Session, item_id: int) -> Note:
    item = db.get(Note, item_id)
    if not item:
        raise HTTPException(404, "Note tidak ditemukan")
    return item


def ensure_blog_note(item: Note) -> None:
    if item.entry_type not in {"draft_blog", "public_blog"}:
        raise HTTPException(400, "Publish hanya tersedia untuk Blog")


def blog_category_name(item: Note) -> str:
    return item.category.name if item.category else ""


def blog_slug(db: Session, item: Note) -> str:
    proposed = item.slug or item.title
    cleaned = slugify(proposed)
    if cleaned != item.slug:
        item.slug = unique_slug(db, cleaned, ignore_id=item.id)
        db.flush()
    return item.slug


def note_image_attachments(db: Session, note_id: int) -> list[Attachment]:
    return db.scalars(
        select(Attachment)
        .where(
            Attachment.entity_type == "note",
            Attachment.entity_id == note_id,
            Attachment.mime_type.like("image/%"),
        )
        .order_by(Attachment.created_at.asc())
    ).all()


def publish_image_filename(slug: str, index: int, image: Attachment) -> str:
    extension = Path(image.original_name).suffix.lower().lstrip(".")
    if not extension:
        extension = (image.mime_type.split("/", 1)[1] if "/" in image.mime_type else "png").lower()
    if extension == "jpeg":
        extension = "jpg"
    return f"{slug}-{index}.{extension}"


def sync_markdown_image_alt(content: str, image: Attachment, filename: str) -> str:
    # n8n replaces image links by matching the Markdown alt text against the uploaded filename.
    pattern = re.compile(r"!\[[^\]]*]\(([^)]*" + re.escape(image.id) + r"[^)]*)\)")
    content = pattern.sub(lambda match: f"![{filename}]({match.group(1)})", content)
    return content.replace(f"![{image.original_name}](", f"![{filename}](")


def publish_payload(item: Note, slug: str, content: str, image_urls: list[str]) -> dict:
    return {
        "action": "publish",
        "title": item.title,
        "date": d(item.note_date),
        "category": blog_category_name(item),
        "keyword": item.keywords or "",
        "slug": item.slug,
        "content": content,
        "images": image_urls,
    }


async def publish_images_to_n8n(client: httpx.AsyncClient, webhook_url: str, slug: str, images: list[Attachment]) -> tuple[list[str], list[str]]:
    uploaded_urls: list[str] = []
    filenames: list[str] = []
    for index, image in enumerate(images, 1):
        filename = publish_image_filename(slug, index, image)
        filenames.append(filename)
        with attachment_path(image).open("rb") as handle:
            response = await client.post(
                webhook_url,
                params={"type": "image", "slug": slug},
                files={"file": (filename, handle, image.mime_type)},
            )
        response.raise_for_status()
        data = response.json()
        if not data.get("url"):
            raise HTTPException(502, f"n8n image response tidak mengembalikan url untuk {filename}")
        uploaded_urls.append(str(data["url"]))
    return uploaded_urls, filenames


@router.get("/api/notes")
def list_notes(
    entry_type: str | None = None,
    status: str | None = None,
    visibility: str | None = None,
    category_id: int | None = None,
    q: str | None = None,
    _auth: AuthContext = Depends(get_auth_context),
    db: Session = Depends(get_db),
):
    query = select(Note)
    if entry_type:
        query = query.where(Note.entry_type == entry_type)
    if status:
        query = query.where(Note.status == status)
    if visibility:
        query = query.where(Note.visibility == visibility)
    if category_id is not None:
        query = query.where(Note.category_id == category_id)
    if q:
        like = f"%{q}%"
        query = query.where(Note.title.ilike(like) | Note.content.ilike(like) | Note.keywords.ilike(like))
    query = query.order_by(Note.note_date.desc(), Note.created_at.desc())
    items = db.scalars(query).all()
    return {"notes": [serialize_note(item) for item in items]}


@router.get("/api/notes/{item_id}")
def get_note(item_id: int, request: Request, _auth: AuthContext = Depends(get_auth_context), db: Session = Depends(get_db)):
    item = db.get(Note, item_id)
    if not item:
        raise HTTPException(404, "Note tidak ditemukan")
    base_url = str(request.base_url).rstrip("/")
    return {**serialize_note(item), "attachments": note_attachment_payloads(db, item.id, base_url)}


@router.post("/api/note-categories")
def create_note_category(payload: NoteCategoryIn, _auth: AuthContext = Depends(require_csrf), db: Session = Depends(get_db)):
    item = NoteCategory(**payload.model_dump())
    db.add(item)
    db.commit()
    db.refresh(item)
    return serialize_note_category(item)


@router.post("/api/notes")
def create_note(payload: NoteIn, _auth: AuthContext = Depends(require_csrf), db: Session = Depends(get_db)):
    data = payload.model_dump()
    data["slug"] = unique_slug(db, payload.slug or payload.title)
    if payload.status == "published" and payload.visibility == "public":
        data["published_at"] = datetime.now(timezone.utc).replace(tzinfo=None)
    item = Note(**data)
    db.add(item)
    db.commit()
    db.refresh(item)
    return serialize_note(item)


@router.put("/api/notes/{item_id}")
def update_note(item_id: int, payload: NoteIn, _auth: AuthContext = Depends(require_csrf), db: Session = Depends(get_db)):
    item = db.get(Note, item_id)
    if not item:
        raise HTTPException(404, "Note tidak ditemukan")
    data = payload.model_dump()
    data["slug"] = unique_slug(db, payload.slug or payload.title, ignore_id=item_id)
    if payload.status == "published" and payload.visibility == "public" and not item.published_at:
        data["published_at"] = datetime.now(timezone.utc).replace(tzinfo=None)
    if payload.status != "published" or payload.visibility != "public":
        data["published_at"] = None
    for key, value in data.items():
        setattr(item, key, value)
    db.commit()
    return serialize_note(item)


@router.get("/api/notes/{item_id}/preview")
def preview_note(item_id: int, _auth: AuthContext = Depends(get_auth_context), db: Session = Depends(get_db)):
    item = db.get(Note, item_id)
    if not item:
        raise HTTPException(404, "Note tidak ditemukan")
    return {
        "id": item.id,
        "title": item.title,
        "content_html": md.render(item.content or ""),
    }


@router.post("/api/notes/{item_id}/publish")
async def publish_note(
    item_id: int,
    _auth: AuthContext = Depends(require_csrf),
    db: Session = Depends(get_db),
):
    item = note_or_404(db, item_id)
    ensure_blog_note(item)
    row = ai_settings_row(db)
    validate_webhook_url(row.publish_content_webhook_url)
    if not row.publish_content_webhook_url:
        raise HTTPException(409, "Blog Publish Content Webhook URL belum dikonfigurasi")
    validate_webhook_url(row.publish_image_webhook_url)
    if not row.publish_image_webhook_url:
        raise HTTPException(409, "Blog Publish Image Webhook URL belum dikonfigurasi")
    slug = blog_slug(db, item)
    images = note_image_attachments(db, item.id)
    content = item.content or ""
    try:
        async with httpx.AsyncClient(timeout=settings.ai_timeout_seconds) as client:
            image_urls, image_filenames = await publish_images_to_n8n(client, row.publish_image_webhook_url, slug, images)
            for image, filename in zip(images, image_filenames, strict=False):
                content = sync_markdown_image_alt(content, image, filename)
            payload = publish_payload(item, slug, content, image_urls)
            response = await client.post(row.publish_content_webhook_url, json=payload)
        response.raise_for_status()
    except httpx.HTTPStatusError as error:
        raise HTTPException(502, f"n8n publish HTTP {error.response.status_code}: {error.response.text[:500]}") from error
    except httpx.RequestError as error:
        raise HTTPException(502, f"Tidak dapat terhubung ke n8n publish: {error}") from error
    item.status = "published"
    item.visibility = "public"
    if not item.published_at:
        item.published_at = datetime.now(timezone.utc).replace(tzinfo=None)
    db.commit()
    db.refresh(item)
    return {"ok": True, "note": serialize_note(item), "payload": payload, "response": response.text[:1000]}


@router.post("/api/notes/{item_id}/unpublish")
async def unpublish_note(
    item_id: int,
    _auth: AuthContext = Depends(require_csrf),
    db: Session = Depends(get_db),
):
    item = note_or_404(db, item_id)
    ensure_blog_note(item)
    row = ai_settings_row(db)
    validate_webhook_url(row.publish_content_webhook_url)
    if not row.publish_content_webhook_url:
        raise HTTPException(409, "Blog Publish Webhook URL belum dikonfigurasi")
    slug = blog_slug(db, item)
    images = note_image_attachments(db, item.id)
    payload = {
        "action": "unpublish",
        "slug": slug,
        "image_filenames": [publish_image_filename(slug, index, image) for index, image in enumerate(images, 1)],
    }
    try:
        async with httpx.AsyncClient(timeout=settings.ai_timeout_seconds) as client:
            response = await client.post(row.publish_content_webhook_url, json=payload)
        response.raise_for_status()
    except httpx.HTTPStatusError as error:
        raise HTTPException(502, f"n8n unpublish HTTP {error.response.status_code}: {error.response.text[:500]}") from error
    except httpx.RequestError as error:
        raise HTTPException(502, f"Tidak dapat terhubung ke n8n unpublish: {error}") from error
    item.status = "ready"
    item.visibility = "internal"
    item.published_at = None
    db.commit()
    db.refresh(item)
    return {"ok": True, "note": serialize_note(item), "payload": payload, "response": response.text[:1000]}


@router.post("/api/notes/{item_id}/publish-images")
async def publish_note_images(
    item_id: int,
    _auth: AuthContext = Depends(require_csrf),
    db: Session = Depends(get_db),
):
    item = note_or_404(db, item_id)
    ensure_blog_note(item)
    row = ai_settings_row(db)
    validate_webhook_url(row.publish_image_webhook_url)
    if not row.publish_image_webhook_url:
        raise HTTPException(409, "Blog Publish Image Webhook URL belum dikonfigurasi")
    slug = blog_slug(db, item)
    images = note_image_attachments(db, item.id)
    try:
        async with httpx.AsyncClient(timeout=settings.ai_timeout_seconds) as client:
            image_urls, image_filenames = await publish_images_to_n8n(client, row.publish_image_webhook_url, slug, images)
    except httpx.HTTPStatusError as error:
        raise HTTPException(502, f"n8n image HTTP {error.response.status_code}: {error.response.text[:500]}") from error
    except httpx.RequestError as error:
        raise HTTPException(502, f"Tidak dapat terhubung ke n8n image upload: {error}") from error
    return {"ok": True, "images": image_urls, "image_filenames": image_filenames}


@router.post("/api/notes/{item_id}/publish-content")
async def publish_note_content(
    item_id: int,
    _auth: AuthContext = Depends(require_csrf),
    db: Session = Depends(get_db),
):
    item = note_or_404(db, item_id)
    ensure_blog_note(item)
    row = ai_settings_row(db)
    validate_webhook_url(row.publish_content_webhook_url)
    if not row.publish_content_webhook_url:
        raise HTTPException(409, "Blog Publish Webhook URL belum dikonfigurasi")
    slug = blog_slug(db, item)
    images = note_image_attachments(db, item.id)
    content = item.content or ""
    image_filenames = [publish_image_filename(slug, index, image) for index, image in enumerate(images, 1)]
    for image, filename in zip(images, image_filenames, strict=False):
        content = sync_markdown_image_alt(content, image, filename)
    payload = publish_payload(item, slug, content, [])
    try:
        async with httpx.AsyncClient(timeout=settings.ai_timeout_seconds) as client:
            response = await client.post(row.publish_content_webhook_url, json=payload)
        response.raise_for_status()
    except httpx.HTTPStatusError as error:
        raise HTTPException(502, f"n8n publish HTTP {error.response.status_code}: {error.response.text[:500]}") from error
    except httpx.RequestError as error:
        raise HTTPException(502, f"Tidak dapat terhubung ke n8n publish: {error}") from error
    item.status = "published"
    item.visibility = "public"
    if not item.published_at:
        item.published_at = datetime.now(timezone.utc).replace(tzinfo=None)
    db.commit()
    db.refresh(item)
    return {"ok": True, "note": serialize_note(item), "payload": payload, "response": response.text[:1000]}


@router.delete("/api/notes/{item_id}")
def delete_note(item_id: int, _auth: AuthContext = Depends(require_csrf), db: Session = Depends(get_db)):
    item = db.get(Note, item_id)
    if not item:
        raise HTTPException(404, "Note tidak ditemukan")
    delete_entity_attachments(db, "note", item_id)
    db.delete(item)
    db.commit()
    return {"ok": True}


@router.get("/notes", response_class=HTMLResponse)
def public_notes(request: Request, db: Session = Depends(get_db)):
    notes = db.scalars(
        select(Note)
        .where(Note.status == "published", Note.visibility == "public")
        .order_by(Note.published_at.desc(), Note.note_date.desc())
    ).all()
    return templates.TemplateResponse(request, "public_notes.html", {"app_name": settings.app_name, "notes": notes})


@router.get("/notes/{slug}", response_class=HTMLResponse)
def public_note(request: Request, slug: str, db: Session = Depends(get_db)):
    note = db.scalar(
        select(Note).where(Note.slug == slug, Note.status == "published", Note.visibility == "public")
    )
    if not note:
        raise HTTPException(404, "Tulisan tidak ditemukan")
    rendered = Markup(md.render(note.content))
    return templates.TemplateResponse(
        request,
        "public_note.html",
        {"app_name": settings.app_name, "note": note, "rendered": rendered},
    )
