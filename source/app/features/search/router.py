from fastapi import APIRouter, Depends, Query
from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session

from ...core.auth import AuthContext, get_auth_context
from ...core.database import get_db
from ...models import Activity, Area, Note, Playbook, Project, Routine, Task, WorkAsset

router = APIRouter(tags=["search"])


@router.get("/api/search")
def search(
    q: str = Query(default=""),
    limit: int = Query(default=30, ge=1, le=100),
    include_archived: bool = Query(default=False),
    entity_type: str | None = Query(default=None),
    _auth: AuthContext = Depends(get_auth_context),
    db: Session = Depends(get_db),
):
    q = q.strip()
    if len(q) < 2:
        return {"query": q, "total": 0, "results": []}

    pattern = f"%{q.lower()}%"
    per_type = max(5, limit // 7)
    results: list[dict] = []

    def _want(t: str) -> bool:
        return entity_type is None or entity_type == t

    def _active_filter(col, include_archived: bool):
        if include_archived:
            return True
        return col != "archived"

    if _want("project"):
        q_proj = select(Project).where(func.lower(Project.name).like(pattern))
        if not include_archived:
            q_proj = q_proj.where(Project.status != "archived")
        for p in db.scalars(q_proj.order_by(Project.updated_at.desc()).limit(per_type)).all():
            results.append({
                "entity_type": "project",
                "id": p.id,
                "title": p.name,
                "subtitle": p.description[:80] if p.description else "",
                "module": p.module,
                "status": p.status,
                "route": f"/app/{p.module}/projects/{p.id}",
            })

    if _want("task"):
        q_task = select(Task).join(Task.project).where(func.lower(Task.title).like(pattern))
        if not include_archived:
            q_task = q_task.where(Task.status != "archived")
        for t in db.scalars(q_task.order_by(Task.updated_at.desc()).limit(per_type)).all():
            results.append({
                "entity_type": "task",
                "id": t.id,
                "title": t.title,
                "subtitle": t.project.name if t.project else "",
                "module": t.project.module if t.project else "workspace",
                "status": t.status,
                "project_id": t.project_id,
                "route": f"/app/{t.project.module if t.project else 'workspace'}/tasks/{t.id}",
            })

    if _want("activity"):
        q_act = select(Activity).where(func.lower(Activity.title).like(pattern))
        if not include_archived:
            q_act = q_act.where(Activity.status != "archived")
        for a in db.scalars(q_act.order_by(Activity.updated_at.desc()).limit(per_type)).all():
            results.append({
                "entity_type": "activity",
                "id": a.id,
                "title": a.title,
                "subtitle": a.activity_type,
                "module": a.module,
                "status": a.status,
                "route": f"/app/{a.module}/activities/{a.id}",
            })

    if _want("area"):
        q_area = select(Area).where(func.lower(Area.name).like(pattern))
        if not include_archived:
            q_area = q_area.where(Area.status != "archived")
        for a in db.scalars(q_area.order_by(Area.updated_at.desc()).limit(per_type)).all():
            results.append({
                "entity_type": "area",
                "id": a.id,
                "title": a.name,
                "subtitle": a.purpose[:80] if a.purpose else "",
                "module": a.module,
                "status": a.status,
                "route": f"/app/areas-routines/areas/{a.id}",
            })

    if _want("routine"):
        q_rout = select(Routine).where(func.lower(Routine.title).like(pattern))
        if not include_archived:
            q_rout = q_rout.where(Routine.status != "archived")
        for r in db.scalars(q_rout.order_by(Routine.updated_at.desc()).limit(per_type)).all():
            results.append({
                "entity_type": "routine",
                "id": r.id,
                "title": r.title,
                "subtitle": r.cadence,
                "module": r.module,
                "status": r.status,
                "route": f"/app/areas-routines/routines/{r.id}",
            })

    if _want("playbook"):
        q_pb = select(Playbook).where(func.lower(Playbook.title).like(pattern))
        if not include_archived:
            q_pb = q_pb.where(Playbook.status != "archived")
        for p in db.scalars(q_pb.order_by(Playbook.updated_at.desc()).limit(per_type)).all():
            results.append({
                "entity_type": "playbook",
                "id": p.id,
                "title": p.title,
                "subtitle": p.purpose[:80] if p.purpose else "",
                "module": p.module,
                "status": p.status,
                "route": f"/app/areas-routines/playbooks/{p.id}",
            })

    if _want("note"):
        q_note = select(Note).where(
            or_(func.lower(Note.title).like(pattern), func.lower(Note.content).like(pattern))
        )
        if not include_archived:
            q_note = q_note.where(Note.status != "archived")
        for n in db.scalars(q_note.order_by(Note.updated_at.desc()).limit(per_type)).all():
            results.append({
                "entity_type": "note",
                "id": n.id,
                "title": n.title,
                "subtitle": (n.content or "")[:80],
                "content": (n.content or "")[:200],
                "module": "ardnotes",
                "status": n.status,
                "route": None,
            })

    return {"query": q, "total": len(results), "results": results}
