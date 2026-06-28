import json
import re
from datetime import date

import httpx
from fastapi import HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session

from ...core.config import get_settings
from ...core.crypto import decrypt_text
from ...core.dates import business_today
from ...core.serializers import d
from ...core.schemas import AICaptureIn, AIPlanIn
from ...models import AISettings, Activity, Area, Category, Playbook, Project, Routine, Task

settings = get_settings()


def mask_key(encrypted_text: str) -> str:
    if not encrypted_text:
        return ""
    try:
        raw = decrypt_text(encrypted_text)
        if len(raw) <= 8:
            return raw[:2] + "***"
        return raw[:4] + "***" + raw[-3:]
    except Exception:
        return "***"


async def call_n8n(url: str, token: str, payload: dict) -> dict:
    from ...core.helpers import validate_webhook_url
    validate_webhook_url(url)
    if not url:
        raise HTTPException(409, "Webhook belum dikonfigurasi")
    headers = {"Content-Type": "application/json"}
    if token:
        headers["Authorization"] = f"Bearer {token}"
    try:
        async with httpx.AsyncClient(timeout=settings.ai_timeout_seconds) as client:
            response = await client.post(url, json=payload, headers=headers)
        response.raise_for_status()
    except httpx.TimeoutException as error:
        raise HTTPException(504, "Webhook n8n timeout") from error
    except httpx.HTTPStatusError as error:
        raise HTTPException(502, f"n8n merespons HTTP {error.response.status_code}: {error.response.text[:500]}") from error
    except httpx.RequestError as error:
        raise HTTPException(502, f"Tidak dapat terhubung ke n8n: {error}") from error
    try:
        return response.json()
    except ValueError:
        return {"message": response.text}


def default_workspace_category_id(db: Session) -> int | None:
    category = db.scalar(select(Category).where(Category.module == "workspace").order_by(Category.sort_order, Category.id))
    return category.id if category else None


def normalized_ai_items(raw_items: list, module: str, db: Session) -> list[dict]:
    allowed_types = {"project", "activity", "task", "note"}
    allowed_status = {"todo", "doing", "done", "active", "draft", "ready"}
    default_category = default_workspace_category_id(db) if module == "workspace" else None
    normalized: list[dict] = []
    for raw in raw_items:
        if not isinstance(raw, dict):
            continue
        entity_type = str(raw.get("entity_type") or raw.get("type") or "activity").strip().lower()
        if entity_type not in allowed_types:
            entity_type = "activity"
        title = str(raw.get("title") or raw.get("name") or "").strip()[:240]
        if not title:
            continue
        estimate = raw.get("estimate_minutes", 0)
        try:
            estimate = max(0, int(estimate or 0))
        except (TypeError, ValueError):
            estimate = 0
        common = {
            "entity_type": entity_type,
            "title": title,
            "notes": str(raw.get("notes") or raw.get("description") or "").strip(),
            "status": str(raw.get("status") or ("active" if entity_type == "project" else "todo")).strip().lower(),
        }
        if common["status"] not in allowed_status:
            common["status"] = "active" if entity_type == "project" else "todo"
        if entity_type == "project":
            normalized.append(
                {
                    "entity_type": "project",
                    "module": module,
                    "category_id": default_category if module == "workspace" else None,
                    "name": title,
                    "description": common["notes"],
                    "deadline": raw.get("deadline") or raw.get("due_date") or None,
                    "status": common["status"] if common["status"] in {"active", "done", "archived"} else "active",
                }
            )
        elif entity_type == "task":
            project_id = raw.get("project_id")
            if not project_id:
                entity_type = "activity"
            else:
                normalized.append(
                    {
                        "entity_type": "task",
                        "project_id": int(project_id),
                        "title": title,
                        "notes": common["notes"],
                        "quadrant": raw.get("quadrant") if raw.get("quadrant") in {"Q1", "Q2", "Q3", "Q4"} else "Q2",
                        "status": common["status"] if common["status"] in {"todo", "doing", "done"} else "todo",
                        "progress": 100 if common["status"] == "done" else 0,
                        "timebox_date": raw.get("timebox_date") or raw.get("due_date") or None,
                        "timebox_start": raw.get("timebox_start") or None,
                        "timebox_end": raw.get("timebox_end") or None,
                        "estimate_minutes": estimate,
                        "actual_minutes": 0,
                    }
                )
                continue
        if entity_type == "activity":
            normalized.append(
                {
                    "entity_type": "activity",
                    "module": module,
                    "category_id": default_category if module == "workspace" else None,
                    "activity_type": raw.get("activity_type") or "general_task",
                    "title": title,
                    "notes": common["notes"],
                    "outcome": str(raw.get("outcome") or "").strip(),
                    "quadrant": raw.get("quadrant") if raw.get("quadrant") in {"Q1", "Q2", "Q3", "Q4"} else "Q2",
                    "status": common["status"] if common["status"] in {"todo", "doing", "done"} else "todo",
                    "timebox_date": raw.get("timebox_date") or raw.get("due_date") or None,
                    "timebox_start": raw.get("timebox_start") or None,
                    "timebox_end": raw.get("timebox_end") or None,
                    "estimate_minutes": estimate,
                    "actual_minutes": 0,
                }
            )
        elif entity_type == "note":
            normalized.append(
                {
                    "entity_type": "note",
                    "category_id": None,
                    "entry_type": raw.get("entry_type") or "journal",
                    "title": title,
                    "slug": "",
                    "content": common["notes"] or title,
                    "keywords": ", ".join(raw.get("tags") or []) if isinstance(raw.get("tags"), list) else str(raw.get("tags") or ""),
                    "status": common["status"] if common["status"] in {"draft", "ready"} else "draft",
                    "visibility": "internal",
                    "note_date": raw.get("note_date") or business_today().isoformat(),
                }
            )
    return normalized


def parse_ai_json(content: str) -> dict:
    text = content.strip()
    if text.startswith("```"):
        text = re.sub(r"^```(?:json)?\s*", "", text)
        text = re.sub(r"\s*```$", "", text)
    try:
        return json.loads(text)
    except ValueError:
        match = re.search(r"\{.*\}", text, flags=re.S)
        if not match:
            raise HTTPException(502, "DeepSeek tidak mengembalikan JSON")
        return json.loads(match.group(0))


async def call_ai_completion(system_prompt: str, user_prompt: str, row: AISettings) -> str:
    provider = row.ai_capture_mode
    timeout = settings.ai_timeout_seconds
    
    try:
        async with httpx.AsyncClient(timeout=timeout) as client:
            if provider == "gemini":
                key = decrypt_text(row.encrypted_gemini_key) if row.encrypted_gemini_key else ""
                if not key: raise HTTPException(409, "Gemini API key belum dikonfigurasi")
                url = f"https://generativelanguage.googleapis.com/v1beta/models/gemini-1.5-flash:generateContent?key={key}"
                payload = {
                    "contents": [{"parts": [{"text": user_prompt}]}],
                    "systemInstruction": {"parts": [{"text": system_prompt}]},
                    "generationConfig": {"temperature": 0.15}
                }
                response = await client.post(url, json=payload, headers={"Content-Type": "application/json"})
                response.raise_for_status()
                data = response.json()
                return data.get("candidates", [{}])[0].get("content", {}).get("parts", [{}])[0].get("text", "")
                
            elif provider in ["chatgpt", "custom", "deepseek"]:
                if provider == "chatgpt":
                    key = decrypt_text(row.encrypted_chatgpt_key) if row.encrypted_chatgpt_key else ""
                    if not key: raise HTTPException(409, "ChatGPT API key belum dikonfigurasi")
                    url = "https://api.openai.com/v1/chat/completions"
                    model = "gpt-4o-mini"
                elif provider == "custom":
                    key = decrypt_text(row.encrypted_custom_key) if row.encrypted_custom_key else ""
                    url = row.custom_api_url
                    if not url: raise HTTPException(409, "Custom API URL belum dikonfigurasi")
                    model = "default-model"
                else: # deepseek
                    key = decrypt_text(row.encrypted_deepseek_key) if row.encrypted_deepseek_key else ""
                    if not key: raise HTTPException(409, "DeepSeek API key belum dikonfigurasi")
                    url = "https://api.deepseek.com/chat/completions"
                    model = settings.deepseek_model

                headers = {"Content-Type": "application/json"}
                if key:
                    headers["Authorization"] = f"Bearer {key}"

                payload = {
                    "model": model,
                    "temperature": 0.15,
                    "messages": [
                        {"role": "system", "content": system_prompt},
                        {"role": "user", "content": user_prompt},
                    ]
                }
                response = await client.post(url, json=payload, headers=headers)
                response.raise_for_status()
                data = response.json()
                return data.get("choices", [{}])[0].get("message", {}).get("content", "")
                
            else:
                raise HTTPException(400, "AI Provider tidak didukung")
                
    except httpx.TimeoutException as error:
        raise HTTPException(504, f"{provider.capitalize()} timeout") from error
    except httpx.HTTPStatusError as error:
        raise HTTPException(502, f"{provider.capitalize()} HTTP {error.response.status_code}: {error.response.text[:500]}") from error
    except httpx.RequestError as error:
        raise HTTPException(502, f"Tidak dapat terhubung ke {provider.capitalize()}: {error}") from error


async def call_ai_capture(payload: AICaptureIn, db: Session, row: AISettings) -> dict:
    context = ai_context(db, payload.module)
    today_value = business_today().isoformat()
    revision_block = ""
    if payload.draft:
        revision_block = f"\nDRAFT_JSON_SEBELUMNYA:\n{json.dumps(payload.draft, ensure_ascii=False)}\nINSTRUKSI_REVISI:\n{payload.revision}"
    system_prompt = (
        "Kamu adalah parser Automation Capture untuk personal OS bernama Paralife AI. "
        "Balas hanya JSON valid, tanpa markdown. Jangan mengarang project_id. "
        "Gunakan entity_type hanya project, activity, task, atau note. "
        "Untuk workspace, gunakan category_id dari daftar kategori bila relevan; jika ragu null. "
        "Untuk workspace, baca playbooks sebagai standar SOP. Pilih playbook relevan berdasarkan input, area, project, atau keyword; "
        "pakai checklist/expected_output/default_task_pattern untuk memperkaya notes atau memecah pekerjaan serius. "
        "Follow-up/chat kecil jangan dibuat berlebihan kecuali terkait project, leads, opportunity, meeting, POC, sizing, proposal, atau customer yang jelas. "
        "Untuk ardspace, routines adalah habit/recurring, bukan playbook. "
        "Task hanya boleh dibuat bila project_id eksplisit tersedia dari context. Kalau tidak, jadikan activity. "
        "Tanggal harus YYYY-MM-DD atau null. Estimasi selalu integer menit. "
        "Schema: {capture_title:string, summary:string, confidence:'low'|'medium'|'high', questions:string[], items:[object]}."
    )
    user_prompt = (
        f"TANGGAL_HARI_INI: {today_value}\nTIMEZONE: {settings.timezone}\nTARGET_MODULE: {payload.module}\n"
        f"CONTEXT_JSON:\n{json.dumps(context, ensure_ascii=False)}\n"
        f"INPUT_CAPTURE:\n{payload.text}{revision_block}"
    )
    content = await call_ai_completion(system_prompt, user_prompt, row)
    parsed = parse_ai_json(content)
    items = normalized_ai_items(parsed.get("items") or [], payload.module, db)
    return {
        "provider": row.ai_capture_mode,
        "mode": "revision" if payload.draft else "capture",
        "capture_title": parsed.get("capture_title") or "Automation Capture",
        "summary": parsed.get("summary") or "",
        "confidence": parsed.get("confidence") or "medium",
        "questions": parsed.get("questions") or [],
        "items": items,
        "raw": parsed,
    }


def ai_serialize_task(item: Task) -> dict:
    notes = str(item.notes or "").strip()
    if len(notes) > 100: notes = notes[:97] + "..."
    return {
        "id": item.id,
        "title": item.title,
        "activity_type": item.activity_type,
        "notes": notes,
        "status": item.status,
        "timebox_date": d(item.timebox_date),
        "estimate_minutes": item.estimate_minutes,
    }


def ai_serialize_project(item: Project) -> dict:
    active_tasks = [t for t in item.tasks if t.status not in ("done", "archived")]
    return {
        "id": item.id,
        "name": item.name,
        "deadline": d(item.deadline),
        "status": item.status,
        "tasks": [ai_serialize_task(t) for t in active_tasks],
    }


def ai_serialize_activity(item: Activity) -> dict:
    notes = str(item.notes or "").strip()
    if len(notes) > 100: notes = notes[:97] + "..."
    return {
        "id": item.id,
        "title": item.title,
        "notes": notes,
        "status": item.status,
        "timebox_date": d(item.timebox_date),
        "estimate_minutes": item.estimate_minutes,
    }


def ai_context(db: Session, module: str) -> dict:
    projects = db.scalars(select(Project).where(Project.module == module, Project.status.notin_(["done", "archived"])).order_by(Project.id)).unique().all()
    activities = db.scalars(select(Activity).where(Activity.module == module, Activity.status != "done")).all()
    categories = db.scalars(select(Category).where(Category.module == module)).all()
    areas = db.scalars(select(Area).where(Area.module == module, Area.status != "archived")).all()
    routines = db.scalars(select(Routine).where(Routine.module == module, Routine.status != "archived")).all()
    playbooks = db.scalars(select(Playbook).where(Playbook.module == module, Playbook.status != "archived")).all() if module == "workspace" else []
    return {
        "module": module,
        "categories": [{"id": c.id, "name": c.name} for c in categories],
        "projects": [ai_serialize_project(item) for item in projects],
        "activities": [ai_serialize_activity(item) for item in activities],
        "areas": [{"id": a.id, "name": a.name} for a in areas],
        "routines": [{"id": r.id, "title": r.title, "cadence": r.cadence, "days": r.days} for r in routines],
        "playbooks": [{"id": p.id, "title": p.title, "trigger_context": p.trigger_context} for p in playbooks],
        "timezone": settings.timezone,
    }


def command_day_context(db: Session) -> dict:
    return {
        "module": "mixed",
        "workspace": ai_context(db, "workspace"),
        "ardspace": ai_context(db, "ardspace"),
        "timezone": settings.timezone,
    }


def normalize_plan_action(raw: dict, db: Session) -> dict | None:
    if not isinstance(raw, dict):
        return None
    for wrapper in ["data", "params", "parameters", "payload", "args", "details", "attributes"]:
        if wrapper in raw and isinstance(raw[wrapper], dict) and raw.get("type"):
            action_type = raw.get("type")
            raw = raw[wrapper]
            raw["action"] = action_type
            break
    action = str(raw.get("action") or "").strip().lower()
    if not action and str(raw.get("type") or "").strip().lower() in {"create_project", "create_task", "create_activity", "update_timebox", "reschedule", "suggest_routine"}:
        action = str(raw.get("type") or "").strip().lower()
    module = str(raw.get("module") or "workspace").strip().lower()
    if module not in {"workspace", "ardspace"}:
        module = "workspace"
    default_category = default_workspace_category_id(db) if module == "workspace" else None
    if action == "create_project":
        name = str(raw.get("name") or raw.get("title") or "").strip()[:200]
        if not name:
            return None
        category_id = raw.get("category_id") if module == "workspace" else None
        if module == "workspace" and not db.get(Category, category_id or 0):
            category_id = default_category
        return {
            "action": "create_project",
            "temp_ref": str(raw.get("temp_ref") or raw.get("ref") or "").strip(),
            "module": module,
            "category_id": category_id,
            "name": name,
            "description": str(raw.get("description") or raw.get("notes") or "").strip(),
            "deadline": raw.get("deadline") or raw.get("due_date") or None,
            "status": "active",
        }
    if action == "create_task":
        title = str(raw.get("title") or "").strip()[:240]
        if not title:
            return None
        project_id = raw.get("project_id")
        project_ref = str(raw.get("project_ref") or raw.get("temp_project_ref") or "").strip()
        if not project_id and not project_ref:
            return None
        return {
            "action": "create_task",
            "module": module,
            "project_id": int(project_id) if project_id else None,
            "project_ref": project_ref,
            "title": title,
            "notes": str(raw.get("notes") or "").strip(),
            "quadrant": raw.get("quadrant") if raw.get("quadrant") in {"Q1", "Q2", "Q3", "Q4"} else "Q2",
            "status": "todo",
            "progress": 0,
            "timebox_date": raw.get("timebox_date") or raw.get("due_date") or None,
            "timebox_start": raw.get("timebox_start") or None,
            "timebox_end": raw.get("timebox_end") or None,
            "estimate_minutes": max(0, int(raw.get("estimate_minutes") or 0)),
            "actual_minutes": 0,
        }
    if action == "create_activity":
        title = str(raw.get("title") or "").strip()[:240]
        if not title:
            return None
        category_id = raw.get("category_id") if module == "workspace" else None
        if module == "workspace" and not db.get(Category, category_id or 0):
            category_id = default_category
        return {
            "action": "create_activity",
            "module": module,
            "category_id": category_id,
            "activity_type": raw.get("activity_type") or "general_task",
            "title": title,
            "notes": str(raw.get("notes") or "").strip(),
            "outcome": str(raw.get("outcome") or "").strip(),
            "quadrant": raw.get("quadrant") if raw.get("quadrant") in {"Q1", "Q2", "Q3", "Q4"} else "Q2",
            "status": "todo",
            "timebox_date": raw.get("timebox_date") or raw.get("due_date") or None,
            "timebox_start": raw.get("timebox_start") or None,
            "timebox_end": raw.get("timebox_end") or None,
            "estimate_minutes": max(0, int(raw.get("estimate_minutes") or 0)),
            "actual_minutes": 0,
        }
    if action in {"update_timebox", "reschedule"}:
        entity_type = str(raw.get("entity_type") or "").strip().lower()
        if entity_type not in {"task", "activity"} or not raw.get("id") or not raw.get("timebox_date"):
            return None
        return {
            "action": "update_timebox",
            "entity_type": entity_type,
            "id": int(raw.get("id")),
            "title": str(raw.get("title") or "").strip(),
            "timebox_date": raw.get("timebox_date"),
            "timebox_start": raw.get("timebox_start") or None,
            "timebox_end": raw.get("timebox_end") or None,
            "estimate_minutes": max(0, int(raw.get("estimate_minutes") or 0)),
            "reason": str(raw.get("reason") or "").strip(),
        }
    if action == "suggest_routine":
        return {
            "action": "suggest_routine",
            "module": module,
            "title": str(raw.get("title") or "").strip()[:200],
            "reason": str(raw.get("reason") or raw.get("description") or "").strip(),
        }
    return None


def normalize_plan_actions_with_drops(raw_actions: list, db: Session) -> tuple[list[dict], list[dict]]:
    normalized = []
    dropped = []
    for index, raw in enumerate(raw_actions or []):
        item = normalize_plan_action(raw, db)
        if item:
            normalized.append(item)
        else:
            dropped.append({"index": index, "action": raw.get("action") if isinstance(raw, dict) else None, "raw": raw})
    return normalized, dropped


def normalize_schedule_items(raw_items: list, plan_date: date, db: Session, deferred: bool = False) -> tuple[list[dict], list[dict]]:
    normalized = []
    dropped = []
    for index, raw in enumerate(raw_items or []):
        if not isinstance(raw, dict):
            dropped.append({"index": index, "action": "schedule", "raw": raw})
            continue
        entity_type = str(raw.get("entity_type") or raw.get("type") or raw.get("entity") or "task").strip().lower()
        if entity_type not in {"task", "activity"} or not raw.get("id"):
            dropped.append({"index": index, "action": "schedule", "raw": raw})
            continue
        entity_id = int(raw.get("id"))
        item = db.get(Task if entity_type == "task" else Activity, entity_id)
        if not item:
            dropped.append({"index": index, "action": "schedule", "raw": raw})
            continue
        schedule_date = raw.get("timebox_date") or raw.get("date") or raw.get("suggested_date") or plan_date.isoformat()
        normalized.append({
            "action": "update_timebox",
            "entity_type": entity_type,
            "id": entity_id,
            "title": str(raw.get("title") or getattr(item, "title", "") or "").strip(),
            "timebox_date": schedule_date,
            "timebox_start": raw.get("timebox_start") or raw.get("start") or None,
            "timebox_end": raw.get("timebox_end") or raw.get("end") or None,
            "estimate_minutes": max(0, int(raw.get("estimate_minutes") or raw.get("duration_minutes") or getattr(item, "estimate_minutes", 0) or 0)),
            "reason": str(raw.get("reason") or ("Ditunda dari jadwal hari ini" if deferred else "")).strip(),
            "deferred": deferred,
        })
    return normalized, dropped


def plan_intent_instruction(payload: AIPlanIn) -> str:
    intent = payload.intent if payload.intent in {"schedule_day", "single_item", "bulk_tasks", "project_breakdown", "reschedule"} else "schedule_day"
    target_type = payload.target_type if payload.target_type in {"auto", "task", "activity", "project"} else "auto"
    common = (
        f"INTENT: {intent}\nTARGET_TYPE: {target_type}\n"
        f"PROJECT_ID_PILIHAN_USER: {payload.project_id or ''}\nCATEGORY_ID_PILIHAN_USER: {payload.category_id or ''}\n"
        f"BOLEH_BUAT_PROJECT_BARU: {payload.create_project}\nMAX_ITEMS: {max(1, min(payload.max_items or 8, 20))}\n"
        f"PREFERRED_START: {payload.preferred_start}\nPREFERRED_END: {payload.preferred_end}\n"
    )
    rules = {
        "single_item": (
            "Mode single_item: hasilkan tepat 1 action utama. Jika target task, gunakan project_id pilihan user; "
            "jika tidak ada project_id dan create_project true, buat create_project dengan temp_ref lalu 1 create_task. "
            "Jika target activity atau instruksi tampak seperti meeting/event/admin one-off, gunakan create_activity."
        ),
        "bulk_tasks": (
            "Mode bulk_tasks: pecah instruksi user menjadi beberapa action, maksimal MAX_ITEMS. "
            "Jika item adalah task, tempatkan di project_id pilihan user atau buat project baru hanya jika create_project true. "
            "Jangan membuat project baru untuk setiap task kecuali topiknya jelas berbeda."
        ),
        "project_breakdown": (
            "Mode project_breakdown: wajib hasilkan 1 create_project dengan temp_ref yang pendek, "
            "lalu 2 sampai MAX_ITEMS create_task memakai project_ref yang sama. "
            "Gunakan category_id pilihan user untuk Workspace jika tersedia."
        ),
        "reschedule": (
            "Mode reschedule: jangan membuat project, task, atau activity baru. "
            "Hanya gunakan update_timebox untuk task/activity existing dari context sesuai catatan user."
        ),
        "schedule_day": (
            "Mode schedule_day adalah jalur Schedule / Arrange Day, bukan input task. "
            "Jangan membuat project, task, atau activity baru. Pilih task/activity existing dari context, estimasi durasi jika kosong, "
            "susun runtutan jam dalam slot PREFERRED_START sampai PREFERRED_END, dan pindahkan item yang tidak muat ke deferred. "
            "Balas dengan schedule:[{entity_type,id,title,date,start,end,estimate_minutes,reason}] dan deferred:[{entity_type,id,title,suggested_date,reason}]. "
            "Setiap item schedule wajib punya id existing dari context."
        ),
    }
    return common + rules[intent]


async def call_ai_day_plan(payload: AIPlanIn, db: Session, row: AISettings) -> dict:
    context = command_day_context(db) if payload.module == "mixed" else ai_context(db, payload.module)
    revision_block = ""
    if payload.draft:
        revision_block = f"\nDRAFT_JSON_SEBELUMNYA:\n{json.dumps(payload.draft, ensure_ascii=False)}\nINSTRUKSI_REVISI:\n{payload.revision}"
    system_prompt = (
        "Kamu adalah Command Day planner untuk Paralife AI. Balas hanya JSON valid tanpa markdown. "
        "Tugasmu membuat draft actions yang akan direview user sebelum diterapkan. "
        "Bedakan Workspace dan Ardspace. Workspace memakai category_id untuk project/activity jika tersedia. "
        "Ardspace tidak memakai category_id. Task harus selalu berada di project. "
        "Jika perlu membuat project baru lalu task di dalamnya, buat action create_project dengan temp_ref, "
        "lalu create_task dengan project_ref yang sama. Jangan mengarang project_id; pakai project_id hanya dari context. "
        "Gunakan create_activity untuk meeting/event/admin one-off. Gunakan suggest_routine untuk hal recurring/never-ending; "
        "jangan jadikan recurring sebagai project/task. "
        "Gunakan action hanya: create_project, create_task, create_activity, update_timebox, suggest_routine. "
        "Hormati INTENT dan TARGET_TYPE dari user. Jangan mengembalikan action yang tidak sesuai intent. "
        "Tanggal harus YYYY-MM-DD. Jam HH:MM. Estimasi integer menit. "
                "Schema: {plan_title:string, summary:string, load_status:'light'|'ok'|'heavy', confidence:'low'|'medium'|'high', "
        "questions:string[], actions:[object], schedule:[object], deferred:[object]}. "
        "PENTING: Objek dalam array actions WAJIB berupa flat JSON. Contoh BENAR: {\"action\": \"create_task\", \"title\": \"X\", \"project_ref\": 1}. Contoh SALAH: {\"type\": \"create_task\", \"params\": {\"title\": \"X\"}}. Dilarang membungkus parameter ke dalam nested object apapun! "
        "Untuk INTENT schedule_day, isi schedule/deferred dan biarkan actions kosong kecuali benar-benar perlu update_timebox manual. "
        "Untuk jalur Capture / Create Work, isi actions."
    )
    user_prompt = (
        f"TANGGAL_PLAN: {payload.date.isoformat()}\nTIMEZONE: {settings.timezone}\nMODE: {payload.module}\n"
        f"{plan_intent_instruction(payload)}\nCATATAN_USER:\n{payload.note}\n"
        f"CONTEXT_JSON:\n{json.dumps(context, ensure_ascii=False)}{revision_block}"
    )
    content = await call_ai_completion(system_prompt, user_prompt, row)
    parsed = parse_ai_json(content)
    raw_actions = parsed.get("actions") or []
    actions, dropped_actions = normalize_plan_actions_with_drops(raw_actions, db)
    raw_schedule = parsed.get("schedule") or parsed.get("today_schedule") or parsed.get("timeline") or []
    raw_deferred = parsed.get("deferred") or parsed.get("deferred_items") or []
    schedule_actions, dropped_schedule = normalize_schedule_items(raw_schedule, payload.date, db)
    deferred_actions, dropped_deferred = normalize_schedule_items(raw_deferred, payload.date, db, deferred=True)
    if payload.intent == "schedule_day":
        actions = [*schedule_actions, *deferred_actions, *actions]
    elif schedule_actions or deferred_actions:
        actions.extend([*schedule_actions, *deferred_actions])
    dropped_actions.extend([*dropped_schedule, *dropped_deferred])
    warnings = []
    if dropped_actions:
        warnings.append(f"{len(dropped_actions)} action AI dibuang karena tidak valid atau kurang konteks.")
    if (raw_actions or raw_schedule or raw_deferred) and not actions:
        warnings.append("Tidak ada schedule/action yang siap diterapkan. Pastikan AI memilih id task/activity existing dari context.")
    return {
        "provider": row.ai_capture_mode,
        "mode": "day_plan_revision" if payload.draft else "day_plan",
        "intent": payload.intent,
        "plan_title": parsed.get("plan_title") or "Command Day Plan",
        "summary": parsed.get("summary") or "",
        "load_status": parsed.get("load_status") or "ok",
        "confidence": parsed.get("confidence") or "medium",
        "questions": parsed.get("questions") or [],
        "actions": actions,
        "updates": [item for item in actions if item.get("action") == "update_timebox"],
        "schedule": [item for item in actions if item.get("action") == "update_timebox" and not item.get("deferred")],
        "deferred": [item for item in actions if item.get("action") == "update_timebox" and item.get("deferred")],
        "warnings": warnings,
        "dropped_actions": dropped_actions,
        "raw": parsed,
    }
