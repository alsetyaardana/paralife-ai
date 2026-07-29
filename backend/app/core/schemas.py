from __future__ import annotations

from datetime import date, datetime
from typing import Literal

from pydantic import BaseModel, Field, field_validator

# Canonical Note.entry_type values — must stay in sync with the ck_note_type
# CHECK constraint in app/models.py. This is the single app-level source of
# truth; do not duplicate this list elsewhere in the backend.
NoteEntryType = Literal["diary", "journal", "insight", "technical", "draft_blog", "public_blog"]

# Workflow classification over the same entity: Notes are internal-only
# ("saya ingin menyimpan ini"), Blog entries are publication-oriented
# ("saya ingin orang lain membaca ini"). Publishing endpoints accept the
# Blog group only.
NOTE_ENTRY_TYPES: frozenset[str] = frozenset({"diary", "journal", "insight", "technical"})
BLOG_ENTRY_TYPES: frozenset[str] = frozenset({"draft_blog", "public_blog"})


class ReportArchiveItem(BaseModel):
    item_type: str
    id: int


class ReportArchiveIn(BaseModel):
    items: list[ReportArchiveItem] = Field(min_length=1, max_length=200)


class CategoryIn(BaseModel):
    module: str = "workspace"
    name: str = Field(min_length=1, max_length=120)
    color: str = "#6C9CFF"


class ProjectIn(BaseModel):
    module: str
    category_id: int | None = None
    name: str = Field(min_length=1, max_length=200)
    description: str = ""
    deadline: date | None = None
    status: str = "active"


class TaskIn(BaseModel):
    # Task module is derived from its Project. This optional assertion lets
    # clients prevent an accidental cross-module Project selection while
    # remaining backward-compatible with Android/older clients that omit it.
    module: str | None = None
    project_id: int
    activity_type: str = "unknown_task"
    title: str = Field(min_length=1, max_length=240)
    notes: str = ""
    outcome: str | None = None
    quadrant: str = "Q2"
    status: str = "todo"
    progress: int = Field(default=0, ge=0, le=100)
    deadline: date | None = None
    timebox_date: date | None = None
    timebox_start: str | None = None
    timebox_end: str | None = None
    estimate_minutes: int = Field(default=0, ge=0)
    actual_minutes: int = Field(default=0, ge=0)

    @field_validator("timebox_end")
    @classmethod
    def end_after_start(cls, value: str | None, info):
        start = info.data.get("timebox_start")
        if value and start and value <= start:
            raise ValueError("Jam selesai harus setelah jam mulai")
        return value


class ActivityIn(BaseModel):
    module: str
    category_id: int | None = None
    activity_type: str = "general_task"
    title: str = Field(min_length=1, max_length=240)
    notes: str = ""
    outcome: str = ""
    quadrant: str = "Q2"
    status: str = "todo"
    deadline: date | None = None
    timebox_date: date | None = None
    timebox_start: str | None = None
    timebox_end: str | None = None
    estimate_minutes: int = Field(default=0, ge=0)
    actual_minutes: int = Field(default=0, ge=0)

    @field_validator("timebox_end")
    @classmethod
    def end_after_start(cls, value: str | None, info):
        start = info.data.get("timebox_start")
        if value and start and value <= start:
            raise ValueError("Jam selesai harus setelah jam mulai")
        return value


class TimeboxPatchIn(BaseModel):
    timebox_date: date | None = None
    timebox_start: str | None = None
    timebox_end: str | None = None

    @field_validator("timebox_end")
    @classmethod
    def end_after_start(cls, value: str | None, info):
        start = info.data.get("timebox_start")
        if value and start and value <= start:
            raise ValueError("Jam selesai harus setelah jam mulai")
        return value


class ToolShortcutIn(BaseModel):
    title: str = Field(min_length=1, max_length=160)
    icon: str = Field(default="", max_length=40)
    url: str = ""
    sort_order: int = 0


class AreaIn(BaseModel):
    module: str = "ardspace"
    name: str = Field(min_length=1, max_length=160)
    purpose: str = ""
    color: str = "#48BB78"
    status: str = "active"
    sort_order: int = 0


class RoutineIn(BaseModel):
    area_id: int | None = None
    module: str = "ardspace"
    title: str = Field(min_length=1, max_length=200)
    description: str = ""
    cadence: str = "daily"
    days: str = ""
    time_window: str = ""
    estimate_minutes: int = Field(default=0, ge=0)
    checklist: str = ""
    status: str = "active"
    sort_order: int = 0


class PlaybookIn(BaseModel):
    area_id: int | None = None
    module: str = "workspace"
    title: str = Field(min_length=1, max_length=200)
    purpose: str = ""
    trigger_context: str = ""
    checklist: str = ""
    expected_output: str = ""
    default_task_pattern: str = ""
    status: str = "active"
    change_note: str = ""
    sort_order: int = 0


class RoutineCompleteIn(BaseModel):
    done_date: date
    notes: str = ""


class NoteCategoryIn(BaseModel):
    name: str = Field(min_length=1, max_length=120)
    color: str = "#8A63A8"


class NoteIn(BaseModel):
    category_id: int | None = None
    entry_type: NoteEntryType = "journal"
    title: str = Field(min_length=1, max_length=240)
    slug: str = ""
    content: str = ""
    keywords: str = ""
    status: str = "draft"
    visibility: str = "internal"
    note_date: date


class AISettingsIn(BaseModel):
    bearer_token: str = ""
    deepseek_api_key: str = ""
    gemini_api_key: str = ""
    chatgpt_api_key: str = ""
    custom_api_url: str = ""
    custom_api_key: str = ""
    ai_capture_mode: str = "deepseek"
    clear_token: bool = False
    clear_deepseek_key: bool = False
    clear_gemini_key: bool = False
    clear_chatgpt_key: bool = False
    clear_custom_key: bool = False
    disabled_mcp_tools: list[str] | None = None


class AICaptureIn(BaseModel):
    text: str = Field(min_length=1)
    module: str = "workspace"
    revision: str = ""
    draft: dict | None = None


class WorkAssetIn(BaseModel):
    title: str = Field(min_length=1, max_length=240)
    asset_type: str = "deck"
    category: str = ""
    tags: str = ""
    description: str = ""
    related_module: str = ""
    related_project_id: int | None = None
    status: str = "ready"


class AIPlanIn(BaseModel):
    date: date
    module: str = "workspace"
    intent: str = "schedule_day"
    target_type: str = "auto"
    project_id: int | None = None
    category_id: int | None = None
    create_project: bool = False
    max_items: int = 8
    preferred_start: str = ""
    preferred_end: str = ""
    note: str = ""
    revision: str = ""
    draft: dict | None = None


class AIApplyIn(BaseModel):
    items: list[dict]


class AIApplyPlanIn(BaseModel):
    updates: list[dict]
    actions: list[dict] = []


class FocusSessionIn(BaseModel):
    entity_type: str | None = None
    entity_id: int | None = None
    started_at: datetime
    ended_at: datetime
    duration_seconds: int = Field(default=0, ge=0)
    note: str = ""

    @field_validator("entity_type")
    @classmethod
    def validate_entity_type(cls, value: str | None) -> str | None:
        if value is not None and value not in {"task", "activity"}:
            raise ValueError("entity_type harus task atau activity")
        return value
