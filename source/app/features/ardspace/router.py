from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import select
from sqlalchemy.orm import Session

from ...core.auth import AuthContext, get_auth_context, require_csrf
from ...core.database import get_db
from ...core.helpers import validate_module
from ...core.schemas import AreaIn, PlaybookIn, RoutineCompleteIn, RoutineIn
from ...core.serializers import serialize_area, serialize_playbook, serialize_routine, serialize_routine_log
from ...models import Area, Playbook, Routine, RoutineLog

router = APIRouter(tags=["ardspace"])


# ── Read endpoints ────────────────────────────────────────────────────────────

@router.get("/api/areas")
def list_areas_all(
    module: str | None = Query(default=None),
    status: str | None = Query(default=None),
    _auth: AuthContext = Depends(get_auth_context),
    db: Session = Depends(get_db),
):
    q = select(Area).order_by(Area.sort_order, Area.id)
    if module:
        q = q.where(Area.module == module)
    if status:
        q = q.where(Area.status == status)
    return {"areas": [serialize_area(a) for a in db.scalars(q).all()]}


@router.get("/api/areas/{item_id}")
def get_area(item_id: int, _auth: AuthContext = Depends(get_auth_context), db: Session = Depends(get_db)):
    item = db.get(Area, item_id)
    if not item:
        raise HTTPException(404, "Area tidak ditemukan")
    routines = db.scalars(select(Routine).where(Routine.area_id == item_id).order_by(Routine.sort_order, Routine.id)).all()
    playbooks = db.scalars(select(Playbook).where(Playbook.area_id == item_id).order_by(Playbook.sort_order, Playbook.id)).all()
    data = serialize_area(item)
    data["routines"] = [serialize_routine(r) for r in routines]
    data["playbooks"] = [serialize_playbook(p) for p in playbooks]
    return data


@router.get("/api/routines")
def list_routines_all(
    module: str | None = Query(default=None),
    status: str | None = Query(default=None),
    area_id: int | None = Query(default=None),
    _auth: AuthContext = Depends(get_auth_context),
    db: Session = Depends(get_db),
):
    q = select(Routine).order_by(Routine.sort_order, Routine.id)
    if module:
        q = q.where(Routine.module == module)
    if status:
        q = q.where(Routine.status == status)
    if area_id is not None:
        q = q.where(Routine.area_id == area_id)
    return {"routines": [serialize_routine(r) for r in db.scalars(q).all()]}


@router.get("/api/routines/{item_id}")
def get_routine(item_id: int, _auth: AuthContext = Depends(get_auth_context), db: Session = Depends(get_db)):
    item = db.get(Routine, item_id)
    if not item:
        raise HTTPException(404, "Routine tidak ditemukan")
    return serialize_routine(item)


@router.get("/api/playbooks")
def list_playbooks(
    module: str | None = Query(default=None),
    status: str | None = Query(default=None),
    area_id: int | None = Query(default=None),
    _auth: AuthContext = Depends(get_auth_context),
    db: Session = Depends(get_db),
):
    q = select(Playbook).order_by(Playbook.sort_order, Playbook.id)
    if module:
        q = q.where(Playbook.module == module)
    if status:
        q = q.where(Playbook.status == status)
    if area_id is not None:
        q = q.where(Playbook.area_id == area_id)
    return {"playbooks": [serialize_playbook(p) for p in db.scalars(q).all()]}


@router.get("/api/playbooks/{item_id}")
def get_playbook(item_id: int, _auth: AuthContext = Depends(get_auth_context), db: Session = Depends(get_db)):
    item = db.get(Playbook, item_id)
    if not item:
        raise HTTPException(404, "Playbook tidak ditemukan")
    return serialize_playbook(item)

def ensure_routine_area(db: Session, module: str, area_id: int | None) -> None:
    if area_id is None:
        return
    area = db.get(Area, area_id)
    if not area or area.module != module:
        raise HTTPException(400, "Area tidak valid")

def ensure_playbook_payload(payload: PlaybookIn, db: Session) -> None:
    if payload.module != "workspace":
        raise HTTPException(400, "Playbook v1 hanya mendukung Workspace")
    if payload.status not in {"active", "paused", "archived"}:
        raise HTTPException(400, "Status playbook tidak valid")
    if payload.area_id is not None:
        area = db.get(Area, payload.area_id)
        if not area or area.module != "workspace":
            raise HTTPException(400, "Area playbook harus Workspace")

def normalize_routine_days(cadence: str, days: str) -> str:
    if cadence == "daily":
        return ""
    if cadence == "weekday":
        return "1,2,3,4,5"
    values = []
    for raw in (days or "").split(","):
        raw = raw.strip()
        if raw == "":
            continue
        if raw not in {"0", "1", "2", "3", "4", "5", "6"}:
            raise HTTPException(400, "Hari routine custom tidak valid")
        if raw not in values:
            values.append(raw)
    if cadence in {"weekly", "custom"} and not values:
        raise HTTPException(400, "Pilih minimal satu hari untuk cadence ini")
    return ",".join(values)

@router.get("/api/ardspace/areas")
def list_areas(_auth: AuthContext = Depends(get_auth_context), db: Session = Depends(get_db)):
    items = db.scalars(
        select(Area).where(Area.module == "ardspace").order_by(Area.sort_order, Area.id)
    ).all()
    return {"areas": [serialize_area(a) for a in items]}

@router.post("/api/areas")
def create_area(payload: AreaIn, _auth: AuthContext = Depends(require_csrf), db: Session = Depends(get_db)):
    validate_module(payload.module)
    if payload.status not in {"active", "paused", "archived"}:
        raise HTTPException(400, "Status area tidak valid")
    item = Area(**payload.model_dump())
    db.add(item)
    db.commit()
    db.refresh(item)
    return serialize_area(item)

@router.put("/api/areas/{item_id}")
def update_area(item_id: int, payload: AreaIn, _auth: AuthContext = Depends(require_csrf), db: Session = Depends(get_db)):
    item = db.get(Area, item_id)
    if not item:
        raise HTTPException(404, "Area tidak ditemukan")
    validate_module(payload.module)
    if payload.status not in {"active", "paused", "archived"}:
        raise HTTPException(400, "Status area tidak valid")
    for key, value in payload.model_dump().items():
        setattr(item, key, value)
    db.commit()
    return serialize_area(item)

@router.delete("/api/areas/{item_id}")
def delete_area(item_id: int, _auth: AuthContext = Depends(require_csrf), db: Session = Depends(get_db)):
    item = db.get(Area, item_id)
    if not item:
        raise HTTPException(404, "Area tidak ditemukan")
    db.delete(item)
    db.commit()
    return {"ok": True}

@router.post("/api/playbooks")
def create_playbook(payload: PlaybookIn, _auth: AuthContext = Depends(require_csrf), db: Session = Depends(get_db)):
    ensure_playbook_payload(payload, db)
    data = payload.model_dump()
    data["module"] = "workspace"
    data["version"] = 1
    item = Playbook(**data)
    db.add(item)
    db.commit()
    db.refresh(item)
    return serialize_playbook(item)

@router.put("/api/playbooks/{item_id}")
def update_playbook(item_id: int, payload: PlaybookIn, _auth: AuthContext = Depends(require_csrf), db: Session = Depends(get_db)):
    item = db.get(Playbook, item_id)
    if not item:
        raise HTTPException(404, "Playbook tidak ditemukan")
    ensure_playbook_payload(payload, db)
    data = payload.model_dump()
    data["module"] = "workspace"
    for key, value in data.items():
        setattr(item, key, value)
    item.version = int(item.version or 1) + 1
    db.commit()
    return serialize_playbook(item)

@router.delete("/api/playbooks/{item_id}")
def delete_playbook(item_id: int, _auth: AuthContext = Depends(require_csrf), db: Session = Depends(get_db)):
    item = db.get(Playbook, item_id)
    if not item:
        raise HTTPException(404, "Playbook tidak ditemukan")
    db.delete(item)
    db.commit()
    return {"ok": True}

@router.post("/api/routines")
def create_routine(payload: RoutineIn, _auth: AuthContext = Depends(require_csrf), db: Session = Depends(get_db)):
    validate_module(payload.module)
    if payload.cadence not in {"daily", "weekly", "weekday", "custom"}:
        raise HTTPException(400, "Cadence routine tidak valid")
    if payload.status not in {"active", "paused", "archived"}:
        raise HTTPException(400, "Status routine tidak valid")
    ensure_routine_area(db, payload.module, payload.area_id)
    data = payload.model_dump()
    data["days"] = normalize_routine_days(payload.cadence, payload.days)
    item = Routine(**data)
    db.add(item)
    db.commit()
    db.refresh(item)
    return serialize_routine(item)

@router.put("/api/routines/{item_id}")
def update_routine(item_id: int, payload: RoutineIn, _auth: AuthContext = Depends(require_csrf), db: Session = Depends(get_db)):
    item = db.get(Routine, item_id)
    if not item:
        raise HTTPException(404, "Routine tidak ditemukan")
    validate_module(payload.module)
    if payload.cadence not in {"daily", "weekly", "weekday", "custom"}:
        raise HTTPException(400, "Cadence routine tidak valid")
    if payload.status not in {"active", "paused", "archived"}:
        raise HTTPException(400, "Status routine tidak valid")
    ensure_routine_area(db, payload.module, payload.area_id)
    data = payload.model_dump()
    data["days"] = normalize_routine_days(payload.cadence, payload.days)
    for key, value in data.items():
        setattr(item, key, value)
    db.commit()
    return serialize_routine(item)

@router.delete("/api/routines/{item_id}")
def delete_routine(item_id: int, _auth: AuthContext = Depends(require_csrf), db: Session = Depends(get_db)):
    item = db.get(Routine, item_id)
    if not item:
        raise HTTPException(404, "Routine tidak ditemukan")
    db.delete(item)
    db.commit()
    return {"ok": True}

@router.post("/api/routines/{item_id}/complete")
def complete_routine(item_id: int, payload: RoutineCompleteIn, _auth: AuthContext = Depends(require_csrf), db: Session = Depends(get_db)):
    item = db.get(Routine, item_id)
    if not item:
        raise HTTPException(404, "Routine tidak ditemukan")
    existing = db.scalar(select(RoutineLog).where(RoutineLog.routine_id == item_id, RoutineLog.done_date == payload.done_date))
    if existing:
        existing.notes = payload.notes
    else:
        db.add(RoutineLog(routine_id=item_id, done_date=payload.done_date, notes=payload.notes))
    item.last_done_date = payload.done_date
    db.commit()
    return serialize_routine(item)

@router.delete("/api/routines/{item_id}/complete")
def uncomplete_routine(
    item_id: int,
    date: str = Query(..., description="YYYY-MM-DD"),
    _auth: AuthContext = Depends(require_csrf),
    db: Session = Depends(get_db),
):
    item = db.get(Routine, item_id)
    if not item:
        raise HTTPException(404, "Routine tidak ditemukan")
    log = db.scalar(
        select(RoutineLog).where(RoutineLog.routine_id == item_id, RoutineLog.done_date == date)
    )
    if log:
        db.delete(log)
        db.flush()
    latest = db.scalar(
        select(RoutineLog)
        .where(RoutineLog.routine_id == item_id)
        .order_by(RoutineLog.done_date.desc())
    )
    item.last_done_date = latest.done_date if latest else None
    db.commit()
    return serialize_routine(item)

@router.get("/api/routines/{item_id}/logs")
def routine_logs(item_id: int, _auth: AuthContext = Depends(get_auth_context), db: Session = Depends(get_db)):
    item = db.get(Routine, item_id)
    if not item:
        raise HTTPException(404, "Routine tidak ditemukan")
    logs = db.scalars(
        select(RoutineLog)
        .where(RoutineLog.routine_id == item_id)
        .order_by(RoutineLog.done_date.desc())
        .limit(30)
    ).all()
    return {"logs": [serialize_routine_log(l) for l in logs]}
