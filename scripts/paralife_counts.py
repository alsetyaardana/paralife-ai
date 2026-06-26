from sqlalchemy import create_engine, func, select
from sqlalchemy.orm import Session

from app.models import Activity, Attachment, Note, NoteCategory, Project, Task


engine = create_engine("sqlite:////app/data/kendali.db")

with Session(engine) as db:
    print("projects_total", db.scalar(select(func.count()).select_from(Project)))
    print("projects_ardspace", db.scalar(select(func.count()).select_from(Project).where(Project.module == "ardspace")))
    print("tasks_total", db.scalar(select(func.count()).select_from(Task)))
    print("activities_total", db.scalar(select(func.count()).select_from(Activity)))
    print("activities_ardspace", db.scalar(select(func.count()).select_from(Activity).where(Activity.module == "ardspace")))
    print("notes_total", db.scalar(select(func.count()).select_from(Note)))
    print("note_categories_total", db.scalar(select(func.count()).select_from(NoteCategory)))
    print("note_attachments_total", db.scalar(select(func.count()).select_from(Attachment).where(Attachment.entity_type == "note")))
    print(
        "ardspace_projects_by_status",
        db.execute(select(Project.status, func.count()).where(Project.module == "ardspace").group_by(Project.status)).all(),
    )
    print("tasks_by_status", db.execute(select(Task.status, func.count()).group_by(Task.status)).all())
    print("notes_by_status", db.execute(select(Note.status, func.count()).group_by(Note.status)).all())
    print(
        "ardspace_activities_by_status",
        db.execute(select(Activity.status, func.count()).where(Activity.module == "ardspace").group_by(Activity.status)).all(),
    )
