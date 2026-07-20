"""Task.outcome — optional nullable field mirroring Activity.outcome semantics
(final result/deliverable), wired through create/update, lifecycle transitions,
the Workspace Report projection, and Global Search.
"""


def _setup_project(client, csrf):
    cat = client.post(
        "/api/categories",
        json={"module": "workspace", "name": "OutcomeCat", "color": "#000"},
        headers={"X-CSRF-Token": csrf},
    ).json()
    return client.post(
        "/api/projects",
        json={"module": "workspace", "name": "OutcomeProj", "category_id": cat["id"], "description": "", "status": "active", "sort_order": 0},
        headers={"X-CSRF-Token": csrf},
    ).json()


def _make_task(client, csrf, project_id, **overrides):
    payload = {
        "project_id": project_id, "title": "Task", "notes": "", "quadrant": "Q1",
        "status": "todo", "progress": 0, "estimate_minutes": 0, "actual_minutes": 0,
    }
    payload.update(overrides)
    return client.post("/api/tasks", json=payload, headers={"X-CSRF-Token": csrf}).json()


def test_create_task_without_outcome_defaults_to_null(auth_client):
    client, csrf = auth_client
    project = _setup_project(client, csrf)
    task = _make_task(client, csrf, project["id"])
    assert task["outcome"] is None


def test_create_task_with_outcome_persists_it(auth_client):
    client, csrf = auth_client
    project = _setup_project(client, csrf)
    task = _make_task(client, csrf, project["id"], outcome="Shipped v1")
    assert task["outcome"] == "Shipped v1"

    fetched = client.get(f"/api/tasks/{task['id']}").json()
    assert fetched["outcome"] == "Shipped v1"


def test_update_task_can_set_and_clear_outcome(auth_client):
    client, csrf = auth_client
    project = _setup_project(client, csrf)
    task = _make_task(client, csrf, project["id"])

    def _update(**overrides):
        payload = {
            "project_id": task["project_id"], "title": task["title"], "notes": task["notes"],
            "quadrant": task["quadrant"], "status": task["status"], "progress": task["progress"],
            "estimate_minutes": task["estimate_minutes"], "actual_minutes": task["actual_minutes"],
            "outcome": task["outcome"],
        }
        payload.update(overrides)
        return client.put(f"/api/tasks/{task['id']}", json=payload, headers={"X-CSRF-Token": csrf}).json()

    updated = _update(outcome="Deliverable attached")
    assert updated["outcome"] == "Deliverable attached"

    cleared = _update(outcome=None)
    assert cleared["outcome"] is None


def test_outcome_survives_done_and_archived_transitions(auth_client):
    client, csrf = auth_client
    project = _setup_project(client, csrf)
    task = _make_task(client, csrf, project["id"], outcome="Final result")

    def _transition(status):
        current = client.get(f"/api/tasks/{task['id']}").json()
        payload = {
            "project_id": current["project_id"], "title": current["title"], "notes": current["notes"],
            "quadrant": current["quadrant"], "status": status,
            "progress": 100 if status == "done" else current["progress"],
            "estimate_minutes": current["estimate_minutes"], "actual_minutes": current["actual_minutes"],
            "outcome": current["outcome"],
        }
        return client.put(f"/api/tasks/{task['id']}", json=payload, headers={"X-CSRF-Token": csrf}).json()

    done = _transition("done")
    assert done["outcome"] == "Final result"

    archived = _transition("archived")
    assert archived["outcome"] == "Final result"


def test_task_outcome_appears_in_workspace_report(auth_client):
    client, csrf = auth_client
    project = _setup_project(client, csrf)
    task = _make_task(client, csrf, project["id"], outcome="Report-visible outcome")
    client.put(
        f"/api/tasks/{task['id']}",
        json={
            "project_id": task["project_id"], "title": task["title"], "notes": task["notes"],
            "quadrant": task["quadrant"], "status": "done", "progress": 100,
            "estimate_minutes": task["estimate_minutes"], "actual_minutes": task["actual_minutes"],
            "outcome": task["outcome"],
        },
        headers={"X-CSRF-Token": csrf},
    )
    res = client.get("/api/workspace/report", params={"page_size": 100})
    matches = [i for i in res.json()["items"] if i["item_type"] == "task" and i["id"] == task["id"]]
    assert len(matches) == 1
    assert matches[0]["outcome_preview"] == "Report-visible outcome"


def test_task_outcome_is_searchable(auth_client):
    client, csrf = auth_client
    project = _setup_project(client, csrf)
    task = _make_task(client, csrf, project["id"], title="Unrelated title", outcome="UniqueOutcomeKeyword result")

    res = client.get("/api/search", params={"q": "UniqueOutcomeKeyword"})
    data = res.json()
    task_results = [r for r in data["results"] if r["entity_type"] == "task" and r["id"] == task["id"]]
    assert len(task_results) == 1
    assert "UniqueOutcomeKeyword" in task_results[0]["content"]


def test_task_workspace_items_projection_includes_outcome(auth_client):
    client, csrf = auth_client
    project = _setup_project(client, csrf)
    task = _make_task(client, csrf, project["id"], outcome="Unified projection outcome")
    res = client.get("/api/workspace/items", params={"page_size": 100})
    matches = [i for i in res.json()["items"] if i["item_type"] == "task" and i["id"] == task["id"]]
    assert len(matches) == 1
    assert matches[0]["outcome_preview"] == "Unified projection outcome"
