"""Tests for PATCH /api/timeboxes/{entity_type}/{item_id} and GET /api/timeboxes."""

import pytest


def _create_task(auth_client):
    client, csrf = auth_client
    cat = client.post("/api/categories", json={"module": "workspace", "name": "Cat", "color": "#000"}, headers={"X-CSRF-Token": csrf})
    proj = client.post("/api/projects", json={"module": "workspace", "name": "Proj", "category_id": cat.json()["id"], "description": "", "status": "active"}, headers={"X-CSRF-Token": csrf})
    task = client.post("/api/tasks", json={"project_id": proj.json()["id"], "title": "Task1", "notes": "", "quadrant": "Q2", "status": "todo", "progress": 0, "estimate_minutes": 0, "actual_minutes": 0}, headers={"X-CSRF-Token": csrf})
    assert task.status_code == 200
    return task.json()["id"]


def _create_activity(auth_client):
    client, csrf = auth_client
    cat = client.post("/api/categories", json={"module": "workspace", "name": "Cat2", "color": "#000"}, headers={"X-CSRF-Token": csrf})
    act = client.post("/api/activities", json={"module": "workspace", "category_id": cat.json()["id"], "activity_type": "general", "title": "Act1", "notes": "", "outcome": "", "quadrant": "Q2", "status": "todo", "estimate_minutes": 0, "actual_minutes": 0}, headers={"X-CSRF-Token": csrf})
    assert act.status_code == 200
    return act.json()["id"]


def test_patch_timebox_task(auth_client):
    client, csrf = auth_client
    task_id = _create_task(auth_client)
    res = client.patch(
        f"/api/timeboxes/task/{task_id}",
        json={"timebox_date": "2026-06-30", "timebox_start": "09:00", "timebox_end": "10:00"},
        headers={"X-CSRF-Token": csrf},
    )
    assert res.status_code == 200
    assert res.json()["ok"] is True


def test_patch_timebox_activity(auth_client):
    client, csrf = auth_client
    act_id = _create_activity(auth_client)
    res = client.patch(
        f"/api/timeboxes/activity/{act_id}",
        json={"timebox_date": "2026-06-30", "timebox_start": "14:00", "timebox_end": "15:30"},
        headers={"X-CSRF-Token": csrf},
    )
    assert res.status_code == 200
    assert res.json()["ok"] is True


def test_patch_timebox_clears_fields(auth_client):
    client, csrf = auth_client
    task_id = _create_task(auth_client)
    client.patch(
        f"/api/timeboxes/task/{task_id}",
        json={"timebox_date": "2026-06-30", "timebox_start": "09:00", "timebox_end": "10:00"},
        headers={"X-CSRF-Token": csrf},
    )
    res = client.patch(
        f"/api/timeboxes/task/{task_id}",
        json={"timebox_date": None, "timebox_start": None, "timebox_end": None},
        headers={"X-CSRF-Token": csrf},
    )
    assert res.status_code == 200


def test_patch_timebox_invalid_range(auth_client):
    client, csrf = auth_client
    task_id = _create_task(auth_client)
    res = client.patch(
        f"/api/timeboxes/task/{task_id}",
        json={"timebox_date": "2026-06-30", "timebox_start": "10:00", "timebox_end": "09:00"},
        headers={"X-CSRF-Token": csrf},
    )
    assert res.status_code == 422


def test_patch_timebox_invalid_entity_type(auth_client):
    client, csrf = auth_client
    res = client.patch(
        "/api/timeboxes/unknown/1",
        json={"timebox_date": "2026-06-30"},
        headers={"X-CSRF-Token": csrf},
    )
    assert res.status_code == 400


def test_patch_timebox_not_found(auth_client):
    client, csrf = auth_client
    res = client.patch(
        "/api/timeboxes/task/99999",
        json={"timebox_date": "2026-06-30"},
        headers={"X-CSRF-Token": csrf},
    )
    assert res.status_code == 404


def test_patch_timebox_requires_csrf(auth_client):
    client, csrf = auth_client
    task_id = _create_task(auth_client)
    res = client.patch(
        f"/api/timeboxes/task/{task_id}",
        json={"timebox_date": "2026-06-30"},
    )
    assert res.status_code in (401, 403)


def test_get_timeboxes_for_date(auth_client):
    client, csrf = auth_client
    task_id = _create_task(auth_client)
    client.patch(
        f"/api/timeboxes/task/{task_id}",
        json={"timebox_date": "2026-06-30", "timebox_start": "09:00", "timebox_end": "10:00"},
        headers={"X-CSRF-Token": csrf},
    )
    res = client.get("/api/timeboxes?date=2026-06-30")
    assert res.status_code == 200
    data = res.json()
    assert data["date"] == "2026-06-30"
    assert any(item["id"] == task_id for item in data["items"])


def test_get_timeboxes_empty_date(auth_client):
    client, csrf = auth_client
    res = client.get("/api/timeboxes?date=2099-01-01")
    assert res.status_code == 200
    assert res.json()["items"] == []


def test_timebox_appears_in_command_day(auth_client):
    client, csrf = auth_client
    task_id = _create_task(auth_client)
    client.patch(
        f"/api/timeboxes/task/{task_id}",
        json={"timebox_date": "2026-06-30", "timebox_start": "08:00", "timebox_end": "09:00"},
        headers={"X-CSRF-Token": csrf},
    )
    res = client.get("/api/command-day?date=2026-06-30")
    assert res.status_code == 200
    assert any(item["id"] == task_id for item in res.json()["timeboxes"])
