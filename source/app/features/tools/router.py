from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session

from ...core.auth import AuthContext, get_auth_context, require_csrf
from ...core.database import get_db
from ...core.schemas import ToolShortcutIn
from ...core.serializers import serialize_tool
from ...models import ToolShortcut

router = APIRouter(tags=["tools"])


@router.get("/api/tools")
def list_tools(_auth: AuthContext = Depends(get_auth_context), db: Session = Depends(get_db)):
    items = db.scalars(select(ToolShortcut).order_by(ToolShortcut.sort_order, ToolShortcut.id)).all()
    return {"tools": [serialize_tool(item) for item in items]}


@router.post("/api/tools")
def create_tool(payload: ToolShortcutIn, _auth: AuthContext = Depends(require_csrf), db: Session = Depends(get_db)):
    item = ToolShortcut(**payload.model_dump())
    db.add(item)
    db.commit()
    db.refresh(item)
    return serialize_tool(item)

@router.put("/api/tools/{item_id}")
def update_tool(item_id: int, payload: ToolShortcutIn, _auth: AuthContext = Depends(require_csrf), db: Session = Depends(get_db)):
    item = db.get(ToolShortcut, item_id)
    if not item:
        raise HTTPException(404, "Tool tidak ditemukan")
    for key, value in payload.model_dump().items():
        setattr(item, key, value)
    db.commit()
    return serialize_tool(item)

@router.delete("/api/tools/{item_id}")
def delete_tool(item_id: int, _auth: AuthContext = Depends(require_csrf), db: Session = Depends(get_db)):
    item = db.get(ToolShortcut, item_id)
    if not item:
        raise HTTPException(404, "Tool tidak ditemukan")
    db.delete(item)
    db.commit()
    return {"ok": True}
