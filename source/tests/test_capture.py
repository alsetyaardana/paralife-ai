"""Tests for M9 Quick Capture & AI — /api/ai/capture and /api/ai/apply endpoints."""
import pytest
from app.models import Category


# ---------------------------------------------------------------------------
# POST /api/ai/capture — auth + CSRF + validation guards
# ---------------------------------------------------------------------------

def test_capture_requires_auth(client):
    res = client.post("/api/ai/capture", json={"text": "Buat meeting dengan klien"})
    assert res.status_code == 401


def test_capture_requires_csrf(auth_client):
    client, _csrf = auth_client
    res = client.post("/api/ai/capture", json={"text": "Buat meeting dengan klien"})
    assert res.status_code == 403


def test_capture_rejects_empty_text(auth_client):
    client, csrf = auth_client
    res = client.post(
        "/api/ai/capture",
        json={"text": ""},
        headers={"X-CSRF-Token": csrf},
    )
    assert res.status_code == 422


def test_capture_rejects_missing_text(auth_client):
    client, csrf = auth_client
    res = client.post(
        "/api/ai/capture",
        json={"module": "workspace"},
        headers={"X-CSRF-Token": csrf},
    )
    assert res.status_code == 422


def test_capture_ai_not_configured_returns_409(auth_client):
    """AI keys are not seeded in tests — expect 409 provider not configured."""
    client, csrf = auth_client
    res = client.post(
        "/api/ai/capture",
        json={"text": "Buat meeting dengan klien besok", "module": "workspace"},
        headers={"X-CSRF-Token": csrf},
    )
    assert res.status_code == 409


def test_capture_accepts_ardspace_module(auth_client):
    """ardspace module should pass validation (409 on AI not configured, not 422)."""
    client, csrf = auth_client
    res = client.post(
        "/api/ai/capture",
        json={"text": "Olahraga pagi setiap hari", "module": "ardspace"},
        headers={"X-CSRF-Token": csrf},
    )
    assert res.status_code == 409  # AI not configured, not a validation error


def test_capture_rejects_invalid_module(auth_client):
    """validate_module should reject unknown modules with 400."""
    client, csrf = auth_client
    res = client.post(
        "/api/ai/capture",
        json={"text": "Test", "module": "invalid_module"},
        headers={"X-CSRF-Token": csrf},
    )
    assert res.status_code == 400


# ---------------------------------------------------------------------------
# POST /api/ai/apply — auth + CSRF + entity creation
# ---------------------------------------------------------------------------

def test_apply_requires_auth(client):
    res = client.post("/api/ai/apply", json={"items": []})
    assert res.status_code == 401


def test_apply_requires_csrf(auth_client):
    client, _csrf = auth_client
    res = client.post("/api/ai/apply", json={"items": []})
    assert res.status_code == 403


def test_apply_creates_activity(auth_client, db_session):
    client, csrf = auth_client
    cat = Category(module="workspace", name="General", color="#000000")
    db_session.add(cat)
    db_session.commit()
    db_session.refresh(cat)

    res = client.post(
        "/api/ai/apply",
        json={
            "items": [
                {
                    "entity_type": "activity",
                    "module": "workspace",
                    "category_id": cat.id,
                    "activity_type": "general_task",
                    "title": "Meeting dengan klien",
                    "notes": "Bahas proposal Q3",
                    "outcome": "",
                    "quadrant": "Q2",
                    "status": "todo",
                    "estimate_minutes": 60,
                    "actual_minutes": 0,
                }
            ]
        },
        headers={"X-CSRF-Token": csrf},
    )
    assert res.status_code == 200
    data = res.json()
    assert data["ok"] is True
    assert len(data["created"]) == 1
    assert data["created"][0]["entity_type"] == "activity"
    assert data["created"][0]["title"] == "Meeting dengan klien"
    assert isinstance(data["created"][0]["id"], int)


def test_apply_creates_note(auth_client):
    client, csrf = auth_client
    import datetime

    res = client.post(
        "/api/ai/apply",
        json={
            "items": [
                {
                    "entity_type": "note",
                    "title": "Refleksi harian",
                    "slug": "",
                    "content": "Hari ini produktif sekali",
                    "entry_type": "journal",
                    "keywords": "",
                    "status": "draft",
                    "visibility": "internal",
                    "note_date": datetime.date.today().isoformat(),
                }
            ]
        },
        headers={"X-CSRF-Token": csrf},
    )
    assert res.status_code == 200
    data = res.json()
    assert data["ok"] is True
    assert data["created"][0]["entity_type"] == "note"
    assert data["created"][0]["title"] == "Refleksi harian"


def test_apply_rejects_unknown_entity_type(auth_client):
    client, csrf = auth_client
    res = client.post(
        "/api/ai/apply",
        json={"items": [{"entity_type": "unknown_type", "title": "Test"}]},
        headers={"X-CSRF-Token": csrf},
    )
    assert res.status_code == 400


def test_apply_empty_items_returns_ok(auth_client):
    client, csrf = auth_client
    res = client.post(
        "/api/ai/apply",
        json={"items": []},
        headers={"X-CSRF-Token": csrf},
    )
    assert res.status_code == 200
    data = res.json()
    assert data["ok"] is True
    assert data["created"] == []


def test_apply_workspace_activity_requires_category(auth_client):
    """ai_apply does not auto-fill category — workspace activity without category_id → 400."""
    client, csrf = auth_client
    res = client.post(
        "/api/ai/apply",
        json={
            "items": [
                {
                    "entity_type": "activity",
                    "module": "workspace",
                    "activity_type": "general_task",
                    "title": "Riset kompetitor",
                    "notes": "",
                    "outcome": "",
                    "quadrant": "Q2",
                    "status": "todo",
                    "estimate_minutes": 30,
                    "actual_minutes": 0,
                }
            ]
        },
        headers={"X-CSRF-Token": csrf},
    )
    assert res.status_code == 400


def test_apply_ardspace_activity_no_category(auth_client):
    """ardspace activities do not require category_id."""
    client, csrf = auth_client
    res = client.post(
        "/api/ai/apply",
        json={
            "items": [
                {
                    "entity_type": "activity",
                    "module": "ardspace",
                    "activity_type": "general_task",
                    "title": "Olahraga pagi",
                    "notes": "Lari 5km",
                    "outcome": "",
                    "quadrant": "Q2",
                    "status": "todo",
                    "estimate_minutes": 45,
                    "actual_minutes": 0,
                }
            ]
        },
        headers={"X-CSRF-Token": csrf},
    )
    assert res.status_code == 200
    data = res.json()
    assert data["ok"] is True
    assert data["created"][0]["entity_type"] == "activity"


def test_apply_multiple_items(auth_client, db_session):
    client, csrf = auth_client
    import datetime

    cat = Category(module="workspace", name="Work", color="#222222")
    db_session.add(cat)
    db_session.commit()
    db_session.refresh(cat)

    res = client.post(
        "/api/ai/apply",
        json={
            "items": [
                {
                    "entity_type": "activity",
                    "module": "workspace",
                    "category_id": cat.id,
                    "activity_type": "general_task",
                    "title": "Kirim laporan",
                    "notes": "",
                    "outcome": "",
                    "quadrant": "Q2",
                    "status": "todo",
                    "estimate_minutes": 20,
                    "actual_minutes": 0,
                },
                {
                    "entity_type": "note",
                    "title": "Ide fitur baru",
                    "slug": "",
                    "content": "Tambah dark mode ke aplikasi",
                    "entry_type": "journal",
                    "keywords": "",
                    "status": "draft",
                    "visibility": "internal",
                    "note_date": datetime.date.today().isoformat(),
                },
            ]
        },
        headers={"X-CSRF-Token": csrf},
    )
    assert res.status_code == 200
    data = res.json()
    assert data["ok"] is True
    assert len(data["created"]) == 2
    types = {item["entity_type"] for item in data["created"]}
    assert types == {"activity", "note"}


def test_bootstrap_unaffected_by_capture_feature(auth_client):
    """Ensure /api/bootstrap still works without regression after M9."""
    client, csrf = auth_client
    res = client.get("/api/bootstrap")
    assert res.status_code == 200
    data = res.json()
    assert "csrf_token" in data
    assert "user" in data
