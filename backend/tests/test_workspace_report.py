def _setup(client, csrf, module="workspace"):
    cat = client.post("/api/categories", json={"module": "workspace", "name": "ReportCat", "color": "#000"}, headers={"X-CSRF-Token": csrf}).json()
    proj = client.post("/api/projects", json={"module": "workspace", "name": "ReportProj", "category_id": cat["id"], "description": "", "status": "active", "sort_order": 0}, headers={"X-CSRF-Token": csrf}).json()

    def make_task(title, status, timebox_date=None, notes=""):
        return client.post("/api/tasks", json={
            "project_id": proj["id"], "title": title, "notes": notes, "quadrant": "Q1",
            "status": status, "progress": 100 if status == "done" else 0, "timebox_date": timebox_date,
            "estimate_minutes": 0, "actual_minutes": 0, "sort_order": 0,
        }, headers={"X-CSRF-Token": csrf}).json()

    def make_activity(title, status, act_module="workspace", timebox_date=None, outcome="", notes=""):
        return client.post("/api/activities", json={
            "module": act_module, "category_id": cat["id"] if act_module == "workspace" else None,
            "activity_type": "general", "title": title, "notes": notes, "outcome": outcome,
            "quadrant": "Q1", "status": status, "timebox_date": timebox_date,
            "estimate_minutes": 0, "actual_minutes": 0,
        }, headers={"X-CSRF-Token": csrf}).json()

    def mark_done(item_type, item_id):
        if item_type == "task":
            item = client.get(f"/api/tasks/{item_id}").json()
            return client.put(f"/api/tasks/{item_id}", json={
                "project_id": item["project_id"], "title": item["title"], "notes": item["notes"], "quadrant": item["quadrant"],
                "status": "done", "progress": 100, "timebox_date": item["timebox_date"],
                "estimate_minutes": item["estimate_minutes"], "actual_minutes": item["actual_minutes"], "sort_order": 0,
            }, headers={"X-CSRF-Token": csrf}).json()
        else:
            item = client.get(f"/api/activities/{item_id}").json()
            return client.put(f"/api/activities/{item_id}", json={
                "module": item["module"], "category_id": item["category_id"], "activity_type": item["activity_type"],
                "title": item["title"], "notes": item["notes"], "outcome": item["outcome"], "quadrant": item["quadrant"],
                "status": "done", "timebox_date": item["timebox_date"],
                "estimate_minutes": item["estimate_minutes"], "actual_minutes": item["actual_minutes"],
            }, headers={"X-CSRF-Token": csrf}).json()

    return proj, make_task, make_activity, mark_done


# ── Report inclusion/exclusion ──────────────────────────────────────────────

def test_done_task_appears_in_report(auth_client):
    client, csrf = auth_client
    _, make_task, _, _ = _setup(client, csrf)
    t = make_task("T", "done")
    res = client.get("/api/workspace/report", params={"page_size": 100})
    assert t["id"] in [i["id"] for i in res.json()["items"] if i["item_type"] == "task"]

def test_done_activity_appears_in_report(auth_client):
    client, csrf = auth_client
    _, _, make_activity, _ = _setup(client, csrf)
    a = make_activity("A", "done")
    res = client.get("/api/workspace/report", params={"page_size": 100})
    assert a["id"] in [i["id"] for i in res.json()["items"] if i["item_type"] == "activity"]

def test_archived_task_excluded(auth_client):
    client, csrf = auth_client
    _, make_task, _, _ = _setup(client, csrf)
    make_task("T", "archived")
    res = client.get("/api/workspace/report", params={"page_size": 100})
    assert "T" not in [i["title"] for i in res.json()["items"]]

def test_archived_activity_excluded(auth_client):
    client, csrf = auth_client
    _, _, make_activity, _ = _setup(client, csrf)
    make_activity("A", "archived")
    res = client.get("/api/workspace/report", params={"page_size": 100})
    assert "A" not in [i["title"] for i in res.json()["items"]]

def test_todo_excluded(auth_client):
    client, csrf = auth_client
    _, make_task, _, _ = _setup(client, csrf)
    make_task("T", "todo")
    res = client.get("/api/workspace/report", params={"page_size": 100})
    assert "T" not in [i["title"] for i in res.json()["items"]]

def test_pending_excluded(auth_client):
    client, csrf = auth_client
    _, make_task, _, _ = _setup(client, csrf)
    make_task("T", "pending")
    res = client.get("/api/workspace/report", params={"page_size": 100})
    assert "T" not in [i["title"] for i in res.json()["items"]]

def test_doing_excluded(auth_client):
    client, csrf = auth_client
    _, make_task, _, _ = _setup(client, csrf)
    make_task("T", "doing")
    res = client.get("/api/workspace/report", params={"page_size": 100})
    assert "T" not in [i["title"] for i in res.json()["items"]]

def test_deferred_excluded(auth_client):
    client, csrf = auth_client
    _, make_task, _, _ = _setup(client, csrf)
    make_task("T", "deferred")
    res = client.get("/api/workspace/report", params={"page_size": 100})
    assert "T" not in [i["title"] for i in res.json()["items"]]


# ── Period filter uses completed_at, not scheduled/updated ─────────────────

def test_filter_uses_completed_at(auth_client):
    client, csrf = auth_client
    _, make_task, _, _ = _setup(client, csrf)
    t = make_task("T", "done", timebox_date="2020-01-01")  # scheduled long ago, but completed "now"
    res = client.get("/api/workspace/report", params={"page_size": 100})
    item = next(i for i in res.json()["items"] if i["id"] == t["id"] and i["item_type"] == "task")
    assert item["completed_at"] is not None
    # Filtering to a window that excludes today must exclude this item, proving
    # scheduled_date (2020-01-01) is not what's being filtered.
    res2 = client.get("/api/workspace/report", params={"date_from": "2020-01-01", "date_to": "2020-01-02", "page_size": 100})
    assert t["id"] not in [i["id"] for i in res2.json()["items"] if i["item_type"] == "task"]

def test_scheduled_date_does_not_affect_period(auth_client):
    client, csrf = auth_client
    _, make_task, _, _ = _setup(client, csrf)
    from app.core.dates import business_today
    today_str = business_today().isoformat()
    t = make_task("T", "done", timebox_date="2099-12-31")
    res = client.get("/api/workspace/report", params={"date_from": today_str, "date_to": today_str, "page_size": 100})
    assert t["id"] in [i["id"] for i in res.json()["items"] if i["item_type"] == "task"]

def test_updated_date_does_not_affect_period(auth_client):
    client, csrf = auth_client
    _, make_task, _, mark_done = _setup(client, csrf)
    t = make_task("T", "todo")
    mark_done("task", t["id"])
    # Touch updated_at again without changing status (still done) — completed_at should be unaffected.
    item = client.get(f"/api/tasks/{t['id']}").json()
    client.put(f"/api/tasks/{t['id']}", json={
        "project_id": item["project_id"], "title": "T renamed", "notes": item["notes"], "quadrant": item["quadrant"],
        "status": "done", "progress": 100, "timebox_date": item["timebox_date"],
        "estimate_minutes": item["estimate_minutes"], "actual_minutes": item["actual_minutes"], "sort_order": 0,
    }, headers={"X-CSRF-Token": csrf})
    from app.core.dates import business_today
    today_str = business_today().isoformat()
    res = client.get("/api/workspace/report", params={"date_from": today_str, "date_to": today_str, "page_size": 100})
    assert t["id"] in [i["id"] for i in res.json()["items"] if i["item_type"] == "task"]


# ── Deterministic completed_at boundary coverage ────────────────────────────
#
# These tests never read the real wall clock: completed_at (and, where needed,
# updated_at) are set directly on the row after the normal "mark done" API
# call, and date_from/date_to are literal ISO strings. This proves the report
# period filter's actual semantics (completed_at, business-timezone day
# boundaries) independently of what day/month/weekday the suite happens to
# run on.
#
# Business timezone is fixed Asia/Jakarta (UTC+7, no DST), so a business day
# D's UTC bounds are always [D-1 17:00:00.000000, D 16:59:59.999999]. FIXED_DAY
# (2026-03-17, a Tuesday) is deliberately mid-month/mid-week so the "far
# outside the period" fixtures below don't accidentally land back inside it.

from datetime import date, datetime, timedelta  # noqa: E402

FIXED_DAY = date(2026, 3, 17)
FIXED_DAY_START_UTC = datetime(2026, 3, 16, 17, 0, 0)
FIXED_DAY_END_UTC = datetime(2026, 3, 17, 16, 59, 59, 999999)
FAR_OUTSIDE_UTC = datetime(2020, 1, 1, 0, 0, 0)


def _set_row_timestamps(db_session, item_type, item_id, *, completed_at=None, updated_at=None):
    from app.models import Activity, Task

    model = Task if item_type == "task" else Activity
    item = db_session.get(model, item_id)
    if completed_at is not None:
        item.completed_at = completed_at
    if updated_at is not None:
        item.updated_at = updated_at
    db_session.commit()


def test_far_scheduled_date_with_completed_at_inside_period_is_included(auth_client, db_session):
    client, csrf = auth_client
    _, make_task, _, mark_done = _setup(client, csrf)
    t = make_task("T", "todo", timebox_date="2099-12-31")
    mark_done("task", t["id"])
    _set_row_timestamps(db_session, "task", t["id"], completed_at=FIXED_DAY_START_UTC + timedelta(hours=6))

    res = client.get("/api/workspace/report", params={
        "date_from": FIXED_DAY.isoformat(), "date_to": FIXED_DAY.isoformat(), "page_size": 100,
    })
    assert t["id"] in [i["id"] for i in res.json()["items"] if i["item_type"] == "task"]


def test_scheduled_date_inside_period_with_completed_at_outside_is_excluded(auth_client, db_session):
    client, csrf = auth_client
    _, make_task, _, mark_done = _setup(client, csrf)
    t = make_task("T", "todo", timebox_date=FIXED_DAY.isoformat())
    mark_done("task", t["id"])
    _set_row_timestamps(db_session, "task", t["id"], completed_at=FAR_OUTSIDE_UTC)

    res = client.get("/api/workspace/report", params={
        "date_from": FIXED_DAY.isoformat(), "date_to": FIXED_DAY.isoformat(), "page_size": 100,
    })
    assert t["id"] not in [i["id"] for i in res.json()["items"] if i["item_type"] == "task"]


def test_updated_at_inside_period_with_completed_at_outside_is_excluded(auth_client, db_session):
    client, csrf = auth_client
    _, make_task, _, mark_done = _setup(client, csrf)
    t = make_task("T", "todo")
    mark_done("task", t["id"])
    _set_row_timestamps(
        db_session, "task", t["id"],
        completed_at=FAR_OUTSIDE_UTC,
        updated_at=FIXED_DAY_START_UTC + timedelta(hours=6),
    )

    res = client.get("/api/workspace/report", params={
        "date_from": FIXED_DAY.isoformat(), "date_to": FIXED_DAY.isoformat(), "page_size": 100,
    })
    assert t["id"] not in [i["id"] for i in res.json()["items"] if i["item_type"] == "task"]


def test_custom_range_multi_day_follows_completed_at_only(auth_client, db_session):
    client, csrf = auth_client
    _, make_task, _, mark_done = _setup(client, csrf)
    inside = make_task("Inside", "todo")
    outside = make_task("Outside", "todo")
    mark_done("task", inside["id"])
    mark_done("task", outside["id"])
    _set_row_timestamps(db_session, "task", inside["id"], completed_at=FIXED_DAY_START_UTC + timedelta(days=1))
    _set_row_timestamps(db_session, "task", outside["id"], completed_at=FAR_OUTSIDE_UTC)

    res = client.get("/api/workspace/report", params={
        "date_from": (FIXED_DAY - timedelta(days=2)).isoformat(),
        "date_to": (FIXED_DAY + timedelta(days=2)).isoformat(),
        "page_size": 100,
    })
    ids = [i["id"] for i in res.json()["items"] if i["item_type"] == "task"]
    assert inside["id"] in ids
    assert outside["id"] not in ids


def test_completed_at_exactly_at_date_from_boundary_is_included(auth_client, db_session):
    client, csrf = auth_client
    _, make_task, _, mark_done = _setup(client, csrf)
    t = make_task("T", "todo")
    mark_done("task", t["id"])
    _set_row_timestamps(db_session, "task", t["id"], completed_at=FIXED_DAY_START_UTC)

    res = client.get("/api/workspace/report", params={
        "date_from": FIXED_DAY.isoformat(), "date_to": FIXED_DAY.isoformat(), "page_size": 100,
    })
    assert t["id"] in [i["id"] for i in res.json()["items"] if i["item_type"] == "task"]


def test_completed_at_exactly_at_date_to_boundary_is_included(auth_client, db_session):
    client, csrf = auth_client
    _, make_task, _, mark_done = _setup(client, csrf)
    t = make_task("T", "todo")
    mark_done("task", t["id"])
    _set_row_timestamps(db_session, "task", t["id"], completed_at=FIXED_DAY_END_UTC)

    res = client.get("/api/workspace/report", params={
        "date_from": FIXED_DAY.isoformat(), "date_to": FIXED_DAY.isoformat(), "page_size": 100,
    })
    assert t["id"] in [i["id"] for i in res.json()["items"] if i["item_type"] == "task"]


def test_completed_at_one_microsecond_before_range_is_excluded(auth_client, db_session):
    client, csrf = auth_client
    _, make_task, _, mark_done = _setup(client, csrf)
    t = make_task("T", "todo")
    mark_done("task", t["id"])
    _set_row_timestamps(db_session, "task", t["id"], completed_at=FIXED_DAY_START_UTC - timedelta(microseconds=1))

    res = client.get("/api/workspace/report", params={
        "date_from": FIXED_DAY.isoformat(), "date_to": FIXED_DAY.isoformat(), "page_size": 100,
    })
    assert t["id"] not in [i["id"] for i in res.json()["items"] if i["item_type"] == "task"]


def test_completed_at_one_microsecond_after_range_is_excluded(auth_client, db_session):
    client, csrf = auth_client
    _, make_task, _, mark_done = _setup(client, csrf)
    t = make_task("T", "todo")
    mark_done("task", t["id"])
    _set_row_timestamps(db_session, "task", t["id"], completed_at=FIXED_DAY_END_UTC + timedelta(microseconds=1))

    res = client.get("/api/workspace/report", params={
        "date_from": FIXED_DAY.isoformat(), "date_to": FIXED_DAY.isoformat(), "page_size": 100,
    })
    assert t["id"] not in [i["id"] for i in res.json()["items"] if i["item_type"] == "task"]


def test_module_isolation_holds_within_deterministic_period(auth_client, db_session):
    client, csrf = auth_client
    _, _, make_activity, mark_done = _setup(client, csrf)
    workspace_item = make_activity("Work Done", "todo", act_module="workspace")
    personal_item = make_activity("Personal Done", "todo", act_module="ardspace")
    mark_done("activity", workspace_item["id"])
    mark_done("activity", personal_item["id"])
    _set_row_timestamps(db_session, "activity", workspace_item["id"], completed_at=FIXED_DAY_START_UTC + timedelta(hours=6))
    _set_row_timestamps(db_session, "activity", personal_item["id"], completed_at=FIXED_DAY_START_UTC + timedelta(hours=6))

    period = {"date_from": FIXED_DAY.isoformat(), "date_to": FIXED_DAY.isoformat(), "page_size": 100}
    workspace_res = client.get("/api/workspace/report", params={**period, "module": "workspace"})
    ardspace_res = client.get("/api/workspace/report", params={**period, "module": "ardspace"})

    assert "Work Done" in [i["title"] for i in workspace_res.json()["items"]]
    assert "Personal Done" not in [i["title"] for i in workspace_res.json()["items"]]
    assert "Personal Done" in [i["title"] for i in ardspace_res.json()["items"]]
    assert "Work Done" not in [i["title"] for i in ardspace_res.json()["items"]]


def test_completed_at_across_month_boundary_is_correctly_included(auth_client, db_session):
    # Feb 2026 has 28 days (not a leap year) — completed_at lands on the last
    # business day of February (2026-02-28), with a range that spans into March.
    month_boundary_start_utc = datetime(2026, 2, 27, 17, 0, 0)
    client, csrf = auth_client
    _, make_task, _, mark_done = _setup(client, csrf)
    t = make_task("T", "todo")
    mark_done("task", t["id"])
    _set_row_timestamps(db_session, "task", t["id"], completed_at=month_boundary_start_utc + timedelta(hours=3))

    res = client.get("/api/workspace/report", params={
        "date_from": "2026-02-27", "date_to": "2026-03-02", "page_size": 100,
    })
    assert t["id"] in [i["id"] for i in res.json()["items"] if i["item_type"] == "task"]

    excluded_res = client.get("/api/workspace/report", params={
        "date_from": "2026-03-01", "date_to": "2026-03-02", "page_size": 100,
    })
    assert t["id"] not in [i["id"] for i in excluded_res.json()["items"] if i["item_type"] == "task"]


# ── Period presets (frontend computes the range; backend just filters) ─────

def test_this_week_range(auth_client):
    client, csrf = auth_client
    from app.core.dates import business_today
    from datetime import timedelta
    today = business_today()
    monday = today - timedelta(days=today.weekday())
    sunday = monday + timedelta(days=6)
    _, make_task, _, _ = _setup(client, csrf)
    t = make_task("T", "done")
    res = client.get("/api/workspace/report", params={"date_from": monday.isoformat(), "date_to": sunday.isoformat(), "page_size": 100})
    assert t["id"] in [i["id"] for i in res.json()["items"] if i["item_type"] == "task"]

def test_last_week_range_excludes_todays_completion(auth_client):
    client, csrf = auth_client
    from app.core.dates import business_today
    from datetime import timedelta
    today = business_today()
    last_monday = today - timedelta(days=today.weekday() + 7)
    last_sunday = last_monday + timedelta(days=6)
    _, make_task, _, _ = _setup(client, csrf)
    t = make_task("T", "done")  # completed "now" (today), not last week
    res = client.get("/api/workspace/report", params={"date_from": last_monday.isoformat(), "date_to": last_sunday.isoformat(), "page_size": 100})
    assert t["id"] not in [i["id"] for i in res.json()["items"] if i["item_type"] == "task"]

def test_this_month_range(auth_client):
    client, csrf = auth_client
    from app.core.dates import business_today
    today = business_today()
    month_start = today.replace(day=1)
    _, make_task, _, _ = _setup(client, csrf)
    t = make_task("T", "done")
    res = client.get("/api/workspace/report", params={"date_from": month_start.isoformat(), "date_to": today.isoformat(), "page_size": 100})
    assert t["id"] in [i["id"] for i in res.json()["items"] if i["item_type"] == "task"]

def test_custom_range(auth_client):
    client, csrf = auth_client
    from app.core.dates import business_today
    today = business_today().isoformat()
    _, make_task, _, _ = _setup(client, csrf)
    t = make_task("T", "done")
    res = client.get("/api/workspace/report", params={"date_from": today, "date_to": today, "page_size": 100})
    assert t["id"] in [i["id"] for i in res.json()["items"] if i["item_type"] == "task"]


# ── Module isolation ────────────────────────────────────────────────────────

def test_workspace_does_not_mix_ardspace(auth_client):
    client, csrf = auth_client
    _, _, make_activity, _ = _setup(client, csrf)
    make_activity("Personal Done", "done", act_module="ardspace")
    res = client.get("/api/workspace/report", params={"module": "workspace", "page_size": 100})
    assert "Personal Done" not in [i["title"] for i in res.json()["items"]]

def test_ardspace_does_not_mix_workspace(auth_client):
    client, csrf = auth_client
    _, _, make_activity, _ = _setup(client, csrf)
    make_activity("Work Done", "done", act_module="workspace")
    res = client.get("/api/workspace/report", params={"module": "ardspace", "page_size": 100})
    assert "Work Done" not in [i["title"] for i in res.json()["items"]]


# ── Project reference ────────────────────────────────────────────────────────

def test_project_name_available_for_task(auth_client):
    client, csrf = auth_client
    proj, make_task, _, _ = _setup(client, csrf)
    t = make_task("T", "done")
    res = client.get("/api/workspace/report", params={"page_size": 100})
    item = next(i for i in res.json()["items"] if i["id"] == t["id"] and i["item_type"] == "task")
    assert item["project_name"] == proj["name"]

def test_activity_without_project_is_safe(auth_client):
    client, csrf = auth_client
    _, _, make_activity, _ = _setup(client, csrf)
    a = make_activity("A", "done")
    res = client.get("/api/workspace/report", params={"page_size": 100})
    item = next(i for i in res.json()["items"] if i["id"] == a["id"] and i["item_type"] == "activity")
    assert item["project_id"] is None
    assert item["project_name"] is None


# ── Pagination / sorting / count / search ───────────────────────────────────

def test_pagination(auth_client):
    client, csrf = auth_client
    _, make_task, _, _ = _setup(client, csrf)
    for i in range(5):
        make_task(f"T{i}", "done")
    page1 = client.get("/api/workspace/report", params={"page": 1, "page_size": 2}).json()
    page2 = client.get("/api/workspace/report", params={"page": 2, "page_size": 2}).json()
    keys1 = {(i["item_type"], i["id"]) for i in page1["items"]}
    keys2 = {(i["item_type"], i["id"]) for i in page2["items"]}
    assert not (keys1 & keys2)

def test_stable_sorting(auth_client):
    client, csrf = auth_client
    _, make_task, _, _ = _setup(client, csrf)
    for i in range(6):
        make_task(f"T{i}", "done")
    full = client.get("/api/workspace/report", params={"page_size": 100}).json()["items"]
    reconstructed = []
    page = 1
    while True:
        chunk = client.get("/api/workspace/report", params={"page": page, "page_size": 2}).json()
        reconstructed.extend(chunk["items"])
        if page >= chunk["total_pages"]:
            break
        page += 1
    assert [(i["item_type"], i["id"]) for i in full] == [(i["item_type"], i["id"]) for i in reconstructed]

def test_total_count(auth_client):
    client, csrf = auth_client
    _, make_task, _, _ = _setup(client, csrf)
    for i in range(3):
        make_task(f"T{i}", "done")
    res = client.get("/api/workspace/report", params={"page_size": 1}).json()
    assert res["total"] == 3

def test_search(auth_client):
    client, csrf = auth_client
    _, make_task, _, _ = _setup(client, csrf)
    make_task("UniqueSearchable Zephyr", "done")
    res = client.get("/api/workspace/report", params={"search": "UniqueSearchable"})
    assert "UniqueSearchable Zephyr" in [i["title"] for i in res.json()["items"]]


# ── Bulk archive ─────────────────────────────────────────────────────────────

def test_bulk_archive_task(auth_client):
    client, csrf = auth_client
    _, make_task, _, _ = _setup(client, csrf)
    t = make_task("T", "done")
    res = client.post("/api/workspace/report/archive", json={"items": [{"item_type": "task", "id": t["id"]}]}, headers={"X-CSRF-Token": csrf})
    assert res.status_code == 200
    body = res.json()
    assert body["archived_count"] == 1
    assert client.get(f"/api/tasks/{t['id']}").json()["status"] == "archived"

def test_bulk_archive_activity(auth_client):
    client, csrf = auth_client
    _, _, make_activity, _ = _setup(client, csrf)
    a = make_activity("A", "done")
    res = client.post("/api/workspace/report/archive", json={"items": [{"item_type": "activity", "id": a["id"]}]}, headers={"X-CSRF-Token": csrf})
    assert res.json()["archived_count"] == 1
    assert client.get(f"/api/activities/{a['id']}").json()["status"] == "archived"

def test_bulk_archive_mixed(auth_client):
    client, csrf = auth_client
    _, make_task, make_activity, _ = _setup(client, csrf)
    t = make_task("T", "done")
    a = make_activity("A", "done")
    res = client.post("/api/workspace/report/archive", json={"items": [
        {"item_type": "task", "id": t["id"]}, {"item_type": "activity", "id": a["id"]},
    ]}, headers={"X-CSRF-Token": csrf})
    body = res.json()
    assert body["archived_count"] == 2
    assert body["failed_count"] == 0

def test_completed_at_preserved_after_archive(auth_client):
    client, csrf = auth_client
    _, make_task, _, _ = _setup(client, csrf)
    t = make_task("T", "done")
    completed_before = client.get(f"/api/tasks/{t['id']}").json()["completed_at"]
    client.post("/api/workspace/report/archive", json={"items": [{"item_type": "task", "id": t["id"]}]}, headers={"X-CSRF-Token": csrf})
    completed_after = client.get(f"/api/tasks/{t['id']}").json()["completed_at"]
    assert completed_before == completed_after
    assert completed_after is not None

def test_notes_preserved_after_archive(auth_client):
    client, csrf = auth_client
    _, make_task, _, _ = _setup(client, csrf)
    t = make_task("T", "done", notes="important notes")
    client.post("/api/workspace/report/archive", json={"items": [{"item_type": "task", "id": t["id"]}]}, headers={"X-CSRF-Token": csrf})
    assert client.get(f"/api/tasks/{t['id']}").json()["notes"] == "important notes"

def test_outcome_preserved_after_archive(auth_client):
    client, csrf = auth_client
    _, _, make_activity, _ = _setup(client, csrf)
    a = make_activity("A", "done", outcome="great result")
    client.post("/api/workspace/report/archive", json={"items": [{"item_type": "activity", "id": a["id"]}]}, headers={"X-CSRF-Token": csrf})
    assert client.get(f"/api/activities/{a['id']}").json()["outcome"] == "great result"

def test_project_preserved_after_archive(auth_client):
    client, csrf = auth_client
    proj, make_task, _, _ = _setup(client, csrf)
    t = make_task("T", "done")
    client.post("/api/workspace/report/archive", json={"items": [{"item_type": "task", "id": t["id"]}]}, headers={"X-CSRF-Token": csrf})
    assert client.get(f"/api/tasks/{t['id']}").json()["project_id"] == proj["id"]

def test_invalid_item_rejected_with_reason(auth_client):
    client, csrf = auth_client
    res = client.post("/api/workspace/report/archive", json={"items": [{"item_type": "task", "id": 999999}]}, headers={"X-CSRF-Token": csrf})
    body = res.json()
    assert body["archived_count"] == 0
    assert body["failed_count"] == 1

def test_non_done_item_rejected(auth_client):
    client, csrf = auth_client
    _, make_task, _, _ = _setup(client, csrf)
    t = make_task("T", "todo")
    res = client.post("/api/workspace/report/archive", json={"items": [{"item_type": "task", "id": t["id"]}]}, headers={"X-CSRF-Token": csrf})
    body = res.json()
    assert body["failed_count"] == 1
    assert client.get(f"/api/tasks/{t['id']}").json()["status"] == "todo"

def test_bulk_archive_requires_csrf(auth_client):
    client, csrf = auth_client
    _, make_task, _, _ = _setup(client, csrf)
    t = make_task("T", "done")
    res = client.post("/api/workspace/report/archive", json={"items": [{"item_type": "task", "id": t["id"]}]})
    assert res.status_code in (401, 403)

def test_report_requires_authentication(client):
    res = client.get("/api/workspace/report")
    assert res.status_code == 401

def test_partial_failure_response_shape(auth_client):
    client, csrf = auth_client
    _, make_task, _, _ = _setup(client, csrf)
    good = make_task("Good", "done")
    res = client.post("/api/workspace/report/archive", json={"items": [
        {"item_type": "task", "id": good["id"]},
        {"item_type": "task", "id": 999999},
    ]}, headers={"X-CSRF-Token": csrf})
    body = res.json()
    assert body["archived_count"] == 1
    assert body["failed_count"] == 1
    assert len(body["failed"]) == 1
    assert body["failed"][0]["id"] == 999999
