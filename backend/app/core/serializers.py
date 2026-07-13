from datetime import date, datetime
from ..models import (
    Category, Task, Project, Activity, Area, Routine, Playbook,
    RoutineLog, NoteCategory, Note, Attachment, WorkAsset, ToolShortcut, FocusSession,
)
from .attachments import is_previewable


from .helpers import d, dt


def serialize_category(item: Category) -> dict:
    return {"id": item.id, "module": item.module, "name": item.name, "color": item.color, "sort_order": item.sort_order}


def serialize_task(item: Task) -> dict:
    return {
        "id": item.id,
        "project_id": item.project_id,
        "activity_type": item.activity_type,
        "title": item.title,
        "notes": item.notes,
        "quadrant": item.quadrant,
        "status": item.status,
        "progress": item.progress,
        "deadline": d(item.deadline),
        "timebox_date": d(item.timebox_date),
        "timebox_start": item.timebox_start,
        "timebox_end": item.timebox_end,
        "estimate_minutes": item.estimate_minutes,
        "actual_minutes": item.actual_minutes,
        "original_scheduled_date": d(item.original_scheduled_date),
        "deferred_at": dt(item.deferred_at),
        "rescheduled_date": d(item.rescheduled_date),
        "completed_at": dt(item.completed_at),
        "created_at": dt(item.created_at),
        "updated_at": dt(item.updated_at),
    }


def serialize_project(item: Project) -> dict:
    return {
        "id": item.id,
        "module": item.module,
        "category_id": item.category_id,
        "name": item.name,
        "description": item.description,
        "deadline": d(item.deadline),
        "status": item.status,
        "sort_order": item.sort_order,
        "tasks": [serialize_task(task) for task in item.tasks],
        "created_at": dt(item.created_at),
        "updated_at": dt(item.updated_at),
    }


def serialize_activity(item: Activity) -> dict:
    return {
        "id": item.id,
        "module": item.module,
        "category_id": item.category_id,
        "activity_type": item.activity_type,
        "title": item.title,
        "notes": item.notes,
        "outcome": item.outcome,
        "quadrant": item.quadrant,
        "status": item.status,
        "deadline": d(item.deadline),
        "timebox_date": d(item.timebox_date),
        "timebox_start": item.timebox_start,
        "timebox_end": item.timebox_end,
        "estimate_minutes": item.estimate_minutes,
        "actual_minutes": item.actual_minutes,
        "original_scheduled_date": d(item.original_scheduled_date),
        "deferred_at": dt(item.deferred_at),
        "rescheduled_date": d(item.rescheduled_date),
        "completed_at": dt(item.completed_at),
        "created_at": dt(item.created_at),
        "updated_at": dt(item.updated_at),
    }


def serialize_area(item: Area) -> dict:
    return {
        "id": item.id,
        "module": item.module,
        "name": item.name,
        "purpose": item.purpose,
        "color": item.color,
        "status": item.status,
        "sort_order": item.sort_order,
        "created_at": dt(item.created_at),
        "updated_at": dt(item.updated_at),
    }


def serialize_routine(item: Routine) -> dict:
    return {
        "id": item.id,
        "area_id": item.area_id,
        "module": item.module,
        "title": item.title,
        "description": item.description,
        "cadence": item.cadence,
        "days": item.days,
        "time_window": item.time_window,
        "estimate_minutes": item.estimate_minutes,
        "checklist": item.checklist,
        "status": item.status,
        "last_done_date": d(item.last_done_date),
        "sort_order": item.sort_order,
        "created_at": dt(item.created_at),
        "updated_at": dt(item.updated_at),
    }


def serialize_playbook(item: Playbook) -> dict:
    return {
        "id": item.id,
        "area_id": item.area_id,
        "module": item.module,
        "title": item.title,
        "purpose": item.purpose,
        "trigger_context": item.trigger_context,
        "checklist": item.checklist,
        "expected_output": item.expected_output,
        "default_task_pattern": item.default_task_pattern,
        "status": item.status,
        "version": item.version,
        "change_note": item.change_note,
        "sort_order": item.sort_order,
        "created_at": dt(item.created_at),
        "updated_at": dt(item.updated_at),
    }


def serialize_routine_log(item: RoutineLog) -> dict:
    return {
        "id": item.id,
        "routine_id": item.routine_id,
        "done_date": d(item.done_date),
        "notes": item.notes,
        "created_at": dt(item.created_at),
    }


def serialize_note_category(item: NoteCategory) -> dict:
    return {"id": item.id, "name": item.name, "color": item.color}


def serialize_note(item: Note) -> dict:
    return {
        "id": item.id,
        "category_id": item.category_id,
        "entry_type": item.entry_type,
        "title": item.title,
        "slug": item.slug,
        "content": item.content,
        "keywords": item.keywords,
        "status": item.status,
        "visibility": item.visibility,
        "note_date": d(item.note_date),
        "published_at": dt(item.published_at),
        "created_at": dt(item.created_at),
        "updated_at": dt(item.updated_at),
    }


def attachment_json(item: Attachment) -> dict:
    return {
        "id": item.id,
        "entity_type": item.entity_type,
        "entity_id": item.entity_id,
        "original_name": item.original_name,
        "mime_type": item.mime_type,
        "file_size": item.file_size,
        "previewable": is_previewable(item.mime_type),
        "preview_url": f"/api/attachments/{item.id}/preview",
        "download_url": f"/api/attachments/{item.id}/download",
        "public_url": f"/media/{item.id}",
        "created_at": dt(item.created_at),
    }


def serialize_work_asset(item: WorkAsset) -> dict:
    return {
        "id": item.id,
        "title": item.title,
        "asset_type": item.asset_type,
        "category": item.category,
        "tags": item.tags,
        "description": item.description,
        "related_module": item.related_module,
        "related_project_id": item.related_project_id,
        "status": item.status,
        "original_name": item.original_name,
        "mime_type": item.mime_type,
        "file_size": item.file_size,
        "previewable": is_previewable(item.mime_type),
        "preview_url": f"/api/work-assets/{item.id}/preview",
        "download_url": f"/api/work-assets/{item.id}/download",
        "created_at": dt(item.created_at),
        "updated_at": dt(item.updated_at),
    }


def serialize_tool(item: ToolShortcut) -> dict:
    return {"id": item.id, "title": item.title, "icon": item.icon, "url": item.url, "sort_order": item.sort_order}


def serialize_focus_session(item: FocusSession) -> dict:
    return {
        "id": item.id,
        "entity_type": item.entity_type,
        "entity_id": item.entity_id,
        "started_at": dt(item.started_at),
        "ended_at": dt(item.ended_at),
        "duration_seconds": item.duration_seconds,
        "note": item.note,
        "created_at": dt(item.created_at),
    }
