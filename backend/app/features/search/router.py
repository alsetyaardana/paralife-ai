from fastapi import APIRouter, Depends, Query
from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session

from ...core.auth import AuthContext, get_auth_context
from ...core.database import get_db
from ...core.helpers import dt
from ...core.schemas import BLOG_ENTRY_TYPES
from ...models import Activity, Area, Note, Playbook, Project, Routine, Task, WorkAsset

router = APIRouter(tags=["search"])


@router.get("/api/search")
def search(
    q: str = Query(default=""),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=20, ge=1, le=100),
    include_completed: bool = Query(default=True),
    include_archived: bool = Query(default=True),
    entity_type: str | None = Query(default=None),
    _auth: AuthContext = Depends(get_auth_context),
    db: Session = Depends(get_db),
):
    q = q.strip()
    if len(q) < 2:
        return {"query": q, "page": page, "page_size": page_size, "total": 0, "total_pages": 0, "results": []}

    pattern = f"%{q.lower()}%"
    # Internal per-entity fetch budget — generous enough that the global
    # sort/paginate below sees a representative set, not a hard result cap.
    results: list[dict] = []

    def _want(t: str) -> bool:
        return entity_type is None or entity_type == t

    if _want("project"):
        q_proj = select(Project).where(func.lower(Project.name).like(pattern))
        if not include_archived:
            q_proj = q_proj.where(Project.status != "archived")
        if not include_completed:
            q_proj = q_proj.where(Project.status != "done")
        for p in db.scalars(q_proj.order_by(Project.updated_at.desc())).all():
            results.append({
                "entity_type": "project",
                "id": p.id,
                "title": p.name,
                "subtitle": p.description[:80] if p.description else "",
                "module": p.module,
                "status": p.status,
                "route": f"/app/{p.module}/projects/{p.id}",
                "updated_at": p.updated_at,
            })

    if _want("task"):
        q_task = select(Task).join(Task.project).where(
            or_(
                func.lower(Task.title).like(pattern),
                func.lower(Task.notes).like(pattern),
                func.lower(Task.outcome).like(pattern),
            )
        )
        if not include_archived:
            q_task = q_task.where(Task.status != "archived")
        if not include_completed:
            q_task = q_task.where(Task.status != "done")
        for t in db.scalars(q_task.order_by(Task.updated_at.desc())).all():
            snippet = t.title
            if q.lower() not in t.title.lower():
                if t.outcome and q.lower() in t.outcome.lower():
                    snippet = t.outcome[:120]
                elif t.notes:
                    snippet = t.notes[:120]
            results.append({
                "entity_type": "task",
                "id": t.id,
                "title": t.title,
                "subtitle": t.project.name if t.project else "",
                "content": snippet,
                "module": t.project.module if t.project else "workspace",
                "status": t.status,
                "project_id": t.project_id,
                "route": f"/app/{t.project.module if t.project else 'workspace'}/tasks/{t.id}",
                "completed_at": dt(t.completed_at),
                "updated_at": t.updated_at,
            })

    if _want("activity"):
        q_act = select(Activity).where(
            or_(
                func.lower(Activity.title).like(pattern),
                func.lower(Activity.notes).like(pattern),
                func.lower(Activity.outcome).like(pattern),
            )
        )
        if not include_archived:
            q_act = q_act.where(Activity.status != "archived")
        if not include_completed:
            q_act = q_act.where(Activity.status != "done")
        for a in db.scalars(q_act.order_by(Activity.updated_at.desc())).all():
            snippet = a.title
            if q.lower() not in a.title.lower():
                if a.outcome and q.lower() in a.outcome.lower():
                    snippet = a.outcome[:120]
                elif a.notes:
                    snippet = a.notes[:120]
            results.append({
                "entity_type": "activity",
                "id": a.id,
                "title": a.title,
                "subtitle": a.activity_type,
                "content": snippet,
                "module": a.module,
                "status": a.status,
                "route": f"/app/{a.module}/activities/{a.id}",
                "completed_at": dt(a.completed_at),
                "updated_at": a.updated_at,
            })

    if _want("area"):
        q_area = select(Area).where(func.lower(Area.name).like(pattern))
        if not include_archived:
            q_area = q_area.where(Area.status != "archived")
        for a in db.scalars(q_area.order_by(Area.updated_at.desc())).all():
            results.append({
                "entity_type": "area",
                "id": a.id,
                "title": a.name,
                "subtitle": a.purpose[:80] if a.purpose else "",
                "module": a.module,
                "status": a.status,
                "route": f"/app/areas-routines/areas/{a.id}",
                "updated_at": a.updated_at,
            })

    if _want("routine"):
        q_rout = select(Routine).where(func.lower(Routine.title).like(pattern))
        if not include_archived:
            q_rout = q_rout.where(Routine.status != "archived")
        for r in db.scalars(q_rout.order_by(Routine.updated_at.desc())).all():
            results.append({
                "entity_type": "routine",
                "id": r.id,
                "title": r.title,
                "subtitle": r.cadence,
                "module": r.module,
                "status": r.status,
                "route": f"/app/areas-routines/routines/{r.id}",
                "updated_at": r.updated_at,
            })

    if _want("playbook"):
        q_pb = select(Playbook).where(func.lower(Playbook.title).like(pattern))
        if not include_archived:
            q_pb = q_pb.where(Playbook.status != "archived")
        for p in db.scalars(q_pb.order_by(Playbook.updated_at.desc())).all():
            results.append({
                "entity_type": "playbook",
                "id": p.id,
                "title": p.title,
                "subtitle": p.purpose[:80] if p.purpose else "",
                "module": p.module,
                "status": p.status,
                "route": f"/app/areas-routines/playbooks/{p.id}",
                "updated_at": p.updated_at,
            })

    if _want("note"):
        q_note = select(Note).where(
            or_(func.lower(Note.title).like(pattern), func.lower(Note.content).like(pattern))
        )
        if not include_archived:
            q_note = q_note.where(Note.status != "archived")
        for n in db.scalars(q_note.order_by(Note.updated_at.desc())).all():
            # entry_type decides the workflow: Blog entries open the Blog
            # detail route, everything else opens the internal Notes route.
            section = "blog" if n.entry_type in BLOG_ENTRY_TYPES else "notes"
            results.append({
                "entity_type": "note",
                "id": n.id,
                "title": n.title,
                "subtitle": (n.content or "")[:80],
                "content": (n.content or "")[:200],
                "module": "ardnotes",
                "status": n.status,
                "content_kind": section,
                "route": f"/app/ardnotes/{section}/{n.id}",
                "updated_at": n.updated_at,
            })

    # Deterministic cross-entity ordering — most recently updated first,
    # tie-broken by entity_type then id so identical timestamps never
    # reshuffle between pages.
    results.sort(key=lambda r: (r["updated_at"], r["entity_type"], r["id"]), reverse=True)
    for r in results:
        r.pop("updated_at", None)

    total = len(results)
    total_pages = (total + page_size - 1) // page_size if total else 0
    effective_page = min(page, total_pages) if total_pages else 1
    start = (effective_page - 1) * page_size
    page_results = results[start:start + page_size]

    return {
        "query": q,
        "page": effective_page,
        "page_size": page_size,
        "total": total,
        "total_pages": total_pages,
        "results": page_results,
    }
