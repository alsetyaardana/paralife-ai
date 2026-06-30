from datetime import date, timedelta

import pytest
from app.models import Area, Routine, RoutineLog


def seed_area_and_routines(db_session):
    area = Area(module="ardspace", name="Kesehatan", color="#48BB78", status="active", sort_order=0)
    db_session.add(area)
    db_session.flush()

    r1 = Routine(
        module="ardspace",
        area_id=area.id,
        title="Morning stretch",
        cadence="daily",
        status="active",
        sort_order=0,
        checklist="- Peregangan 5 menit\n- Minum air\n- Tarik napas dalam",
    )
    r2 = Routine(
        module="ardspace",
        area_id=area.id,
        title="Jurnal malam",
        cadence="daily",
        status="active",
        sort_order=1,
    )
    db_session.add_all([r1, r2])
    db_session.commit()
    db_session.refresh(r1)
    db_session.refresh(r2)
    return area, r1, r2


# ── GET /api/ardspace/areas ────────────────────────────────────────────────────

def test_list_areas_returns_ardspace_only(auth_client, db_session):
    client, _csrf = auth_client
    area, _r1, _r2 = seed_area_and_routines(db_session)

    resp = client.get("/api/ardspace/areas")
    assert resp.status_code == 200
    data = resp.json()
    assert "areas" in data
    assert len(data["areas"]) == 1
    assert data["areas"][0]["id"] == area.id
    assert data["areas"][0]["name"] == "Kesehatan"
    assert data["areas"][0]["module"] == "ardspace"


def test_list_areas_empty(auth_client, db_session):
    client, _csrf = auth_client
    resp = client.get("/api/ardspace/areas")
    assert resp.status_code == 200
    assert resp.json()["areas"] == []


def test_list_areas_requires_auth(client, db_session):
    seed_area_and_routines(db_session)
    resp = client.get("/api/ardspace/areas")
    assert resp.status_code == 401


# ── GET /api/ardspace/routines ─────────────────────────────────────────────────

def test_list_routines(auth_client, db_session):
    client, _csrf = auth_client
    area, r1, r2 = seed_area_and_routines(db_session)

    resp = client.get("/api/ardspace/routines")
    assert resp.status_code == 200
    ids = [r["id"] for r in resp.json()["routines"]]
    assert r1.id in ids
    assert r2.id in ids


def test_list_routines_includes_checklist(auth_client, db_session):
    client, _csrf = auth_client
    _area, r1, _r2 = seed_area_and_routines(db_session)

    resp = client.get("/api/ardspace/routines")
    assert resp.status_code == 200
    r1_data = next(r for r in resp.json()["routines"] if r["id"] == r1.id)
    assert "Peregangan" in r1_data["checklist"]


# ── POST /api/routines/{id}/complete ──────────────────────────────────────────

def test_complete_routine(auth_client, db_session):
    client, csrf = auth_client
    _area, r1, _r2 = seed_area_and_routines(db_session)

    resp = client.post(
        f"/api/routines/{r1.id}/complete",
        json={"done_date": "2026-06-29", "notes": ""},
        headers={"X-CSRF-Token": csrf},
    )
    assert resp.status_code == 200
    assert resp.json()["last_done_date"] == "2026-06-29"


def test_complete_routine_is_idempotent(auth_client, db_session):
    client, csrf = auth_client
    _area, r1, _r2 = seed_area_and_routines(db_session)

    for _ in range(2):
        resp = client.post(
            f"/api/routines/{r1.id}/complete",
            json={"done_date": "2026-06-29", "notes": "done"},
            headers={"X-CSRF-Token": csrf},
        )
        assert resp.status_code == 200

    logs = db_session.query(RoutineLog).filter_by(routine_id=r1.id, done_date=date(2026, 6, 29)).all()
    assert len(logs) == 1


def test_complete_requires_csrf(client, db_session, test_user):
    from fastapi.testclient import TestClient
    _area, r1, _r2 = seed_area_and_routines(db_session)

    class FakeRequest:
        class FakeClient:
            host = "127.0.0.1"
        client = FakeClient()
        headers = {"user-agent": "test"}

    from app.core.auth import create_session
    token, _session = create_session(db_session, test_user, FakeRequest())
    client.cookies.set("paralife_ai_session", token)

    resp = client.post(f"/api/routines/{r1.id}/complete", json={"done_date": "2026-06-29", "notes": ""})
    assert resp.status_code == 403


def test_complete_routine_not_found(auth_client, db_session):
    client, csrf = auth_client
    resp = client.post(
        "/api/routines/99999/complete",
        json={"done_date": "2026-06-29", "notes": ""},
        headers={"X-CSRF-Token": csrf},
    )
    assert resp.status_code == 404


# ── DELETE /api/routines/{id}/complete ────────────────────────────────────────

def test_uncomplete_routine(auth_client, db_session):
    client, csrf = auth_client
    _area, r1, _r2 = seed_area_and_routines(db_session)

    client.post(
        f"/api/routines/{r1.id}/complete",
        json={"done_date": "2026-06-29", "notes": ""},
        headers={"X-CSRF-Token": csrf},
    )

    resp = client.delete(
        f"/api/routines/{r1.id}/complete",
        params={"date": "2026-06-29"},
        headers={"X-CSRF-Token": csrf},
    )
    assert resp.status_code == 200
    assert resp.json()["last_done_date"] is None


def test_uncomplete_restores_previous_last_done_date(auth_client, db_session):
    client, csrf = auth_client
    _area, r1, _r2 = seed_area_and_routines(db_session)

    for d_str in ["2026-06-27", "2026-06-29"]:
        client.post(
            f"/api/routines/{r1.id}/complete",
            json={"done_date": d_str, "notes": ""},
            headers={"X-CSRF-Token": csrf},
        )

    resp = client.delete(
        f"/api/routines/{r1.id}/complete",
        params={"date": "2026-06-29"},
        headers={"X-CSRF-Token": csrf},
    )
    assert resp.status_code == 200
    assert resp.json()["last_done_date"] == "2026-06-27"


def test_uncomplete_nonexistent_log_is_noop(auth_client, db_session):
    client, csrf = auth_client
    _area, r1, _r2 = seed_area_and_routines(db_session)

    resp = client.delete(
        f"/api/routines/{r1.id}/complete",
        params={"date": "2026-06-29"},
        headers={"X-CSRF-Token": csrf},
    )
    assert resp.status_code == 200
    assert resp.json()["last_done_date"] is None


# ── GET /api/routines/{id}/logs ───────────────────────────────────────────────

def test_routine_logs(auth_client, db_session):
    client, csrf = auth_client
    _area, r1, _r2 = seed_area_and_routines(db_session)

    for i in range(3):
        d_str = (date(2026, 6, 27) + timedelta(days=i)).isoformat()
        client.post(
            f"/api/routines/{r1.id}/complete",
            json={"done_date": d_str, "notes": f"day {i}"},
            headers={"X-CSRF-Token": csrf},
        )

    resp = client.get(f"/api/routines/{r1.id}/logs", headers={"X-CSRF-Token": csrf})
    assert resp.status_code == 200
    logs = resp.json()["logs"]
    assert len(logs) == 3
    assert logs[0]["done_date"] == "2026-06-29"


def test_routine_logs_not_found(auth_client, db_session):
    client, csrf = auth_client
    resp = client.get("/api/routines/99999/logs", headers={"X-CSRF-Token": csrf})
    assert resp.status_code == 404


# ── Bootstrap backward compatibility ──────────────────────────────────────────

def test_bootstrap_still_contains_areas_and_routines(auth_client, db_session):
    client, _csrf = auth_client
    seed_area_and_routines(db_session)

    resp = client.get("/api/bootstrap")
    assert resp.status_code == 200
    data = resp.json()
    assert "areas" in data
    assert "routines" in data
    assert "routine_logs" in data
    assert any(a["name"] == "Kesehatan" for a in data["areas"])
    assert any(r["title"] == "Morning stretch" for r in data["routines"])
