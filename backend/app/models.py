from __future__ import annotations

from datetime import date, datetime

from sqlalchemy import Boolean, CheckConstraint, Date, DateTime, ForeignKey, Index, Integer, String, Text, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column, relationship

from .core.database import Base
from .core.dates import business_today, utcnow


class User(Base):
    __tablename__ = "users"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    username: Mapped[str] = mapped_column(String(80), unique=True, nullable=False)
    password_hash: Mapped[str] = mapped_column(Text, nullable=False)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow, nullable=False)
    password_changed_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow, nullable=False)


class AuthSession(Base):
    __tablename__ = "auth_sessions"

    token_hash: Mapped[str] = mapped_column(String(64), primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    csrf_token: Mapped[str] = mapped_column(String(64), nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow, nullable=False)
    last_seen_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow, nullable=False)
    expires_at: Mapped[datetime] = mapped_column(DateTime, nullable=False)
    user_agent: Mapped[str | None] = mapped_column(Text)

    user: Mapped[User] = relationship()


class LoginAttempt(Base):
    __tablename__ = "login_attempts"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    ip_address: Mapped[str] = mapped_column(String(64), nullable=False, index=True)
    attempted_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow, nullable=False, index=True)
    successful: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)


class Category(Base):
    __tablename__ = "categories"
    __table_args__ = (UniqueConstraint("module", "name", name="uq_category_module_name"),)

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    module: Mapped[str] = mapped_column(String(20), default="workspace", nullable=False)
    name: Mapped[str] = mapped_column(String(120), nullable=False)
    color: Mapped[str] = mapped_column(String(20), default="#6C9CFF", nullable=False)
    sort_order: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow, nullable=False)
    updated_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow, onupdate=utcnow, nullable=False)


class Project(Base):
    __tablename__ = "projects"
    __table_args__ = (
        CheckConstraint("module IN ('workspace','ardspace')", name="ck_project_module"),
        CheckConstraint("status IN ('active','done','archived')", name="ck_project_status"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    module: Mapped[str] = mapped_column(String(20), nullable=False)
    category_id: Mapped[int | None] = mapped_column(ForeignKey("categories.id", ondelete="SET NULL"))
    name: Mapped[str] = mapped_column(String(200), nullable=False)
    description: Mapped[str] = mapped_column(Text, default="", nullable=False)
    deadline: Mapped[date | None] = mapped_column(Date)
    status: Mapped[str] = mapped_column(String(20), default="active", nullable=False)
    sort_order: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow, nullable=False)
    updated_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow, onupdate=utcnow, nullable=False)

    category: Mapped[Category | None] = relationship()
    tasks: Mapped[list["Task"]] = relationship(back_populates="project", cascade="all, delete-orphan", order_by="Task.sort_order, Task.id")


class Task(Base):
    __tablename__ = "tasks"
    __table_args__ = (
        CheckConstraint("quadrant IN ('Q1','Q2','Q3','Q4')", name="ck_task_quadrant"),
        CheckConstraint("status IN ('todo','doing','pending','deferred','done','archived')", name="ck_task_status"),
        CheckConstraint("progress >= 0 AND progress <= 100", name="ck_task_progress"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    project_id: Mapped[int] = mapped_column(ForeignKey("projects.id", ondelete="CASCADE"), nullable=False)
    activity_type: Mapped[str] = mapped_column(String(40), default="unknown_task", nullable=False)
    title: Mapped[str] = mapped_column(String(240), nullable=False)
    notes: Mapped[str] = mapped_column(Text, default="", nullable=False)
    outcome: Mapped[str | None] = mapped_column(Text)
    quadrant: Mapped[str] = mapped_column(String(2), default="Q2", nullable=False)
    status: Mapped[str] = mapped_column(String(20), default="todo", nullable=False)
    progress: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    deadline: Mapped[date | None] = mapped_column(Date)
    timebox_date: Mapped[date | None] = mapped_column(Date)
    timebox_start: Mapped[str | None] = mapped_column(String(5))
    timebox_end: Mapped[str | None] = mapped_column(String(5))
    estimate_minutes: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    actual_minutes: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    sort_order: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    original_scheduled_date: Mapped[date | None] = mapped_column(Date)
    deferred_at: Mapped[datetime | None] = mapped_column(DateTime)
    rescheduled_date: Mapped[date | None] = mapped_column(Date)
    completed_at: Mapped[datetime | None] = mapped_column(DateTime)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow, nullable=False)
    updated_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow, onupdate=utcnow, nullable=False)

    project: Mapped[Project] = relationship(back_populates="tasks")


class Activity(Base):
    __tablename__ = "activities"
    __table_args__ = (
        CheckConstraint("module IN ('workspace','ardspace')", name="ck_activity_module"),
        CheckConstraint("quadrant IN ('Q1','Q2','Q3','Q4')", name="ck_activity_quadrant"),
        CheckConstraint("status IN ('todo','doing','pending','deferred','done','archived')", name="ck_activity_status"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    module: Mapped[str] = mapped_column(String(20), nullable=False)
    category_id: Mapped[int | None] = mapped_column(ForeignKey("categories.id", ondelete="SET NULL"))
    activity_type: Mapped[str] = mapped_column(String(40), default="general_task", nullable=False)
    title: Mapped[str] = mapped_column(String(240), nullable=False)
    notes: Mapped[str] = mapped_column(Text, default="", nullable=False)
    outcome: Mapped[str] = mapped_column(Text, default="", nullable=False)
    quadrant: Mapped[str] = mapped_column(String(2), default="Q2", nullable=False)
    status: Mapped[str] = mapped_column(String(20), default="todo", nullable=False)
    deadline: Mapped[date | None] = mapped_column(Date)
    timebox_date: Mapped[date | None] = mapped_column(Date)
    timebox_start: Mapped[str | None] = mapped_column(String(5))
    timebox_end: Mapped[str | None] = mapped_column(String(5))
    estimate_minutes: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    actual_minutes: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    original_scheduled_date: Mapped[date | None] = mapped_column(Date)
    deferred_at: Mapped[datetime | None] = mapped_column(DateTime)
    rescheduled_date: Mapped[date | None] = mapped_column(Date)
    completed_at: Mapped[datetime | None] = mapped_column(DateTime)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow, nullable=False)
    updated_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow, onupdate=utcnow, nullable=False)

    category: Mapped[Category | None] = relationship()


class Area(Base):
    __tablename__ = "areas"
    __table_args__ = (
        CheckConstraint("module IN ('workspace','ardspace')", name="ck_area_module"),
        CheckConstraint("status IN ('active','paused','archived')", name="ck_area_status"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    module: Mapped[str] = mapped_column(String(20), nullable=False)
    name: Mapped[str] = mapped_column(String(160), nullable=False)
    purpose: Mapped[str] = mapped_column(Text, default="", nullable=False)
    color: Mapped[str] = mapped_column(String(20), default="#48BB78", nullable=False)
    status: Mapped[str] = mapped_column(String(20), default="active", nullable=False)
    sort_order: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow, nullable=False)
    updated_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow, onupdate=utcnow, nullable=False)

    routines: Mapped[list["Routine"]] = relationship(back_populates="area", cascade="all, delete-orphan", order_by="Routine.sort_order, Routine.id")
    playbooks: Mapped[list["Playbook"]] = relationship(back_populates="area", cascade="all, delete-orphan", order_by="Playbook.sort_order, Playbook.id")


class Playbook(Base):
    __tablename__ = "playbooks"
    __table_args__ = (
        CheckConstraint("module IN ('workspace')", name="ck_playbook_module"),
        CheckConstraint("status IN ('active','paused','archived')", name="ck_playbook_status"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    area_id: Mapped[int | None] = mapped_column(ForeignKey("areas.id", ondelete="SET NULL"))
    module: Mapped[str] = mapped_column(String(20), default="workspace", nullable=False)
    title: Mapped[str] = mapped_column(String(200), nullable=False)
    purpose: Mapped[str] = mapped_column(Text, default="", nullable=False)
    trigger_context: Mapped[str] = mapped_column(Text, default="", nullable=False)
    checklist: Mapped[str] = mapped_column(Text, default="", nullable=False)
    expected_output: Mapped[str] = mapped_column(Text, default="", nullable=False)
    default_task_pattern: Mapped[str] = mapped_column(Text, default="", nullable=False)
    status: Mapped[str] = mapped_column(String(20), default="active", nullable=False)
    version: Mapped[int] = mapped_column(Integer, default=1, nullable=False)
    change_note: Mapped[str] = mapped_column(Text, default="", nullable=False)
    sort_order: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow, nullable=False)
    updated_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow, onupdate=utcnow, nullable=False)

    area: Mapped[Area | None] = relationship(back_populates="playbooks")


class Routine(Base):
    __tablename__ = "routines"
    __table_args__ = (
        CheckConstraint("module IN ('workspace','ardspace')", name="ck_routine_module"),
        CheckConstraint("cadence IN ('daily','weekly','weekday','custom')", name="ck_routine_cadence"),
        CheckConstraint("status IN ('active','paused','archived')", name="ck_routine_status"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    area_id: Mapped[int | None] = mapped_column(ForeignKey("areas.id", ondelete="SET NULL"))
    module: Mapped[str] = mapped_column(String(20), nullable=False)
    title: Mapped[str] = mapped_column(String(200), nullable=False)
    description: Mapped[str] = mapped_column(Text, default="", nullable=False)
    cadence: Mapped[str] = mapped_column(String(20), default="daily", nullable=False)
    days: Mapped[str] = mapped_column(String(40), default="", nullable=False)
    time_window: Mapped[str] = mapped_column(String(80), default="", nullable=False)
    estimate_minutes: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    checklist: Mapped[str] = mapped_column(Text, default="", nullable=False)
    status: Mapped[str] = mapped_column(String(20), default="active", nullable=False)
    last_done_date: Mapped[date | None] = mapped_column(Date)
    sort_order: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow, nullable=False)
    updated_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow, onupdate=utcnow, nullable=False)

    area: Mapped[Area | None] = relationship(back_populates="routines")


class RoutineLog(Base):
    __tablename__ = "routine_logs"
    __table_args__ = (UniqueConstraint("routine_id", "done_date", name="uq_routine_log_date"),)

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    routine_id: Mapped[int] = mapped_column(ForeignKey("routines.id", ondelete="CASCADE"), nullable=False)
    done_date: Mapped[date] = mapped_column(Date, nullable=False)
    notes: Mapped[str] = mapped_column(Text, default="", nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow, nullable=False)

    routine: Mapped[Routine] = relationship()


class NoteCategory(Base):
    __tablename__ = "note_categories"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    name: Mapped[str] = mapped_column(String(120), unique=True, nullable=False)
    color: Mapped[str] = mapped_column(String(20), default="#8A63A8", nullable=False)


class Note(Base):
    __tablename__ = "notes"
    __table_args__ = (
        UniqueConstraint("slug", name="uq_note_slug"),
        CheckConstraint("entry_type IN ('diary','journal','insight','technical','draft_blog','public_blog')", name="ck_note_type"),
        CheckConstraint("status IN ('draft','ready','published','archived')", name="ck_note_status"),
        CheckConstraint("visibility IN ('internal','public')", name="ck_note_visibility"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    category_id: Mapped[int | None] = mapped_column(ForeignKey("note_categories.id", ondelete="SET NULL"))
    entry_type: Mapped[str] = mapped_column(String(30), default="journal", nullable=False)
    title: Mapped[str] = mapped_column(String(240), nullable=False)
    slug: Mapped[str] = mapped_column(String(260), nullable=False)
    content: Mapped[str] = mapped_column(Text, default="", nullable=False)
    keywords: Mapped[str] = mapped_column(Text, default="", nullable=False)
    status: Mapped[str] = mapped_column(String(20), default="draft", nullable=False)
    visibility: Mapped[str] = mapped_column(String(20), default="internal", nullable=False)
    note_date: Mapped[date] = mapped_column(Date, default=business_today, nullable=False)
    published_at: Mapped[datetime | None] = mapped_column(DateTime)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow, nullable=False)
    updated_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow, onupdate=utcnow, nullable=False)

    category: Mapped[NoteCategory | None] = relationship()


class Attachment(Base):
    __tablename__ = "attachments"
    __table_args__ = (
        CheckConstraint("entity_type IN ('project','task','activity','note','work_asset')", name="ck_attachment_entity_type"),
        Index("idx_attachment_entity", "entity_type", "entity_id"),
    )

    id: Mapped[str] = mapped_column(String(36), primary_key=True)
    entity_type: Mapped[str] = mapped_column(String(20), nullable=False)
    entity_id: Mapped[int] = mapped_column(Integer, nullable=False)
    original_name: Mapped[str] = mapped_column(String(255), nullable=False)
    stored_name: Mapped[str] = mapped_column(String(100), unique=True, nullable=False)
    relative_path: Mapped[str] = mapped_column(String(500), unique=True, nullable=False)
    mime_type: Mapped[str] = mapped_column(String(150), nullable=False)
    file_size: Mapped[int] = mapped_column(Integer, nullable=False)
    uploaded_by: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow, nullable=False)

    user: Mapped[User] = relationship()


class AttachmentUploadToken(Base):
    """A presigned, single-use, entity-scoped upload link minted by the
    create_upload_link MCP tool so an MCP client can POST a file directly to
    POST /api/attachments/upload/{token} via plain HTTP multipart, bypassing
    MCP's JSON-RPC channel for the file bytes. entity_type/entity_id are
    fixed at mint time and are what the upload route trusts — never any
    client-supplied form data — so a token minted for entity A can never be
    used to attach a file to entity B."""

    __tablename__ = "attachment_upload_tokens"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    token_hash: Mapped[str] = mapped_column(String(64), unique=True, nullable=False)
    entity_type: Mapped[str] = mapped_column(String(20), nullable=False)
    entity_id: Mapped[int] = mapped_column(Integer, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow, nullable=False)
    expires_at: Mapped[datetime] = mapped_column(DateTime, nullable=False)
    consumed_at: Mapped[datetime | None] = mapped_column(DateTime, nullable=True)
    issued_via: Mapped[str] = mapped_column(String(40), default="mcp", nullable=False)


class UploadLinkAttempt(Base):
    """Rate-limit ledger for POST /api/attachments/upload/{token}, mirroring
    LoginAttempt's technique but kept as its own table so this route's budget
    never shares/collides with login rate limiting."""

    __tablename__ = "upload_link_attempts"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    ip_address: Mapped[str] = mapped_column(String(64), nullable=False, index=True)
    attempted_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow, nullable=False, index=True)


class AISettings(Base):
    __tablename__ = "ai_settings"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, default=1)
    capture_webhook_url: Mapped[str] = mapped_column(Text, default="", nullable=False)
    plan_webhook_url: Mapped[str] = mapped_column(Text, default="", nullable=False)
    publish_content_webhook_url: Mapped[str] = mapped_column(Text, default="", nullable=False)
    publish_image_webhook_url: Mapped[str] = mapped_column(Text, default="", nullable=False)
    encrypted_bearer_token: Mapped[str] = mapped_column(Text, default="", nullable=False)
    encrypted_deepseek_key: Mapped[str] = mapped_column(Text, default="", nullable=False)
    encrypted_gemini_key: Mapped[str] = mapped_column(Text, default="", nullable=False)
    encrypted_chatgpt_key: Mapped[str] = mapped_column(Text, default="", nullable=False)
    custom_api_url: Mapped[str] = mapped_column(Text, default="", nullable=False)
    encrypted_custom_key: Mapped[str] = mapped_column(Text, default="", nullable=False)
    ai_capture_mode: Mapped[str] = mapped_column(String(20), default="deepseek", nullable=False)
    calendar_enabled: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    notes_blog_migrated_at: Mapped[str] = mapped_column(Text, default="", nullable=False)
    # JSON array of MCP tool function names (tools.py) that are dynamically
    # gated (excluded from list_tools/call_tool) — see
    # _ToolAvailabilityMiddleware in backend/app/features/mcp/server.py and
    # backend/app/features/mcp/tools.py:list_mcp_tools().
    disabled_mcp_tools: Mapped[str] = mapped_column(Text, default="", nullable=False)
    updated_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow, onupdate=utcnow, nullable=False)


class McpToken(Base):
    """A manually-generated long-lived personal access token (Settings > MCP
    Access) — the "simple bearer token" auth mode for MCP clients that don't
    do the OAuth dance. See the OAuth* models below for the full RFC-compliant
    authorization-code + PKCE flow ("user" auth mode)."""

    __tablename__ = "mcp_tokens"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    label: Mapped[str] = mapped_column(String(120), default="MCP Client", nullable=False)
    token_hash: Mapped[str] = mapped_column(String(64), unique=True, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow, nullable=False)
    last_used_at: Mapped[datetime | None] = mapped_column(DateTime, nullable=True)
    revoked_at: Mapped[datetime | None] = mapped_column(DateTime, nullable=True)


class OAuthClient(Base):
    """A dynamically-registered OAuth client (RFC 7591) — one row per MCP
    client application (e.g. one Claude Desktop install)."""

    __tablename__ = "oauth_clients"

    client_id: Mapped[str] = mapped_column(String(64), primary_key=True)
    client_secret: Mapped[str | None] = mapped_column(String(128), nullable=True)
    client_name: Mapped[str] = mapped_column(String(200), default="MCP Client", nullable=False)
    redirect_uris: Mapped[str] = mapped_column(Text, nullable=False)  # JSON list[str]
    grant_types: Mapped[str] = mapped_column(Text, default='["authorization_code","refresh_token"]', nullable=False)
    token_endpoint_auth_method: Mapped[str] = mapped_column(String(40), default="none", nullable=False)
    scope: Mapped[str | None] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow, nullable=False)


class OAuthPendingAuthorization(Base):
    """Holds an in-flight /authorize request between the SDK's own /authorize
    route (which stores this and redirects to our consent page) and the user
    approving/denying on that consent page."""

    __tablename__ = "oauth_pending_authorizations"

    request_id: Mapped[str] = mapped_column(String(64), primary_key=True)
    client_id: Mapped[str] = mapped_column(String(64), nullable=False)
    scopes: Mapped[str] = mapped_column(Text, default="[]", nullable=False)
    code_challenge: Mapped[str] = mapped_column(Text, nullable=False)
    redirect_uri: Mapped[str] = mapped_column(Text, nullable=False)
    redirect_uri_provided_explicitly: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    resource: Mapped[str | None] = mapped_column(Text, nullable=True)
    state: Mapped[str | None] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow, nullable=False)


class OAuthAuthCode(Base):
    """A short-lived authorization code (RFC 6749 §4.1) issued once the user
    approves consent, exchanged once for tokens at the /token endpoint."""

    __tablename__ = "oauth_auth_codes"

    code: Mapped[str] = mapped_column(String(128), primary_key=True)
    client_id: Mapped[str] = mapped_column(String(64), nullable=False)
    scopes: Mapped[str] = mapped_column(Text, default="[]", nullable=False)
    code_challenge: Mapped[str] = mapped_column(Text, nullable=False)
    redirect_uri: Mapped[str] = mapped_column(Text, nullable=False)
    redirect_uri_provided_explicitly: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    resource: Mapped[str | None] = mapped_column(Text, nullable=True)
    subject: Mapped[str] = mapped_column(String(64), nullable=False)
    expires_at: Mapped[float] = mapped_column(nullable=False)
    consumed: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow, nullable=False)


class OAuthAccessToken(Base):
    __tablename__ = "oauth_access_tokens"

    token_hash: Mapped[str] = mapped_column(String(64), primary_key=True)
    client_id: Mapped[str] = mapped_column(String(64), nullable=False)
    scopes: Mapped[str] = mapped_column(Text, default="[]", nullable=False)
    subject: Mapped[str] = mapped_column(String(64), nullable=False)
    expires_at: Mapped[int] = mapped_column(nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow, nullable=False)


class OAuthRefreshToken(Base):
    __tablename__ = "oauth_refresh_tokens"

    token_hash: Mapped[str] = mapped_column(String(64), primary_key=True)
    client_id: Mapped[str] = mapped_column(String(64), nullable=False)
    scopes: Mapped[str] = mapped_column(Text, default="[]", nullable=False)
    subject: Mapped[str] = mapped_column(String(64), nullable=False)
    revoked: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow, nullable=False)


class WorkAsset(Base):
    __tablename__ = "work_assets"
    __table_args__ = (
        CheckConstraint("asset_type IN ('deck','datasheet','document','image','link','other')", name="ck_work_asset_type"),
        CheckConstraint("status IN ('ready','draft','archived')", name="ck_work_asset_status"),
        Index("idx_work_asset_search", "title", "asset_type", "status"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    title: Mapped[str] = mapped_column(String(240), nullable=False)
    asset_type: Mapped[str] = mapped_column(String(30), default="deck", nullable=False)
    category: Mapped[str] = mapped_column(String(120), default="", nullable=False)
    tags: Mapped[str] = mapped_column(Text, default="", nullable=False)
    description: Mapped[str] = mapped_column(Text, default="", nullable=False)
    related_module: Mapped[str] = mapped_column(String(20), default="", nullable=False)
    related_project_id: Mapped[int | None] = mapped_column(ForeignKey("projects.id", ondelete="SET NULL"))
    status: Mapped[str] = mapped_column(String(20), default="ready", nullable=False)
    original_name: Mapped[str] = mapped_column(String(255), nullable=False)
    stored_name: Mapped[str] = mapped_column(String(100), unique=True, nullable=False)
    relative_path: Mapped[str] = mapped_column(String(500), unique=True, nullable=False)
    mime_type: Mapped[str] = mapped_column(String(150), nullable=False)
    file_size: Mapped[int] = mapped_column(Integer, nullable=False)
    uploaded_by: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow, nullable=False)
    updated_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow, onupdate=utcnow, nullable=False)

    project: Mapped[Project | None] = relationship()
    user: Mapped[User] = relationship()


class ToolShortcut(Base):
    __tablename__ = "tool_shortcuts"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    title: Mapped[str] = mapped_column(String(160), nullable=False)
    icon: Mapped[str] = mapped_column(String(40), default="", nullable=False)
    url: Mapped[str] = mapped_column(Text, default="", nullable=False)
    sort_order: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow, nullable=False)
    updated_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow, onupdate=utcnow, nullable=False)


# ---------------------------------------------------------------------------
# Finance models
# ---------------------------------------------------------------------------

class Account(Base):
    __tablename__ = "accounts"
    __table_args__ = (
        CheckConstraint("account_type IN ('cash','bank','e-wallet','credit','investment','other')", name="ck_account_type"),
        CheckConstraint("currency IN ('IDR','USD','EUR')", name="ck_account_currency"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    name: Mapped[str] = mapped_column(String(120), nullable=False)
    account_type: Mapped[str] = mapped_column(String(20), default="bank", nullable=False)
    currency: Mapped[str] = mapped_column(String(10), default="IDR", nullable=False)
    initial_balance: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    color: Mapped[str] = mapped_column(String(20), default="#565b89", nullable=False)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    sort_order: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow, nullable=False)
    updated_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow, onupdate=utcnow, nullable=False)


class FinanceCategory(Base):
    __tablename__ = "finance_categories"
    __table_args__ = (
        UniqueConstraint("name", name="uq_finance_category_name"),
        CheckConstraint("direction IN ('income','expense','both')", name="ck_finance_category_direction"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    name: Mapped[str] = mapped_column(String(120), nullable=False)
    direction: Mapped[str] = mapped_column(String(10), default="both", nullable=False)
    color: Mapped[str] = mapped_column(String(20), default="#565b89", nullable=False)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow, nullable=False)
    updated_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow, onupdate=utcnow, nullable=False)


class Budget(Base):
    __tablename__ = "budgets"
    __table_args__ = (
        UniqueConstraint("category_id", name="uq_budget_category"),
        CheckConstraint("monthly_amount > 0", name="ck_budget_monthly_amount_positive"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    category_id: Mapped[int | None] = mapped_column(ForeignKey("finance_categories.id", ondelete="SET NULL"))
    monthly_amount: Mapped[int] = mapped_column(Integer, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow, nullable=False)
    updated_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow, onupdate=utcnow, nullable=False)

    category: Mapped[FinanceCategory | None] = relationship()


class Transaction(Base):
    __tablename__ = "transactions"
    __table_args__ = (
        CheckConstraint("direction IN ('income','expense')", name="ck_transaction_direction"),
        CheckConstraint("purpose IN ('personal','reimbursable','transfer')", name="ck_transaction_purpose"),
        CheckConstraint("status IN ('pending','settled','cancelled','reimbursed')", name="ck_transaction_status"),
        CheckConstraint("amount > 0", name="ck_transaction_amount_positive"),
        Index("idx_transaction_account_date", "account_id", "transaction_date"),
        Index("idx_transaction_external_id", "external_id"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    account_id: Mapped[int] = mapped_column(ForeignKey("accounts.id", ondelete="RESTRICT"), nullable=False)
    category_id: Mapped[int | None] = mapped_column(ForeignKey("finance_categories.id", ondelete="SET NULL"))
    linked_transaction_id: Mapped[int | None] = mapped_column(ForeignKey("transactions.id", ondelete="SET NULL"))
    direction: Mapped[str] = mapped_column(String(10), nullable=False)
    purpose: Mapped[str] = mapped_column(String(20), default="personal", nullable=False)
    status: Mapped[str] = mapped_column(String(20), default="settled", nullable=False)
    amount: Mapped[int] = mapped_column(Integer, nullable=False)
    description: Mapped[str] = mapped_column(Text, default="", nullable=False)
    transaction_date: Mapped[date] = mapped_column(Date, nullable=False)
    external_id: Mapped[str | None] = mapped_column(String(200))
    is_deleted: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow, nullable=False)
    updated_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow, onupdate=utcnow, nullable=False)

    account: Mapped[Account] = relationship(foreign_keys=[account_id])
    category: Mapped[FinanceCategory | None] = relationship()
    linked_transaction: Mapped["Transaction | None"] = relationship(foreign_keys=[linked_transaction_id], remote_side="Transaction.id")


class ImportBatch(Base):
    __tablename__ = "import_batches"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    filename: Mapped[str] = mapped_column(String(255), default="", nullable=False)
    account_id: Mapped[int | None] = mapped_column(ForeignKey("accounts.id", ondelete="SET NULL"))
    total_rows: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    inserted_rows: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    skipped_rows: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    error_rows: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    notes: Mapped[str] = mapped_column(Text, default="", nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow, nullable=False)

    account: Mapped[Account | None] = relationship()
    rows: Mapped[list["ImportBatchRow"]] = relationship(back_populates="batch", cascade="all, delete-orphan", order_by="ImportBatchRow.source_index")


class ImportBatchRow(Base):
    __tablename__ = "import_batch_rows"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    batch_id: Mapped[int] = mapped_column(ForeignKey("import_batches.id", ondelete="CASCADE"), nullable=False)
    source_index: Mapped[int] = mapped_column(Integer, nullable=False)
    external_id: Mapped[str | None] = mapped_column(String(200))
    transaction_id: Mapped[int | None] = mapped_column(ForeignKey("transactions.id", ondelete="SET NULL"))
    outcome: Mapped[str] = mapped_column(String(20), default="inserted", nullable=False)
    warnings: Mapped[str] = mapped_column(Text, default="", nullable=False)

    batch: Mapped[ImportBatch] = relationship(back_populates="rows")
    transaction: Mapped[Transaction | None] = relationship()


class FocusSession(Base):
    __tablename__ = "focus_sessions"
    __table_args__ = (
        CheckConstraint("entity_type IN ('task','activity')", name="ck_focus_entity_type"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    entity_type: Mapped[str | None] = mapped_column(String(20))
    entity_id: Mapped[int | None] = mapped_column(Integer)
    started_at: Mapped[datetime] = mapped_column(DateTime, nullable=False)
    ended_at: Mapped[datetime] = mapped_column(DateTime, nullable=False)
    duration_seconds: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    note: Mapped[str] = mapped_column(Text, default="", nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow, nullable=False)
