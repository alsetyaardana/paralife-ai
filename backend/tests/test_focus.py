from datetime import datetime, timezone

import pytest
from app.models import FocusSession

T_START = "2026-06-29T08:00:00"
T_END = "2026-06-29T08:25:00"


def seed_session(db_session, entity_type=None, entity_id=None, duration=1500):
    s = FocusSession(
        entity_type=entity_type,
        entity_id=entity_id,
        started_at=datetime(2026, 6, 29, 1, 0, 0),
        ended_at=datetime(2026, 6, 29, 1, 25, 0),
        duration_seconds=duration,
        note="",
    )
    db_session.add(s)
    db_session.commit()
    db_session.refresh(s)
    return s


# ── POST /api/focus/sessions ───────────────────────────────────────────────────

def test_create_focus_session_task(auth_client, db_session):
    client, csrf = auth_client
    resp = client.post(
        "/api/focus/sessions",
        json={
            "entity_type": "task",
            "entity_id": 42,
            "started_at": T_START,
            "ended_at": T_END,
            "duration_seconds": 1500,
            "note": "deep work",
        },
        headers={"X-CSRF-Token": csrf},
    )
    assert resp.status_code == 200
    data = resp.json()
    assert data["entity_type"] == "task"
    assert data["entity_id"] == 42
    assert data["duration_seconds"] == 1500
    assert data["note"] == "deep work"
    assert data["id"] is not None


def test_create_focus_session_activity(auth_client, db_session):
    client, csrf = auth_client
    resp = client.post(
        "/api/focus/sessions",
        json={
            "entity_type": "activity",
            "entity_id": 7,
            "started_at": T_START,
            "ended_at": T_END,
            "duration_seconds": 300,
        },
        headers={"X-CSRF-Token": csrf},
    )
    assert resp.status_code == 200
    assert resp.json()["entity_type"] == "activity"


def test_create_focus_session_no_entity(auth_client, db_session):
    client, csrf = auth_client
    resp = client.post(
        "/api/focus/sessions",
        json={"started_at": T_START, "ended_at": T_END, "duration_seconds": 60},
        headers={"X-CSRF-Token": csrf},
    )
    assert resp.status_code == 200
    data = resp.json()
    assert data["entity_type"] is None
    assert data["entity_id"] is None


def test_create_focus_session_invalid_entity_type(auth_client, db_session):
    client, csrf = auth_client
    resp = client.post(
        "/api/focus/sessions",
        json={"entity_type": "routine", "entity_id": 1, "started_at": T_START, "ended_at": T_END, "duration_seconds": 60},
        headers={"X-CSRF-Token": csrf},
    )
    assert resp.status_code == 422


def test_create_focus_session_negative_duration(auth_client, db_session):
    client, csrf = auth_client
    resp = client.post(
        "/api/focus/sessions",
        json={"started_at": T_START, "ended_at": T_END, "duration_seconds": -1},
        headers={"X-CSRF-Token": csrf},
    )
    assert resp.status_code == 422


def test_create_focus_session_requires_csrf(auth_client, db_session):
    client, _csrf = auth_client
    resp = client.post(
        "/api/focus/sessions",
        json={"started_at": T_START, "ended_at": T_END, "duration_seconds": 60},
    )
    assert resp.status_code == 403


def test_create_focus_session_requires_auth(client, db_session):
    resp = client.post(
        "/api/focus/sessions",
        json={"started_at": T_START, "ended_at": T_END, "duration_seconds": 60},
    )
    assert resp.status_code == 401


# ── GET /api/focus/sessions ────────────────────────────────────────────────────

def test_list_focus_sessions(auth_client, db_session):
    client, _csrf = auth_client
    seed_session(db_session, entity_type="task", entity_id=1, duration=900)
    seed_session(db_session, entity_type="activity", entity_id=2, duration=300)

    resp = client.get("/api/focus/sessions")
    assert resp.status_code == 200
    data = resp.json()
    assert "sessions" in data
    assert len(data["sessions"]) == 2


def test_list_focus_sessions_empty(auth_client, db_session):
    client, _csrf = auth_client
    resp = client.get("/api/focus/sessions")
    assert resp.status_code == 200
    assert resp.json()["sessions"] == []


def test_list_focus_sessions_requires_auth(client, db_session):
    resp = client.get("/api/focus/sessions")
    assert resp.status_code == 401


def test_list_focus_sessions_max_20(auth_client, db_session):
    client, _csrf = auth_client
    for _ in range(25):
        seed_session(db_session, duration=60)
    resp = client.get("/api/focus/sessions")
    assert resp.status_code == 200
    assert len(resp.json()["sessions"]) == 20


# ── Bootstrap compatibility ────────────────────────────────────────────────────

def test_bootstrap_unaffected(auth_client, db_session):
    client, _csrf = auth_client
    seed_session(db_session, entity_type="task", entity_id=1, duration=600)
    resp = client.get("/api/bootstrap")
    assert resp.status_code == 200
    data = resp.json()
    assert "csrf_token" in data
    assert "user" in data
