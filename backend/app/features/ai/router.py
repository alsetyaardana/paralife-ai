import json
from datetime import date

from fastapi import APIRouter, Depends, HTTPException
from pydantic import ValidationError
from sqlalchemy.orm import Session

from ...core.auth import AuthContext, get_auth_context, require_csrf
from ...core.config import get_settings
from ...core.crypto import encrypt_text
from ...core.database import get_db
from ...core.helpers import ai_settings_row, ensure_category, unique_slug, validate_module
from ...core.schemas import AIApplyIn, AIApplyPlanIn, AICaptureIn, AIPlanIn, AISettingsIn, ActivityIn, NoteIn, ProjectIn, TaskIn
from ...models import Activity, Note, Project, Task
from ..mcp import tools as tools_module

from .service import call_ai_capture, call_ai_day_plan, mask_key

settings = get_settings()
router = APIRouter(tags=["ai"])


def _load_disabled_mcp_tools(raw: str) -> list[str]:
    """Deserialize AISettings.disabled_mcp_tools (JSON array text, '' if unset)."""
    if not raw:
        return []
    try:
        parsed = json.loads(raw)
    except (TypeError, ValueError):
        return []
    return [str(name) for name in parsed] if isinstance(parsed, list) else []

@router.get("/api/ai/settings")
def get_ai_settings(_auth: AuthContext = Depends(get_auth_context), db: Session = Depends(get_db)):
    row = ai_settings_row(db)
    return {
        "token_configured": bool(row.encrypted_bearer_token),
        "deepseek_configured": bool(row.encrypted_deepseek_key),
        "masked_deepseek_key": mask_key(row.encrypted_deepseek_key),
        "gemini_configured": bool(row.encrypted_gemini_key),
        "masked_gemini_key": mask_key(row.encrypted_gemini_key),
        "chatgpt_configured": bool(row.encrypted_chatgpt_key),
        "masked_chatgpt_key": mask_key(row.encrypted_chatgpt_key),
        "custom_configured": bool(row.encrypted_custom_key),
        "masked_custom_key": mask_key(row.encrypted_custom_key),
        "custom_api_url": row.custom_api_url,
        "ai_capture_mode": row.ai_capture_mode,
        "deepseek_model": settings.deepseek_model,
        "disabled_mcp_tools": _load_disabled_mcp_tools(row.disabled_mcp_tools),
    }


@router.put("/api/ai/settings")
def put_ai_settings(payload: AISettingsIn, _auth: AuthContext = Depends(require_csrf), db: Session = Depends(get_db)):
    if payload.ai_capture_mode not in {"deepseek", "gemini", "chatgpt", "custom"}:
        raise HTTPException(400, "Mode AI Provider tidak valid")
    row = ai_settings_row(db)
    row.ai_capture_mode = payload.ai_capture_mode

    if payload.clear_token:
        row.encrypted_bearer_token = ""
    elif payload.bearer_token:
        row.encrypted_bearer_token = encrypt_text(payload.bearer_token)

    if payload.clear_deepseek_key:
        row.encrypted_deepseek_key = ""
    elif payload.deepseek_api_key:
        row.encrypted_deepseek_key = encrypt_text(payload.deepseek_api_key)
        
    if payload.clear_gemini_key:
        row.encrypted_gemini_key = ""
    elif payload.gemini_api_key:
        row.encrypted_gemini_key = encrypt_text(payload.gemini_api_key)
        
    if payload.clear_chatgpt_key:
        row.encrypted_chatgpt_key = ""
    elif payload.chatgpt_api_key:
        row.encrypted_chatgpt_key = encrypt_text(payload.chatgpt_api_key)
        
    if payload.clear_custom_key:
        row.encrypted_custom_key = ""
    elif payload.custom_api_key:
        row.encrypted_custom_key = encrypt_text(payload.custom_api_key)
        
    if payload.custom_api_url:
        row.custom_api_url = payload.custom_api_url.strip()

    disabled_tools_changed = False
    if payload.disabled_mcp_tools is not None:
        known_names = {fn.__name__ for fn in tools_module.MCP_TOOL_FUNCTIONS}
        row.disabled_mcp_tools = json.dumps(
            sorted({name for name in payload.disabled_mcp_tools if name in known_names})
        )
        disabled_tools_changed = True

    db.commit()

    if disabled_tools_changed:
        # Force the MCP server's tool-visibility cache to re-read the DB right
        # now, instead of waiting out its normal short TTL — see
        # features/mcp/server.py's _apply_disabled_tools()/
        # invalidate_disabled_tools_cache(). Import is local to avoid a
        # module-level import cycle (mcp.server already imports from this
        # ai feature area indirectly via tools_module).
        from ..mcp.server import invalidate_disabled_tools_cache

        invalidate_disabled_tools_cache()
    return {
        "ok": True,
        "deepseek_configured": bool(row.encrypted_deepseek_key),
        "token_configured": bool(row.encrypted_bearer_token),
    }


@router.post("/api/ai/test")
async def test_ai(_auth: AuthContext = Depends(require_csrf), db: Session = Depends(get_db)):
    row = ai_settings_row(db)
    provider = row.ai_capture_mode
    if provider == "gemini" and not row.encrypted_gemini_key:
        raise HTTPException(409, "Gemini API key belum dikonfigurasi")
    elif provider == "chatgpt" and not row.encrypted_chatgpt_key:
        raise HTTPException(409, "ChatGPT API key belum dikonfigurasi")
    elif provider == "custom" and not row.custom_api_url:
        raise HTTPException(409, "Custom API URL belum dikonfigurasi (Key opsional)")
    elif provider == "deepseek" and not row.encrypted_deepseek_key:
        raise HTTPException(409, "DeepSeek API key belum dikonfigurasi")
        
    return {"ok": True, "response": {"provider": provider, "configured": True}}


@router.post("/api/ai/capture")
async def ai_capture(payload: AICaptureIn, _auth: AuthContext = Depends(require_csrf), db: Session = Depends(get_db)):
    validate_module(payload.module)
    row = ai_settings_row(db)
    return await call_ai_capture(payload, db, row)


@router.post("/api/ai/plan-day")
async def ai_plan_day(payload: AIPlanIn, _auth: AuthContext = Depends(require_csrf), db: Session = Depends(get_db)):
    if payload.module != "mixed":
        validate_module(payload.module)
    row = ai_settings_row(db)
    return await call_ai_day_plan(payload, db, row)


@router.post("/api/ai/apply")
def ai_apply(payload: AIApplyIn, _auth: AuthContext = Depends(require_csrf), db: Session = Depends(get_db)):
    created: list[dict] = []
    for raw in payload.items:
        entity_type = raw.get("entity_type") or raw.get("entity")
        try:
            if entity_type == "activity":
                model = ActivityIn.model_validate(raw)
                validate_module(model.module)
                ensure_category(db, model.module, model.category_id)
                data = model.model_dump()
                if model.module == "ardspace":
                    data["category_id"] = None
                item = Activity(**data)
                db.add(item)
                db.flush()
                created.append({"entity_type": "activity", "id": item.id, "title": item.title})
            elif entity_type == "task":
                model = TaskIn.model_validate(raw)
                if not db.get(Project, model.project_id):
                    raise HTTPException(400, f"Project {model.project_id} tidak ditemukan")
                item = Task(**model.model_dump(exclude={"module"}))
                db.add(item)
                db.flush()
                created.append({"entity_type": "task", "id": item.id, "title": item.title})
            elif entity_type == "project":
                model = ProjectIn.model_validate(raw)
                validate_module(model.module)
                ensure_category(db, model.module, model.category_id)
                data = model.model_dump()
                if model.module == "ardspace":
                    data["category_id"] = None
                item = Project(**data)
                db.add(item)
                db.flush()
                created.append({"entity_type": "project", "id": item.id, "title": item.name})
            elif entity_type == "note":
                model = NoteIn.model_validate(raw)
                data = model.model_dump()
                data["slug"] = unique_slug(db, model.slug or model.title)
                item = Note(**data)
                db.add(item)
                db.flush()
                created.append({"entity_type": "note", "id": item.id, "title": item.title})
            else:
                raise HTTPException(400, f"Entity AI tidak didukung: {entity_type}")
        except ValidationError as exc:
            db.rollback()
            raise HTTPException(422, detail=f"Data tidak valid untuk {entity_type}: {exc.errors()[0]['msg']}") from exc
    db.commit()
    return {"ok": True, "created": created}


@router.post("/api/ai/apply-plan")
def ai_apply_plan(payload: AIApplyPlanIn, _auth: AuthContext = Depends(require_csrf), db: Session = Depends(get_db)):
    applied = 0
    created: list[dict] = []
    project_refs: dict[str, int] = {}
    for action in payload.actions:
        action_type = action.get("action")
        try:
            if action_type == "create_project":
                model = ProjectIn.model_validate(action)
                validate_module(model.module)
                ensure_category(db, model.module, model.category_id)
                data = model.model_dump()
                if model.module == "ardspace":
                    data["category_id"] = None
                item = Project(**data)
                db.add(item)
                db.flush()
                if action.get("temp_ref"):
                    project_refs[str(action["temp_ref"])] = item.id
                created.append({"entity_type": "project", "id": item.id, "title": item.name})
            elif action_type == "create_task":
                data = dict(action)
                if not data.get("project_id") and data.get("project_ref"):
                    data["project_id"] = project_refs.get(str(data["project_ref"]))
                if not data.get("project_id") or not db.get(Project, int(data["project_id"])):
                    raise HTTPException(400, f"Project untuk task {data.get('title', '')} tidak ditemukan")
                model = TaskIn.model_validate(data)
                item = Task(**model.model_dump(exclude={"module"}))
                db.add(item)
                db.flush()
                created.append({"entity_type": "task", "id": item.id, "title": item.title})
            elif action_type == "create_activity":
                model = ActivityIn.model_validate(action)
                validate_module(model.module)
                ensure_category(db, model.module, model.category_id)
                data = model.model_dump()
                if model.module == "ardspace":
                    data["category_id"] = None
                item = Activity(**data)
                db.add(item)
                db.flush()
                created.append({"entity_type": "activity", "id": item.id, "title": item.title})
            elif action_type == "suggest_routine":
                continue
            elif action_type != "update_timebox":
                raise HTTPException(400, f"Action tidak didukung: {action_type}")
        except ValidationError as exc:
            db.rollback()
            raise HTTPException(422, detail=f"Data tidak valid untuk action {action_type}: {exc.errors()[0]['msg']}") from exc
    payload.updates.extend([item for item in payload.actions if item.get("action") == "update_timebox"])
    for update in payload.updates:
        entity_type = update.get("entity_type")
        entity_id = int(update.get("id"))
        if entity_type == "task":
            item = db.get(Task, entity_id)
        elif entity_type == "activity":
            item = db.get(Activity, entity_id)
        else:
            raise HTTPException(400, "Plan hanya mendukung task dan activity")
        if not item:
            raise HTTPException(404, f"{entity_type} {entity_id} tidak ditemukan")
        item.timebox_date = date.fromisoformat(update["timebox_date"])
        item.timebox_start = update.get("timebox_start")
        item.timebox_end = update.get("timebox_end")
        if update.get("estimate_minutes") is not None:
            item.estimate_minutes = max(0, int(update.get("estimate_minutes") or 0))
        applied += 1
    db.commit()
    return {"ok": True, "applied": applied, "created": created}
