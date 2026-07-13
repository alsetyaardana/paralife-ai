from datetime import timedelta

from app.core.dates import business_today


def _setup(client, csrf):
    cat = client.post("/api/categories", json={"module": "workspace", "name": "OverviewCat", "color": "#000"}, headers={"X-CSRF-Token": csrf}).json()
    proj = client.post("/api/projects", json={"module": "workspace", "name": "OverviewProj", "category_id": cat["id"], "description": "", "status": "active", "sort_order": 0}, headers={"X-CSRF-Token": csrf}).json()

    def make_task(title, status, timebox_date=None):
        return client.post("/api/tasks", json={
            "project_id": proj["id"], "title": title, "notes": "", "quadrant": "Q1",
            "status": status, "progress": 0, "timebox_date": timebox_date,
            "estimate_minutes": 0, "actual_minutes": 0, "sort_order": 0,
        }, headers={"X-CSRF-Token": csrf}).json()

    def make_activity(title, status, module="workspace", timebox_date=None):
        return client.post("/api/activities", json={
            "module": module, "category_id": cat["id"] if module == "workspace" else None,
            "activity_type": "general", "title": title, "notes": "", "outcome": "",
            "quadrant": "Q1", "status": status, "timebox_date": timebox_date,
            "estimate_minutes": 0, "actual_minutes": 0,
        }, headers={"X-CSRF-Token": csrf}).json()

    return proj, make_task, make_activity


PAST = "2020-01-01"
FUTURE = "2099-01-01"


# ── status_group=open ──────────────────────────────────────────────────────

def test_open_group_includes_todo(auth_client):
    client, csrf = auth_client
    _, make_task, _ = _setup(client, csrf)
    make_task("T", "todo")
    res = client.get("/api/workspace/items", params={"item_type": "task", "status_group": "open"})
    assert "T" in [i["title"] for i in res.json()["items"]]

def test_open_group_includes_pending(auth_client):
    client, csrf = auth_client
    _, make_task, _ = _setup(client, csrf)
    make_task("T", "pending")
    res = client.get("/api/workspace/items", params={"item_type": "task", "status_group": "open"})
    assert "T" in [i["title"] for i in res.json()["items"]]

def test_open_group_includes_doing(auth_client):
    client, csrf = auth_client
    _, make_task, _ = _setup(client, csrf)
    make_task("T", "doing")
    res = client.get("/api/workspace/items", params={"item_type": "task", "status_group": "open"})
    assert "T" in [i["title"] for i in res.json()["items"]]

def test_open_group_includes_deferred(auth_client):
    client, csrf = auth_client
    _, make_task, _ = _setup(client, csrf)
    make_task("T", "deferred")
    res = client.get("/api/workspace/items", params={"item_type": "task", "status_group": "open"})
    assert "T" in [i["title"] for i in res.json()["items"]]

def test_open_group_excludes_done(auth_client):
    client, csrf = auth_client
    _, make_task, _ = _setup(client, csrf)
    make_task("T", "done")
    res = client.get("/api/workspace/items", params={"item_type": "task", "status_group": "open"})
    assert "T" not in [i["title"] for i in res.json()["items"]]

def test_open_group_excludes_archived(auth_client):
    client, csrf = auth_client
    _, make_task, _ = _setup(client, csrf)
    make_task("T", "archived")
    res = client.get("/api/workspace/items", params={"item_type": "task", "status_group": "open"})
    assert "T" not in [i["title"] for i in res.json()["items"]]

def test_open_group_result_matches_its_own_total(auth_client):
    client, csrf = auth_client
    _, make_task, _ = _setup(client, csrf)
    for s in ("todo", "pending", "doing", "deferred", "done", "archived"):
        make_task(f"T-{s}", s)
    res = client.get("/api/workspace/items", params={"item_type": "task", "status_group": "open", "page_size": 100})
    body = res.json()
    assert body["total"] == 4
    assert len(body["items"]) == 4


# ── overdue=true ────────────────────────────────────────────────────────────

def test_overdue_includes_todo_with_past_date(auth_client):
    client, csrf = auth_client
    _, make_task, _ = _setup(client, csrf)
    make_task("T", "todo", PAST)
    res = client.get("/api/workspace/items", params={"item_type": "task", "overdue": "true"})
    assert "T" in [i["title"] for i in res.json()["items"]]

def test_overdue_includes_pending_with_past_date(auth_client):
    client, csrf = auth_client
    _, make_task, _ = _setup(client, csrf)
    make_task("T", "pending", PAST)
    res = client.get("/api/workspace/items", params={"item_type": "task", "overdue": "true"})
    assert "T" in [i["title"] for i in res.json()["items"]]

def test_overdue_includes_doing_with_past_date(auth_client):
    client, csrf = auth_client
    _, make_task, _ = _setup(client, csrf)
    make_task("T", "doing", PAST)
    res = client.get("/api/workspace/items", params={"item_type": "task", "overdue": "true"})
    assert "T" in [i["title"] for i in res.json()["items"]]

def test_overdue_excludes_deferred(auth_client):
    client, csrf = auth_client
    _, make_task, _ = _setup(client, csrf)
    make_task("T", "deferred", PAST)
    res = client.get("/api/workspace/items", params={"item_type": "task", "overdue": "true"})
    assert "T" not in [i["title"] for i in res.json()["items"]]

def test_overdue_excludes_done(auth_client):
    client, csrf = auth_client
    _, make_task, _ = _setup(client, csrf)
    make_task("T", "done", PAST)
    res = client.get("/api/workspace/items", params={"item_type": "task", "overdue": "true"})
    assert "T" not in [i["title"] for i in res.json()["items"]]

def test_overdue_excludes_archived(auth_client):
    client, csrf = auth_client
    _, make_task, _ = _setup(client, csrf)
    make_task("T", "archived", PAST)
    res = client.get("/api/workspace/items", params={"item_type": "task", "overdue": "true"})
    assert "T" not in [i["title"] for i in res.json()["items"]]

def test_overdue_excludes_items_without_scheduled_date(auth_client):
    client, csrf = auth_client
    _, make_task, _ = _setup(client, csrf)
    make_task("T", "todo", None)
    res = client.get("/api/workspace/items", params={"item_type": "task", "overdue": "true"})
    assert "T" not in [i["title"] for i in res.json()["items"]]

def test_overdue_excludes_today(auth_client):
    client, csrf = auth_client
    _, make_task, _ = _setup(client, csrf)
    make_task("T", "todo", business_today().isoformat())
    res = client.get("/api/workspace/items", params={"item_type": "task", "overdue": "true"})
    assert "T" not in [i["title"] for i in res.json()["items"]]

def test_overdue_excludes_future(auth_client):
    client, csrf = auth_client
    _, make_task, _ = _setup(client, csrf)
    make_task("T", "todo", FUTURE)
    res = client.get("/api/workspace/items", params={"item_type": "task", "overdue": "true"})
    assert "T" not in [i["title"] for i in res.json()["items"]]

def test_overdue_uses_business_today_boundary(auth_client):
    """A task scheduled for yesterday (relative to business_today) is overdue."""
    client, csrf = auth_client
    _, make_task, _ = _setup(client, csrf)
    yesterday = (business_today() - timedelta(days=1)).isoformat()
    make_task("T", "todo", yesterday)
    res = client.get("/api/workspace/items", params={"item_type": "task", "overdue": "true"})
    assert "T" in [i["title"] for i in res.json()["items"]]


# ── validation ────────────────────────────────────────────────────────────

def test_status_and_status_group_together_is_rejected(auth_client):
    client, csrf = auth_client
    res = client.get("/api/workspace/items", params={"status": "todo", "status_group": "open"})
    assert res.status_code == 422

def test_overdue_with_activity_item_type_is_rejected(auth_client):
    client, csrf = auth_client
    res = client.get("/api/workspace/items", params={"item_type": "activity", "overdue": "true"})
    assert res.status_code == 422

def test_overdue_with_all_item_type_is_rejected(auth_client):
    client, csrf = auth_client
    res = client.get("/api/workspace/items", params={"item_type": "all", "overdue": "true"})
    assert res.status_code == 422

def test_invalid_status_group_normalizes_away(auth_client):
    client, csrf = auth_client
    _, make_task, _ = _setup(client, csrf)
    make_task("T", "archived")
    res = client.get("/api/workspace/items", params={"item_type": "task", "status_group": "bogus", "page_size": 100})
    assert res.status_code == 200
    assert "T" not in [i["title"] for i in res.json()["items"]]  # falls back to default archived-exclusion


# ── consistency with Overview metric semantics ─────────────────────────────

def test_workspace_module_does_not_leak_into_ardspace_open_count(auth_client):
    client, csrf = auth_client
    _, make_task, make_activity = _setup(client, csrf)
    make_activity("Personal Open", "todo", module="ardspace")
    res_ws = client.get("/api/workspace/items", params={"item_type": "activity", "status_group": "open", "module": "workspace"})
    res_ard = client.get("/api/workspace/items", params={"item_type": "activity", "status_group": "open", "module": "ardspace"})
    assert "Personal Open" not in [i["title"] for i in res_ws.json()["items"]]
    assert "Personal Open" in [i["title"] for i in res_ard.json()["items"]]

def test_session_authentication_required(client):
    res = client.get("/api/workspace/items", params={"status_group": "open"})
    assert res.status_code == 401
