from fastapi import APIRouter, Depends, Query
from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session

from ...core.auth import AuthContext, get_auth_context
from ...core.database import get_db
from ...models import Activity, Note, Project, Routine, Task

router = APIRouter(tags=["search"])


@router.get("/api/search")
def search(
    q: str = Query(default=""),
    limit: int = Query(default=20, ge=1, le=50),
    _auth: AuthContext = Depends(get_auth_context),
    db: Session = Depends(get_db),
):
    q = q.strip()
    if len(q) < 2:
        return {"query": q, "total": 0, "results": []}

    pattern = f"%{q.lower()}%"
    per_type = max(3, limit // 5)
    results: list[dict] = []

    for p in db.scalars(
        select(Project)
        .where(func.lower(Project.name).like(pattern), Project.status != "archived")
        .order_by(Project.updated_at.desc())
        .limit(per_type)
    ).all():
        results.append({
            "entity_type": "project",
            "id": p.id,
            "title": p.name,
            "subtitle": f"{p.status} • {p.module}",
            "module": p.module,
            "status": p.status,
        })

    for t in db.scalars(
        select(Task)
        .join(Task.project)
        .where(func.lower(Task.title).like(pattern), Task.status != "archived")
        .order_by(Task.updated_at.desc())
        .limit(per_type)
    ).all():
        results.append({
            "entity_type": "task",
            "id": t.id,
            "title": t.title,
            "subtitle": f"{t.status} • {t.project.name if t.project else ''}",
            "module": t.project.module if t.project else "workspace",
            "status": t.status,
            "project_id": t.project_id,
        })

    for a in db.scalars(
        select(Activity)
        .where(func.lower(Activity.title).like(pattern), Activity.status != "archived")
        .order_by(Activity.updated_at.desc())
        .limit(per_type)
    ).all():
        results.append({
            "entity_type": "activity",
            "id": a.id,
            "title": a.title,
            "subtitle": f"{a.status} • {a.module}",
            "module": a.module,
            "status": a.status,
        })

    for r in db.scalars(
        select(Routine)
        .where(func.lower(Routine.title).like(pattern), Routine.status != "archived")
        .order_by(Routine.updated_at.desc())
        .limit(per_type)
    ).all():
        results.append({
            "entity_type": "routine",
            "id": r.id,
            "title": r.title,
            "subtitle": f"{r.cadence} • {r.module}",
            "module": r.module,
            "status": r.status,
        })

    for n in db.scalars(
        select(Note)
        .where(
            or_(func.lower(Note.title).like(pattern), func.lower(Note.content).like(pattern)),
            Note.status != "archived",
        )
        .order_by(Note.updated_at.desc())
        .limit(per_type)
    ).all():
        results.append({
            "entity_type": "note",
            "id": n.id,
            "title": n.title,
            "subtitle": f"{n.entry_type} • {str(n.note_date)}",
            "status": n.status,
            "content": (n.content or "")[:200],
        })

    return {"query": q, "total": len(results), "results": results}
