from __future__ import annotations

from fastapi import APIRouter, Depends
from sqlalchemy import select
from sqlalchemy.orm import Session

from ...core.auth import AuthContext, get_auth_context, require_csrf
from ...core.database import get_db
from ...core.schemas import FocusSessionIn
from ...core.serializers import serialize_focus_session
from ...models import FocusSession

router = APIRouter(tags=["focus"])


@router.post("/api/focus/sessions")
def create_focus_session(
    payload: FocusSessionIn,
    _auth: AuthContext = Depends(require_csrf),
    db: Session = Depends(get_db),
):
    item = FocusSession(
        entity_type=payload.entity_type,
        entity_id=payload.entity_id,
        started_at=payload.started_at,
        ended_at=payload.ended_at,
        duration_seconds=payload.duration_seconds,
        note=payload.note,
    )
    db.add(item)
    db.commit()
    db.refresh(item)
    return serialize_focus_session(item)


@router.get("/api/focus/sessions")
def list_focus_sessions(
    _auth: AuthContext = Depends(get_auth_context),
    db: Session = Depends(get_db),
):
    items = db.scalars(
        select(FocusSession)
        .order_by(FocusSession.started_at.desc())
        .limit(20)
    ).all()
    return {"sessions": [serialize_focus_session(item) for item in items]}
