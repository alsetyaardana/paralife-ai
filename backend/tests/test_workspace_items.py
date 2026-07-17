def _setup_fixture(client, csrf):
    """Creates a small mixed Task+Activity dataset covering both modules and
    every status, including a Task and an Activity that share the same
    numeric id-adjacent range so id-collision behavior can be verified."""
    cat_ws = client.post("/api/categories", json={"module": "workspace", "name": "Work Cat", "color": "#000"}, headers={"X-CSRF-Token": csrf}).json()
    proj = client.post("/api/projects", json={"module": "workspace", "name": "Findable Project", "category_id": cat_ws["id"], "description": "", "status": "active", "sort_order": 0}, headers={"X-CSRF-Token": csrf}).json()

    def make_task(title, status, timebox_date=None):
        return client.post("/api/tasks", json={
            "project_id": proj["id"], "title": title, "notes": "", "quadrant": "Q1",
            "status": status, "progress": 0, "timebox_date": timebox_date,
            "estimate_minutes": 0, "actual_minutes": 0, "sort_order": 0,
        }, headers={"X-CSRF-Token": csrf}).json()

    def make_activity(title, status, module="workspace", timebox_date=None, outcome=""):
        return client.post("/api/activities", json={
            "module": module, "category_id": cat_ws["id"] if module == "workspace" else None,
            "activity_type": "general", "title": title, "notes": "", "outcome": outcome,
            "quadrant": "Q1", "status": status, "timebox_date": timebox_date,
            "estimate_minutes": 0, "actual_minutes": 0,
        }, headers={"X-CSRF-Token": csrf}).json()

    tasks = {
        "todo": make_task("Task Todo", "todo", "2026-08-01"),
        "pending": make_task("Task Pending", "pending", "2026-08-02"),
        "doing": make_task("Task Doing", "doing", "2026-08-03"),
        "deferred": make_task("Task Deferred", "deferred", "2026-08-04"),
        "done": make_task("Task Done", "done", "2026-08-05"),
        "archived": make_task("Task Archived", "archived", "2026-08-06"),
        "unique": make_task("UniqueSearchTerm Zephyr", "todo", "2026-08-10"),
    }
    activities = {
        "todo": make_activity("Activity Todo", "todo", timebox_date="2026-08-01"),
        "archived": make_activity("Activity Archived", "archived", timebox_date="2026-08-06"),
        "personal": make_activity("Personal Activity", "todo", module="ardspace", timebox_date="2026-08-07"),
        "outcome_search": make_activity("Plain Title", "done", timebox_date="2026-08-08", outcome="RareOutcomeWord"),
    }
    return proj, tasks, activities


def test_unified_endpoint_returns_task_and_activity(auth_client):
    client, csrf = auth_client
    _setup_fixture(client, csrf)
    res = client.get("/api/workspace/items", params={"page_size": 100})
    assert res.status_code == 200
    body = res.json()
    types = {item["item_type"] for item in body["items"]}
    assert types == {"task", "activity"}


def test_task_and_activity_same_id_do_not_collide(auth_client):
    client, csrf = auth_client
    proj, tasks, activities = _setup_fixture(client, csrf)
    # Find a task/activity pair sharing the same numeric id (small dataset -> likely id 1 on each table).
    res = client.get("/api/workspace/items", params={"page_size": 100})
    items = res.json()["items"]
    by_type_id = {(i["item_type"], i["id"]) for i in items}
    task_ids = {i["id"] for i in items if i["item_type"] == "task"}
    activity_ids = {i["id"] for i in items if i["item_type"] == "activity"}
    assert task_ids & activity_ids  # sanity: this dataset does have overlapping raw ids
    # Every (type, id) pair is unique even though raw ids collide across tables.
    assert len(by_type_id) == len(items)


def test_default_excludes_archived_task_and_activity(auth_client):
    client, csrf = auth_client
    _setup_fixture(client, csrf)
    res = client.get("/api/workspace/items", params={"page_size": 100})
    titles = {i["title"] for i in res.json()["items"]}
    assert "Task Archived" not in titles
    assert "Activity Archived" not in titles


def test_status_archived_returns_archived_task_and_activity(auth_client):
    client, csrf = auth_client
    _setup_fixture(client, csrf)
    res = client.get("/api/workspace/items", params={"status": "archived", "page_size": 100})
    titles = {i["title"] for i in res.json()["items"]}
    assert "Task Archived" in titles
    assert "Activity Archived" in titles


def test_item_type_task_only(auth_client):
    client, csrf = auth_client
    _setup_fixture(client, csrf)
    res = client.get("/api/workspace/items", params={"item_type": "task", "page_size": 100})
    assert all(i["item_type"] == "task" for i in res.json()["items"])


def test_item_type_activity_only(auth_client):
    client, csrf = auth_client
    _setup_fixture(client, csrf)
    res = client.get("/api/workspace/items", params={"item_type": "activity", "page_size": 100})
    items = res.json()["items"]
    assert items
    assert all(i["item_type"] == "activity" for i in items)


def test_item_type_all_returns_both(auth_client):
    client, csrf = auth_client
    _setup_fixture(client, csrf)
    res = client.get("/api/workspace/items", params={"item_type": "all", "page_size": 100})
    types = {i["item_type"] for i in res.json()["items"]}
    assert types == {"task", "activity"}


def test_filter_by_each_active_status(auth_client):
    client, csrf = auth_client
    _setup_fixture(client, csrf)
    for status in ("todo", "pending", "doing", "deferred", "done"):
        res = client.get("/api/workspace/items", params={"status": status, "page_size": 100})
        assert res.status_code == 200
        assert all(i["status"] == status for i in res.json()["items"])
        assert len(res.json()["items"]) >= 1


def test_filter_by_module_work_and_personal(auth_client):
    client, csrf = auth_client
    _setup_fixture(client, csrf)
    work = client.get("/api/workspace/items", params={"module": "workspace", "page_size": 100}).json()["items"]
    personal = client.get("/api/workspace/items", params={"module": "ardspace", "page_size": 100}).json()["items"]
    assert all(i["module"] == "workspace" for i in work)
    assert any(i["title"] == "Personal Activity" for i in personal)
    assert all(i["module"] == "ardspace" for i in personal)


def test_filter_by_project(auth_client):
    client, csrf = auth_client
    proj, tasks, activities = _setup_fixture(client, csrf)
    res = client.get("/api/workspace/items", params={"project_id": proj["id"], "page_size": 100})
    items = res.json()["items"]
    assert items
    assert all(i["item_type"] == "task" for i in items)  # activities never have a project


def test_search_matches_task_title(auth_client):
    client, csrf = auth_client
    _setup_fixture(client, csrf)
    res = client.get("/api/workspace/items", params={"search": "UniqueSearchTerm"})
    titles = [i["title"] for i in res.json()["items"]]
    assert "UniqueSearchTerm Zephyr" in titles


def test_search_matches_activity_outcome(auth_client):
    client, csrf = auth_client
    _setup_fixture(client, csrf)
    res = client.get("/api/workspace/items", params={"search": "RareOutcomeWord"})
    titles = [i["title"] for i in res.json()["items"]]
    assert "Plain Title" in titles


def test_search_matches_project_name(auth_client):
    client, csrf = auth_client
    _setup_fixture(client, csrf)
    res = client.get("/api/workspace/items", params={"search": "Findable Project", "page_size": 100})
    items = res.json()["items"]
    assert any(i["item_type"] == "task" for i in items)


def test_date_range_filter(auth_client):
    client, csrf = auth_client
    _setup_fixture(client, csrf)
    res = client.get("/api/workspace/items", params={"date_from": "2026-08-05", "date_to": "2026-08-06", "status": "done", "page_size": 100})
    titles = [i["title"] for i in res.json()["items"]]
    assert titles == ["Task Done"]


def test_pagination_first_and_next_page_no_overlap(auth_client):
    client, csrf = auth_client
    _setup_fixture(client, csrf)
    page1 = client.get("/api/workspace/items", params={"page": 1, "page_size": 3}).json()
    page2 = client.get("/api/workspace/items", params={"page": 2, "page_size": 3}).json()
    keys1 = {(i["item_type"], i["id"]) for i in page1["items"]}
    keys2 = {(i["item_type"], i["id"]) for i in page2["items"]}
    assert not (keys1 & keys2)
    assert len(page1["items"]) == 3


def test_total_count_and_total_pages_correct(auth_client):
    client, csrf = auth_client
    _setup_fixture(client, csrf)
    all_items = client.get("/api/workspace/items", params={"page_size": 100}).json()
    total = all_items["total"]
    paged = client.get("/api/workspace/items", params={"page_size": 2}).json()
    assert paged["total"] == total
    import math
    assert paged["total_pages"] == math.ceil(total / 2)


def test_stable_sorting_across_pages(auth_client):
    client, csrf = auth_client
    _setup_fixture(client, csrf)
    full = client.get("/api/workspace/items", params={"page_size": 100}).json()["items"]
    reconstructed = []
    page = 1
    while True:
        chunk = client.get("/api/workspace/items", params={"page": page, "page_size": 3}).json()
        reconstructed.extend(chunk["items"])
        if page >= chunk["total_pages"]:
            break
        page += 1
    full_keys = [(i["item_type"], i["id"]) for i in full]
    reconstructed_keys = [(i["item_type"], i["id"]) for i in reconstructed]
    assert full_keys == reconstructed_keys


def test_invalid_page_is_clamped_not_broken(auth_client):
    client, csrf = auth_client
    _setup_fixture(client, csrf)
    res = client.get("/api/workspace/items", params={"page": 9999, "page_size": 3})
    assert res.status_code == 200
    body = res.json()
    assert body["page"] <= body["total_pages"]


def test_invalid_page_size_rejected_safely(auth_client):
    client, csrf = auth_client
    _setup_fixture(client, csrf)
    res = client.get("/api/workspace/items", params={"page_size": 99999})
    assert res.status_code == 422  # validated, not silently ignored or crashing


def test_invalid_item_type_normalizes_to_all(auth_client):
    client, csrf = auth_client
    _setup_fixture(client, csrf)
    res = client.get("/api/workspace/items", params={"item_type": "bogus", "page_size": 100})
    assert res.status_code == 200
    types = {i["item_type"] for i in res.json()["items"]}
    assert types == {"task", "activity"}


def test_invalid_status_normalizes_to_default_exclusion(auth_client):
    client, csrf = auth_client
    _setup_fixture(client, csrf)
    res = client.get("/api/workspace/items", params={"status": "bogus", "page_size": 100})
    assert res.status_code == 200
    titles = {i["title"] for i in res.json()["items"]}
    assert "Task Archived" not in titles  # falls back to default (exclude archived), not an error


def test_unified_endpoint_requires_session(client):
    res = client.get("/api/workspace/items")
    assert res.status_code == 401


def test_task_module_is_derived_from_project_and_totals_stay_isolated(auth_client):
    client, csrf = auth_client
    work_category = client.post(
        "/api/categories",
        json={"module": "workspace", "name": "Boundary Cat", "color": "#123456"},
        headers={"X-CSRF-Token": csrf},
    ).json()
    work_project = client.post(
        "/api/projects",
        json={
            "module": "workspace", "category_id": work_category["id"],
            "name": "Work Boundary", "description": "", "status": "active",
        },
        headers={"X-CSRF-Token": csrf},
    ).json()
    ard_project = client.post(
        "/api/projects",
        json={"module": "ardspace", "name": "Ard Boundary", "description": "", "status": "active"},
        headers={"X-CSRF-Token": csrf},
    ).json()

    common = {
        "notes": "", "quadrant": "Q2", "status": "todo", "progress": 0,
        "estimate_minutes": 0, "actual_minutes": 0,
    }
    work_task = client.post(
        "/api/tasks",
        json={**common, "module": "workspace", "project_id": work_project["id"], "title": "Only Work"},
        headers={"X-CSRF-Token": csrf},
    )
    ard_task = client.post(
        "/api/tasks",
        json={**common, "module": "ardspace", "project_id": ard_project["id"], "title": "Only Ard"},
        headers={"X-CSRF-Token": csrf},
    )
    assert work_task.status_code == 200
    assert work_task.json()["module"] == "workspace"
    assert ard_task.status_code == 200
    assert ard_task.json()["module"] == "ardspace"

    work = client.get("/api/workspace/items", params={"module": "workspace", "item_type": "task"}).json()
    ard = client.get("/api/workspace/items", params={"module": "ardspace", "item_type": "task"}).json()
    assert work["total"] == 1
    assert ard["total"] == 1
    assert [item["title"] for item in work["items"]] == ["Only Work"]
    assert [item["title"] for item in ard["items"]] == ["Only Ard"]


def test_task_create_rejects_cross_module_project_selection(auth_client):
    client, csrf = auth_client
    work_category = client.post(
        "/api/categories",
        json={"module": "workspace", "name": "Cross Module Cat", "color": "#123456"},
        headers={"X-CSRF-Token": csrf},
    ).json()
    work_project = client.post(
        "/api/projects",
        json={
            "module": "workspace", "category_id": work_category["id"],
            "name": "Work Only", "description": "", "status": "active",
        },
        headers={"X-CSRF-Token": csrf},
    ).json()
    response = client.post(
        "/api/tasks",
        json={
            "module": "ardspace", "project_id": work_project["id"], "title": "Wrong Module",
            "notes": "", "quadrant": "Q2", "status": "todo", "progress": 0,
            "estimate_minutes": 0, "actual_minutes": 0,
        },
        headers={"X-CSRF-Token": csrf},
    )
    assert response.status_code == 400
    assert "module" in response.json()["detail"].lower()


def test_task_without_project_is_unsupported_and_not_created(auth_client):
    client, csrf = auth_client
    response = client.post(
        "/api/tasks",
        json={
            "module": "ardspace", "project_id": 999999, "title": "No Project",
            "notes": "", "quadrant": "Q2", "status": "todo", "progress": 0,
            "estimate_minutes": 0, "actual_minutes": 0,
        },
        headers={"X-CSRF-Token": csrf},
    )
    assert response.status_code == 404
    body = client.get(
        "/api/workspace/items",
        params={"module": "ardspace", "item_type": "task", "search": "No Project"},
    ).json()
    assert body["total"] == 0


def test_invalid_module_is_rejected_instead_of_falling_back_to_workspace(auth_client):
    client, _csrf = auth_client
    response = client.get("/api/workspace/items", params={"module": "invalid"})
    assert response.status_code == 400
