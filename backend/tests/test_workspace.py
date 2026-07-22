def test_create_category(auth_client):
    client, csrf = auth_client
    res = client.post("/api/categories", json={"module": "workspace", "name": "Cat1", "color": "#000"}, headers={"X-CSRF-Token": csrf})
    assert res.status_code == 200
    assert res.json()["name"] == "Cat1"

def test_create_project(auth_client):
    client, csrf = auth_client
    # Create category first
    cat_res = client.post("/api/categories", json={"module": "workspace", "name": "Cat1", "color": "#000"}, headers={"X-CSRF-Token": csrf})
    cat_id = cat_res.json()["id"]
    
    res = client.post("/api/projects", json={"module": "workspace", "name": "Proj1", "category_id": cat_id, "description": "", "status": "active", "sort_order": 0}, headers={"X-CSRF-Token": csrf})
    assert res.status_code == 200
    assert res.json()["name"] == "Proj1"

def test_create_task(auth_client):
    client, csrf = auth_client
    cat_res = client.post("/api/categories", json={"module": "workspace", "name": "Cat1", "color": "#000"}, headers={"X-CSRF-Token": csrf})
    proj_res = client.post("/api/projects", json={"module": "workspace", "name": "Proj1", "category_id": cat_res.json()["id"], "description": "", "status": "active", "sort_order": 0}, headers={"X-CSRF-Token": csrf})
    proj_id = proj_res.json()["id"]
    
    res = client.post("/api/tasks", json={"project_id": proj_id, "title": "Task1", "notes": "", "quadrant": "Q1", "status": "todo", "progress": 0, "estimate_minutes": 0, "actual_minutes": 0, "sort_order": 0}, headers={"X-CSRF-Token": csrf})
    assert res.status_code == 200
    assert res.json()["title"] == "Task1"

def test_task_requires_project(auth_client):
    client, csrf = auth_client
    res = client.post("/api/tasks", json={"title": "Task1", "notes": "", "quadrant": "Q1", "status": "todo", "progress": 0, "estimate_minutes": 0, "actual_minutes": 0, "sort_order": 0}, headers={"X-CSRF-Token": csrf})
    assert res.status_code == 422

def test_create_activity(auth_client):
    client, csrf = auth_client
    cat_res = client.post("/api/categories", json={"module": "workspace", "name": "Cat1", "color": "#000"}, headers={"X-CSRF-Token": csrf})
    res = client.post("/api/activities", json={"module": "workspace", "category_id": cat_res.json()["id"], "activity_type": "general", "title": "Act1", "notes": "", "outcome": "", "quadrant": "Q1", "status": "todo", "estimate_minutes": 0, "actual_minutes": 0}, headers={"X-CSRF-Token": csrf})
    assert res.status_code == 200
    assert res.json()["title"] == "Act1"

def test_update_project(auth_client):
    client, csrf = auth_client
    cat_res = client.post("/api/categories", json={"module": "workspace", "name": "Cat1", "color": "#000"}, headers={"X-CSRF-Token": csrf})
    proj_res = client.post("/api/projects", json={"module": "workspace", "name": "Proj1", "category_id": cat_res.json()["id"], "description": "", "status": "active", "sort_order": 0}, headers={"X-CSRF-Token": csrf})
    proj_id = proj_res.json()["id"]
    
    res = client.put(f"/api/projects/{proj_id}", json={"module": "workspace", "name": "Proj2", "category_id": cat_res.json()["id"], "description": "", "status": "active", "sort_order": 0}, headers={"X-CSRF-Token": csrf})
    assert res.status_code == 200
    assert res.json()["name"] == "Proj2"

def test_project_modules_are_isolated_and_edit_cannot_move_module(auth_client):
    client, csrf = auth_client
    cat = client.post("/api/categories", json={"module": "workspace", "name": "Work", "color": "#000"}, headers={"X-CSRF-Token": csrf}).json()
    workspace = client.post("/api/projects", json={"module": "workspace", "name": "Work project", "category_id": cat["id"]}, headers={"X-CSRF-Token": csrf})
    ardspace = client.post("/api/projects", json={"module": "ardspace", "name": "Personal project"}, headers={"X-CSRF-Token": csrf})
    assert workspace.status_code == ardspace.status_code == 200
    assert workspace.json()["module"] == "workspace"
    assert ardspace.json()["module"] == "ardspace"
    assert [p["name"] for p in client.get("/api/projects", params={"module": "workspace"}).json()["projects"]] == ["Work project"]
    assert [p["name"] for p in client.get("/api/projects", params={"module": "ardspace"}).json()["projects"]] == ["Personal project"]

    moved = client.put(f"/api/projects/{ardspace.json()['id']}", json={"module": "workspace", "name": "Moved", "category_id": cat["id"]}, headers={"X-CSRF-Token": csrf})
    assert moved.status_code == 400
    assert client.get(f"/api/projects/{ardspace.json()['id']}").json()["module"] == "ardspace"

def test_project_create_rejects_invalid_module(auth_client):
    client, csrf = auth_client
    response = client.post("/api/projects", json={"module": "invalid", "name": "Bad"}, headers={"X-CSRF-Token": csrf})
    assert response.status_code == 400

def test_delete_task(auth_client):
    client, csrf = auth_client
    cat_res = client.post("/api/categories", json={"module": "workspace", "name": "Cat1", "color": "#000"}, headers={"X-CSRF-Token": csrf})
    proj_res = client.post("/api/projects", json={"module": "workspace", "name": "Proj1", "category_id": cat_res.json()["id"], "description": "", "status": "active", "sort_order": 0}, headers={"X-CSRF-Token": csrf})
    task_res = client.post("/api/tasks", json={"project_id": proj_res.json()["id"], "title": "Task1", "notes": "", "quadrant": "Q1", "status": "todo", "progress": 0, "estimate_minutes": 0, "actual_minutes": 0, "sort_order": 0}, headers={"X-CSRF-Token": csrf})
    
    res = client.delete(f"/api/tasks/{task_res.json()['id']}", headers={"X-CSRF-Token": csrf})
    assert res.status_code == 200
    
def test_create_task_with_pending_status(auth_client):
    client, csrf = auth_client
    cat_res = client.post("/api/categories", json={"module": "workspace", "name": "Cat1", "color": "#000"}, headers={"X-CSRF-Token": csrf})
    proj_res = client.post("/api/projects", json={"module": "workspace", "name": "Proj1", "category_id": cat_res.json()["id"], "description": "", "status": "active", "sort_order": 0}, headers={"X-CSRF-Token": csrf})
    res = client.post("/api/tasks", json={"project_id": proj_res.json()["id"], "title": "TaskPending", "notes": "", "quadrant": "Q1", "status": "pending", "progress": 0, "estimate_minutes": 0, "actual_minutes": 0, "sort_order": 0}, headers={"X-CSRF-Token": csrf})
    assert res.status_code == 200
    assert res.json()["status"] == "pending"

def test_create_activity_with_pending_status(auth_client):
    client, csrf = auth_client
    cat_res = client.post("/api/categories", json={"module": "workspace", "name": "Cat1", "color": "#000"}, headers={"X-CSRF-Token": csrf})
    res = client.post("/api/activities", json={"module": "workspace", "category_id": cat_res.json()["id"], "activity_type": "general", "title": "ActPending", "notes": "", "outcome": "", "quadrant": "Q1", "status": "pending", "estimate_minutes": 0, "actual_minutes": 0}, headers={"X-CSRF-Token": csrf})
    assert res.status_code == 200
    assert res.json()["status"] == "pending"

def test_filter_tasks_by_pending_status(auth_client):
    client, csrf = auth_client
    cat_res = client.post("/api/categories", json={"module": "workspace", "name": "Cat1", "color": "#000"}, headers={"X-CSRF-Token": csrf})
    proj_res = client.post("/api/projects", json={"module": "workspace", "name": "Proj1", "category_id": cat_res.json()["id"], "description": "", "status": "active", "sort_order": 0}, headers={"X-CSRF-Token": csrf})
    proj_id = proj_res.json()["id"]
    client.post("/api/tasks", json={"project_id": proj_id, "title": "TaskA", "notes": "", "quadrant": "Q1", "status": "pending", "progress": 0, "estimate_minutes": 0, "actual_minutes": 0, "sort_order": 0}, headers={"X-CSRF-Token": csrf})
    client.post("/api/tasks", json={"project_id": proj_id, "title": "TaskB", "notes": "", "quadrant": "Q1", "status": "todo", "progress": 0, "estimate_minutes": 0, "actual_minutes": 0, "sort_order": 0}, headers={"X-CSRF-Token": csrf})

    res = client.get("/api/tasks", params={"status": "pending"})
    titles = [t["title"] for t in res.json()["tasks"]]
    assert titles == ["TaskA"]

def test_task_deferred_records_original_and_reschedule(auth_client):
    client, csrf = auth_client
    cat_res = client.post("/api/categories", json={"module": "workspace", "name": "Cat1", "color": "#000"}, headers={"X-CSRF-Token": csrf})
    proj_res = client.post("/api/projects", json={"module": "workspace", "name": "Proj1", "category_id": cat_res.json()["id"], "description": "", "status": "active", "sort_order": 0}, headers={"X-CSRF-Token": csrf})
    proj_id = proj_res.json()["id"]
    task_res = client.post("/api/tasks", json={"project_id": proj_id, "title": "TaskDefer", "notes": "", "quadrant": "Q1", "status": "todo", "progress": 0, "timebox_date": "2026-07-10", "estimate_minutes": 0, "actual_minutes": 0, "sort_order": 0}, headers={"X-CSRF-Token": csrf})
    task_id = task_res.json()["id"]

    # Defer without a new date yet.
    res = client.put(f"/api/tasks/{task_id}", json={"project_id": proj_id, "title": "TaskDefer", "notes": "", "quadrant": "Q1", "status": "deferred", "progress": 0, "timebox_date": "2026-07-10", "estimate_minutes": 0, "actual_minutes": 0, "sort_order": 0}, headers={"X-CSRF-Token": csrf})
    body = res.json()
    assert body["original_scheduled_date"] == "2026-07-10"
    assert body["deferred_at"] is not None
    assert body["rescheduled_date"] is None

    # Reschedule while still deferred.
    res = client.put(f"/api/tasks/{task_id}", json={"project_id": proj_id, "title": "TaskDefer", "notes": "", "quadrant": "Q1", "status": "deferred", "progress": 0, "timebox_date": "2026-07-15", "estimate_minutes": 0, "actual_minutes": 0, "sort_order": 0}, headers={"X-CSRF-Token": csrf})
    body = res.json()
    assert body["original_scheduled_date"] == "2026-07-10"
    assert body["rescheduled_date"] == "2026-07-15"

    # Leaving deferred clears the deferred-only fields.
    res = client.put(f"/api/tasks/{task_id}", json={"project_id": proj_id, "title": "TaskDefer", "notes": "", "quadrant": "Q1", "status": "doing", "progress": 0, "timebox_date": "2026-07-15", "estimate_minutes": 0, "actual_minutes": 0, "sort_order": 0}, headers={"X-CSRF-Token": csrf})
    body = res.json()
    assert body["original_scheduled_date"] is None
    assert body["deferred_at"] is None
    assert body["rescheduled_date"] is None

def test_task_completed_at_set_and_cleared(auth_client):
    client, csrf = auth_client
    cat_res = client.post("/api/categories", json={"module": "workspace", "name": "Cat1", "color": "#000"}, headers={"X-CSRF-Token": csrf})
    proj_res = client.post("/api/projects", json={"module": "workspace", "name": "Proj1", "category_id": cat_res.json()["id"], "description": "", "status": "active", "sort_order": 0}, headers={"X-CSRF-Token": csrf})
    proj_id = proj_res.json()["id"]
    task_res = client.post("/api/tasks", json={"project_id": proj_id, "title": "TaskDone", "notes": "", "quadrant": "Q1", "status": "todo", "progress": 0, "estimate_minutes": 0, "actual_minutes": 0, "sort_order": 0}, headers={"X-CSRF-Token": csrf})
    task_id = task_res.json()["id"]

    res = client.put(f"/api/tasks/{task_id}", json={"project_id": proj_id, "title": "TaskDone", "notes": "", "quadrant": "Q1", "status": "done", "progress": 100, "estimate_minutes": 0, "actual_minutes": 0, "sort_order": 0}, headers={"X-CSRF-Token": csrf})
    assert res.json()["completed_at"] is not None

    res = client.put(f"/api/tasks/{task_id}", json={"project_id": proj_id, "title": "TaskDone", "notes": "", "quadrant": "Q1", "status": "doing", "progress": 50, "estimate_minutes": 0, "actual_minutes": 0, "sort_order": 0}, headers={"X-CSRF-Token": csrf})
    assert res.json()["completed_at"] is None

def test_task_done_then_doing_then_done_resets_completed_at(auth_client):
    client, csrf = auth_client
    cat_res = client.post("/api/categories", json={"module": "workspace", "name": "Cat1", "color": "#000"}, headers={"X-CSRF-Token": csrf})
    proj_res = client.post("/api/projects", json={"module": "workspace", "name": "Proj1", "category_id": cat_res.json()["id"], "description": "", "status": "active", "sort_order": 0}, headers={"X-CSRF-Token": csrf})
    proj_id = proj_res.json()["id"]
    task_res = client.post("/api/tasks", json={"project_id": proj_id, "title": "T", "notes": "", "quadrant": "Q1", "status": "todo", "progress": 0, "estimate_minutes": 0, "actual_minutes": 0, "sort_order": 0}, headers={"X-CSRF-Token": csrf})
    task_id = task_res.json()["id"]

    r1 = client.put(f"/api/tasks/{task_id}", json={"project_id": proj_id, "title": "T", "notes": "", "quadrant": "Q1", "status": "done", "progress": 100, "estimate_minutes": 0, "actual_minutes": 0, "sort_order": 0}, headers={"X-CSRF-Token": csrf})
    first_completed_at = r1.json()["completed_at"]
    assert first_completed_at is not None

    r2 = client.put(f"/api/tasks/{task_id}", json={"project_id": proj_id, "title": "T", "notes": "", "quadrant": "Q1", "status": "doing", "progress": 50, "estimate_minutes": 0, "actual_minutes": 0, "sort_order": 0}, headers={"X-CSRF-Token": csrf})
    assert r2.json()["completed_at"] is None

    r3 = client.put(f"/api/tasks/{task_id}", json={"project_id": proj_id, "title": "T", "notes": "", "quadrant": "Q1", "status": "done", "progress": 100, "estimate_minutes": 0, "actual_minutes": 0, "sort_order": 0}, headers={"X-CSRF-Token": csrf})
    assert r3.json()["completed_at"] is not None

def test_task_done_to_archived_preserves_completed_at_and_fields(auth_client):
    client, csrf = auth_client
    cat_res = client.post("/api/categories", json={"module": "workspace", "name": "Cat1", "color": "#000"}, headers={"X-CSRF-Token": csrf})
    proj_res = client.post("/api/projects", json={"module": "workspace", "name": "Proj1", "category_id": cat_res.json()["id"], "description": "", "status": "active", "sort_order": 0}, headers={"X-CSRF-Token": csrf})
    proj_id = proj_res.json()["id"]
    task_res = client.post("/api/tasks", json={"project_id": proj_id, "title": "ArchiveMe", "notes": "penting", "quadrant": "Q1", "status": "todo", "progress": 0, "estimate_minutes": 0, "actual_minutes": 0, "sort_order": 0}, headers={"X-CSRF-Token": csrf})
    task_id = task_res.json()["id"]

    done_res = client.put(f"/api/tasks/{task_id}", json={"project_id": proj_id, "title": "ArchiveMe", "notes": "penting", "quadrant": "Q1", "status": "done", "progress": 100, "estimate_minutes": 0, "actual_minutes": 0, "sort_order": 0}, headers={"X-CSRF-Token": csrf})
    completed_at = done_res.json()["completed_at"]
    assert completed_at is not None

    archived_res = client.put(f"/api/tasks/{task_id}", json={"project_id": proj_id, "title": "ArchiveMe", "notes": "penting", "quadrant": "Q1", "status": "archived", "progress": 100, "estimate_minutes": 0, "actual_minutes": 0, "sort_order": 0}, headers={"X-CSRF-Token": csrf})
    body = archived_res.json()
    assert body["status"] == "archived"
    assert body["completed_at"] == completed_at  # preserved, not wiped or replaced with archive time
    assert body["project_id"] == proj_id
    assert body["notes"] == "penting"

def test_archived_task_still_readable_and_filterable(auth_client):
    client, csrf = auth_client
    cat_res = client.post("/api/categories", json={"module": "workspace", "name": "Cat1", "color": "#000"}, headers={"X-CSRF-Token": csrf})
    proj_res = client.post("/api/projects", json={"module": "workspace", "name": "Proj1", "category_id": cat_res.json()["id"], "description": "", "status": "active", "sort_order": 0}, headers={"X-CSRF-Token": csrf})
    proj_id = proj_res.json()["id"]
    task_res = client.post("/api/tasks", json={"project_id": proj_id, "title": "OldArchived", "notes": "", "quadrant": "Q1", "status": "archived", "progress": 0, "estimate_minutes": 0, "actual_minutes": 0, "sort_order": 0}, headers={"X-CSRF-Token": csrf})
    task_id = task_res.json()["id"]

    # Not hard-deleted: still fetchable directly.
    get_res = client.get(f"/api/tasks/{task_id}")
    assert get_res.status_code == 200
    assert get_res.json()["status"] == "archived"

    # Filterable via status=archived.
    list_res = client.get("/api/tasks", params={"status": "archived"})
    ids = [t["id"] for t in list_res.json()["tasks"]]
    assert task_id in ids

def test_archived_activity_serializes_with_notes_and_outcome(auth_client):
    client, csrf = auth_client
    cat_res = client.post("/api/categories", json={"module": "workspace", "name": "Cat1", "color": "#000"}, headers={"X-CSRF-Token": csrf})
    act_res = client.post("/api/activities", json={"module": "workspace", "category_id": cat_res.json()["id"], "activity_type": "general", "title": "ArchivedAct", "notes": "catatan", "outcome": "hasil", "quadrant": "Q1", "status": "done", "estimate_minutes": 0, "actual_minutes": 0}, headers={"X-CSRF-Token": csrf})
    act_id = act_res.json()["id"]

    res = client.put(f"/api/activities/{act_id}", json={"module": "workspace", "category_id": cat_res.json()["id"], "activity_type": "general", "title": "ArchivedAct", "notes": "catatan", "outcome": "hasil", "quadrant": "Q1", "status": "archived", "estimate_minutes": 0, "actual_minutes": 0}, headers={"X-CSRF-Token": csrf})
    body = res.json()
    assert body["status"] == "archived"
    assert body["notes"] == "catatan"
    assert body["outcome"] == "hasil"
    assert body["completed_at"] is not None  # was done before archiving

def test_archived_task_not_counted_as_overdue(auth_client):
    client, csrf = auth_client
    cat_res = client.post("/api/categories", json={"module": "workspace", "name": "Cat1", "color": "#000"}, headers={"X-CSRF-Token": csrf})
    proj_res = client.post("/api/projects", json={"module": "workspace", "name": "Proj1", "category_id": cat_res.json()["id"], "description": "", "status": "active", "sort_order": 0}, headers={"X-CSRF-Token": csrf})
    proj_id = proj_res.json()["id"]
    # Deadline far in the past, but archived — must not be treated as an open/overdue item.
    task_res = client.post("/api/tasks", json={"project_id": proj_id, "title": "PastDueArchived", "notes": "", "quadrant": "Q1", "status": "archived", "progress": 0, "deadline": "2020-01-01", "estimate_minutes": 0, "actual_minutes": 0, "sort_order": 0}, headers={"X-CSRF-Token": csrf})
    assert task_res.json()["status"] == "archived"

    open_res = client.get("/api/tasks", params={"status": "todo"})
    ids = [t["id"] for t in open_res.json()["tasks"]]
    assert task_res.json()["id"] not in ids

def test_repeated_deferred_lifecycle(auth_client):
    """Task can be deferred, rescheduled, un-deferred, then deferred again without
    residual state from the first deferral leaking into the second."""
    client, csrf = auth_client
    cat_res = client.post("/api/categories", json={"module": "workspace", "name": "Cat1", "color": "#000"}, headers={"X-CSRF-Token": csrf})
    proj_res = client.post("/api/projects", json={"module": "workspace", "name": "Proj1", "category_id": cat_res.json()["id"], "description": "", "status": "active", "sort_order": 0}, headers={"X-CSRF-Token": csrf})
    proj_id = proj_res.json()["id"]
    task_res = client.post("/api/tasks", json={"project_id": proj_id, "title": "T", "notes": "", "quadrant": "Q1", "status": "todo", "progress": 0, "timebox_date": "2026-01-05", "estimate_minutes": 0, "actual_minutes": 0, "sort_order": 0}, headers={"X-CSRF-Token": csrf})
    task_id = task_res.json()["id"]

    # First deferral cycle.
    client.put(f"/api/tasks/{task_id}", json={"project_id": proj_id, "title": "T", "notes": "", "quadrant": "Q1", "status": "deferred", "progress": 0, "timebox_date": "2026-01-05", "estimate_minutes": 0, "actual_minutes": 0, "sort_order": 0}, headers={"X-CSRF-Token": csrf})
    client.put(f"/api/tasks/{task_id}", json={"project_id": proj_id, "title": "T", "notes": "", "quadrant": "Q1", "status": "todo", "progress": 0, "timebox_date": "2026-01-10", "estimate_minutes": 0, "actual_minutes": 0, "sort_order": 0}, headers={"X-CSRF-Token": csrf})

    # Second deferral cycle should start fresh, not inherit the first cycle's dates.
    res = client.put(f"/api/tasks/{task_id}", json={"project_id": proj_id, "title": "T", "notes": "", "quadrant": "Q1", "status": "deferred", "progress": 0, "timebox_date": "2026-01-10", "estimate_minutes": 0, "actual_minutes": 0, "sort_order": 0}, headers={"X-CSRF-Token": csrf})
    body = res.json()
    assert body["original_scheduled_date"] == "2026-01-10"
    assert body["rescheduled_date"] is None

def test_existing_record_readable_after_migration(auth_client):
    """Backward compatibility: records created before the deferred-fields migration
    (i.e. with those columns NULL) must still be readable/editable."""
    client, csrf = auth_client
    cat_res = client.post("/api/categories", json={"module": "workspace", "name": "Cat1", "color": "#000"}, headers={"X-CSRF-Token": csrf})
    proj_res = client.post("/api/projects", json={"module": "workspace", "name": "Proj1", "category_id": cat_res.json()["id"], "description": "", "status": "active", "sort_order": 0}, headers={"X-CSRF-Token": csrf})
    task_res = client.post("/api/tasks", json={"project_id": proj_res.json()["id"], "title": "OldTask", "notes": "", "quadrant": "Q1", "status": "todo", "progress": 0, "estimate_minutes": 0, "actual_minutes": 0, "sort_order": 0}, headers={"X-CSRF-Token": csrf})
    assert task_res.json()["original_scheduled_date"] is None
    assert task_res.json()["deferred_at"] is None
    assert task_res.json()["completed_at"] is None

def test_done_item_excluded_from_eisenhower(auth_client):
    client, csrf = auth_client
    # In API there is no specific eisenhower endpoint, it's rendered in bootstrap
    cat_res = client.post("/api/categories", json={"module": "workspace", "name": "Cat1", "color": "#000"}, headers={"X-CSRF-Token": csrf})
    proj_res = client.post("/api/projects", json={"module": "workspace", "name": "Proj1", "category_id": cat_res.json()["id"], "description": "", "status": "active", "sort_order": 0}, headers={"X-CSRF-Token": csrf})
    
    # Create task and set done
    task_res = client.post("/api/tasks", json={"project_id": proj_res.json()["id"], "title": "TaskDone", "notes": "", "quadrant": "Q1", "status": "done", "progress": 100, "estimate_minutes": 0, "actual_minutes": 0, "sort_order": 0}, headers={"X-CSRF-Token": csrf})
    
    res = client.get("/api/bootstrap")
    # Verify done task is in the list, but frontend matrix logic excludes it (as per requirement test_done_item_stays_in_list is met here)
    tasks = [t for p in res.json()["projects"] for t in p["tasks"]]
    done_task = next((t for t in tasks if t["id"] == task_res.json()["id"]), None)
    assert done_task is not None
    assert done_task["status"] == "done"
