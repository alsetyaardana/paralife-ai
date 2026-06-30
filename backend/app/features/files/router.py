from datetime import datetime, timezone
from pathlib import Path

from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile
from fastapi.responses import FileResponse
from sqlalchemy import select
from sqlalchemy.orm import Session

from ...core.attachments import is_previewable, store_upload
from ...core.auth import AuthContext, get_auth_context, require_csrf
from ...core.config import get_settings
from ...core.database import get_db
from ...core.helpers import (
    attachment_path, entity_or_404, note_image_display_name, work_asset_path
)
from ...core.schemas import WorkAssetIn
from ...core.serializers import attachment_json, serialize_work_asset
from ...models import Attachment, Note, Project, WorkAsset

settings = get_settings()
router = APIRouter(tags=["files"])


@router.get("/api/attachments")
def list_attachments(entity_type: str, entity_id: int, _auth: AuthContext = Depends(get_auth_context), db: Session = Depends(get_db)):
    entity_or_404(db, entity_type, entity_id)
    items = db.scalars(
        select(Attachment)
        .where(Attachment.entity_type == entity_type, Attachment.entity_id == entity_id)
        .order_by(Attachment.created_at.desc())
    ).all()
    return [attachment_json(item) for item in items]


@router.post("/api/attachments")
async def upload_attachment(
    entity_type: str = Form(...),
    entity_id: int = Form(...),
    file: UploadFile = File(...),
    auth: AuthContext = Depends(require_csrf),
    db: Session = Depends(get_db),
):
    entity_or_404(db, entity_type, entity_id)
    now = datetime.now(timezone.utc).replace(tzinfo=None)
    relative_dir = Path(str(now.year), f"{now.month:02d}")
    stored = await store_upload(file, Path(settings.upload_dir) / relative_dir)
    item = Attachment(
        id=stored["id"],
        entity_type=entity_type,
        entity_id=entity_id,
        original_name=note_image_display_name(db, entity_type, entity_id, stored["mime_type"], stored["original_name"]),
        stored_name=stored["stored_name"],
        relative_path=str(relative_dir / stored["stored_name"]),
        mime_type=stored["mime_type"],
        file_size=stored["file_size"],
        uploaded_by=auth.user.id,
    )
    db.add(item)
    try:
        db.commit()
        db.refresh(item)
    except Exception:
        db.rollback()
        stored["path"].unlink(missing_ok=True)
        raise
    return attachment_json(item)


@router.get("/api/attachments/{attachment_id}/preview")
def preview_attachment(attachment_id: str, _auth: AuthContext = Depends(get_auth_context), db: Session = Depends(get_db)):
    item = db.get(Attachment, attachment_id)
    if not item:
        raise HTTPException(404, "Attachment tidak ditemukan")
    if not is_previewable(item.mime_type):
        raise HTTPException(415, "File tidak mendukung preview")
    return FileResponse(
        attachment_path(item), media_type=item.mime_type, filename=item.original_name, content_disposition_type="inline"
    )


@router.get("/api/attachments/{attachment_id}/download")
def download_attachment(attachment_id: str, _auth: AuthContext = Depends(get_auth_context), db: Session = Depends(get_db)):
    item = db.get(Attachment, attachment_id)
    if not item:
        raise HTTPException(404, "Attachment tidak ditemukan")
    return FileResponse(
        attachment_path(item), media_type=item.mime_type, filename=item.original_name, content_disposition_type="attachment"
    )


@router.delete("/api/attachments/{attachment_id}")
def delete_attachment(attachment_id: str, _auth: AuthContext = Depends(require_csrf), db: Session = Depends(get_db)):
    item = db.get(Attachment, attachment_id)
    if not item:
        raise HTTPException(404, "Attachment tidak ditemukan")
    try:
        attachment_path(item).unlink(missing_ok=True)
    except HTTPException:
        pass
    db.delete(item)
    db.commit()
    return {"ok": True}


def validate_work_asset_payload(payload: WorkAssetIn, db: Session) -> None:
    if payload.asset_type not in {"deck", "datasheet", "document", "image", "link", "other"}:
        raise HTTPException(400, "Tipe asset tidak valid")
    if payload.status not in {"ready", "draft", "archived"}:
        raise HTTPException(400, "Status asset tidak valid")
    if payload.related_module and payload.related_module not in {"workspace", "ardspace"}:
        raise HTTPException(400, "Area terkait tidak valid")
    if payload.related_project_id and not db.get(Project, payload.related_project_id):
        raise HTTPException(400, "Project terkait tidak ditemukan")


@router.get("/api/work-assets")
def list_work_assets(
    asset_type: str | None = None,
    status: str | None = None,
    related_module: str | None = None,
    q: str | None = None,
    _auth: AuthContext = Depends(get_auth_context),
    db: Session = Depends(get_db),
):
    query = select(WorkAsset)
    if asset_type:
        query = query.where(WorkAsset.asset_type == asset_type)
    if status:
        query = query.where(WorkAsset.status == status)
    if related_module:
        query = query.where(WorkAsset.related_module == related_module)
    if q:
        like = f"%{q}%"
        query = query.where(WorkAsset.title.ilike(like) | WorkAsset.description.ilike(like) | WorkAsset.tags.ilike(like))
    query = query.order_by(WorkAsset.created_at.desc())
    items = db.scalars(query).all()
    return {"work_assets": [serialize_work_asset(item) for item in items]}


@router.get("/api/work-assets/{item_id}")
def get_work_asset(item_id: int, _auth: AuthContext = Depends(get_auth_context), db: Session = Depends(get_db)):
    item = db.get(WorkAsset, item_id)
    if not item:
        raise HTTPException(404, "Asset tidak ditemukan")
    return serialize_work_asset(item)


@router.post("/api/work-assets")
async def create_work_asset(
    title: str = Form(...),
    asset_type: str = Form("deck"),
    category: str = Form(""),
    tags: str = Form(""),
    description: str = Form(""),
    related_module: str = Form(""),
    related_project_id: int | None = Form(None),
    status: str = Form("ready"),
    file: UploadFile = File(...),
    auth: AuthContext = Depends(require_csrf),
    db: Session = Depends(get_db),
):
    payload = WorkAssetIn(
        title=title,
        asset_type=asset_type,
        category=category,
        tags=tags,
        description=description,
        related_module=related_module,
        related_project_id=related_project_id,
        status=status,
    )
    validate_work_asset_payload(payload, db)
    now = datetime.now(timezone.utc).replace(tzinfo=None)
    relative_dir = Path("worknowledge", str(now.year), f"{now.month:02d}")
    stored = await store_upload(file, Path(settings.upload_dir) / relative_dir)
    item = WorkAsset(
        **payload.model_dump(),
        original_name=stored["original_name"],
        stored_name=stored["stored_name"],
        relative_path=str(relative_dir / stored["stored_name"]),
        mime_type=stored["mime_type"],
        file_size=stored["file_size"],
        uploaded_by=auth.user.id,
    )
    db.add(item)
    try:
        db.commit()
        db.refresh(item)
    except Exception:
        db.rollback()
        stored["path"].unlink(missing_ok=True)
        raise
    return serialize_work_asset(item)


@router.put("/api/work-assets/{item_id}")
def update_work_asset(item_id: int, payload: WorkAssetIn, _auth: AuthContext = Depends(require_csrf), db: Session = Depends(get_db)):
    item = db.get(WorkAsset, item_id)
    if not item:
        raise HTTPException(404, "Asset tidak ditemukan")
    validate_work_asset_payload(payload, db)
    for key, value in payload.model_dump().items():
        setattr(item, key, value)
    db.commit()
    return serialize_work_asset(item)


@router.delete("/api/work-assets/{item_id}")
def delete_work_asset(item_id: int, _auth: AuthContext = Depends(require_csrf), db: Session = Depends(get_db)):
    item = db.get(WorkAsset, item_id)
    if not item:
        raise HTTPException(404, "Asset tidak ditemukan")
    try:
        work_asset_path(item).unlink(missing_ok=True)
    except HTTPException:
        pass
    db.delete(item)
    db.commit()
    return {"ok": True}


@router.get("/api/work-assets/{item_id}/preview")
def preview_work_asset(item_id: int, _auth: AuthContext = Depends(get_auth_context), db: Session = Depends(get_db)):
    item = db.get(WorkAsset, item_id)
    if not item:
        raise HTTPException(404, "Asset tidak ditemukan")
    if not is_previewable(item.mime_type):
        raise HTTPException(415, "File belum mendukung preview browser")
    return FileResponse(work_asset_path(item), media_type=item.mime_type, filename=item.original_name, content_disposition_type="inline")


@router.get("/api/work-assets/{item_id}/download")
def download_work_asset(item_id: int, _auth: AuthContext = Depends(get_auth_context), db: Session = Depends(get_db)):
    item = db.get(WorkAsset, item_id)
    if not item:
        raise HTTPException(404, "Asset tidak ditemukan")
    return FileResponse(work_asset_path(item), media_type=item.mime_type, filename=item.original_name, content_disposition_type="attachment")


@router.get("/media/{attachment_id}")
def public_media(attachment_id: str, db: Session = Depends(get_db)):
    item = db.get(Attachment, attachment_id)
    if not item or item.entity_type != "note":
        raise HTTPException(404, "Media tidak ditemukan")
    note = db.get(Note, item.entity_id)
    if not note or note.status != "published" or note.visibility != "public":
        raise HTTPException(404, "Media tidak ditemukan")
    disposition = "inline" if is_previewable(item.mime_type) else "attachment"
    return FileResponse(attachment_path(item), media_type=item.mime_type, filename=item.original_name, content_disposition_type=disposition)
