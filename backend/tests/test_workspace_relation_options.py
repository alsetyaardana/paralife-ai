def _make_projects(client, csrf, names, module="workspace", statuses=None):
    category_id = None
    if module == "workspace":
        category_id = client.post("/api/categories", json={"module": module, "name": "Cat", "color": "#000"}, headers={"X-CSRF-Token": csrf}).json()["id"]
    created = []
    for i, name in enumerate(names):
        status = (statuses or {}).get(name, "active")
        res = client.post(
            "/api/projects",
            json={"module": module, "name": name, "category_id": category_id, "description": "", "status": status, "sort_order": 0},
            headers={"X-CSRF-Token": csrf},
        )
        created.append(res.json())
    return created


def test_project_options_pagination(auth_client):
    client, csrf = auth_client
    _make_projects(client, csrf, [f"Proj {i:02d}" for i in range(25)])

    page1 = client.get("/api/projects/options", params={"module": "workspace", "page_size": 10}).json()
    assert page1["page"] == 1
    assert page1["page_size"] == 10
    assert len(page1["items"]) == 10
    assert page1["total"] == 25
    assert page1["has_more"] is True

    page3 = client.get("/api/projects/options", params={"module": "workspace", "page": 3, "page_size": 10}).json()
    assert len(page3["items"]) == 5
    assert page3["has_more"] is False

    ids_seen = {p["id"] for p in page1["items"]} | {p["id"] for p in page3["items"]}
    assert len(ids_seen) == 15


def test_project_options_search(auth_client):
    client, csrf = auth_client
    _make_projects(client, csrf, ["Laut Jaya", "Paralife", "Alink Tech"])

    res = client.get("/api/projects/options", params={"module": "workspace", "search": "para"}).json()
    names = [p["name"] for p in res["items"]]
    assert names == ["Paralife"]


def test_project_options_deterministic_ordering(auth_client):
    client, csrf = auth_client
    _make_projects(client, csrf, ["Zebra", "Alpha", "Mango"])

    res = client.get("/api/projects/options", params={"module": "workspace"}).json()
    names = [p["name"] for p in res["items"]]
    assert names == sorted(names, key=str.lower)


def test_project_options_max_page_size(auth_client):
    client, csrf = auth_client
    res = client.get("/api/projects/options", params={"module": "workspace", "page_size": 500})
    assert res.status_code == 422


def test_project_options_invalid_page(auth_client):
    client, csrf = auth_client
    res = client.get("/api/projects/options", params={"module": "workspace", "page": 0})
    assert res.status_code == 422


def test_project_options_excludes_archived_by_default(auth_client):
    client, csrf = auth_client
    _make_projects(client, csrf, ["Active One", "Archived One"], statuses={"Archived One": "archived"})

    res = client.get("/api/projects/options", params={"module": "workspace"}).json()
    names = {p["name"] for p in res["items"]}
    assert names == {"Active One"}

    res_all = client.get("/api/projects/options", params={"module": "workspace", "include_archived": True}).json()
    names_all = {p["name"] for p in res_all["items"]}
    assert names_all == {"Active One", "Archived One"}


def test_project_options_workspace_ardspace_isolation(auth_client):
    client, csrf = auth_client
    _make_projects(client, csrf, ["Work Proj"], module="workspace")
    _make_projects(client, csrf, ["Personal Proj"], module="ardspace")

    ws = client.get("/api/projects/options", params={"module": "workspace"}).json()
    ard = client.get("/api/projects/options", params={"module": "ardspace"}).json()
    assert [p["name"] for p in ws["items"]] == ["Work Proj"]
    assert [p["name"] for p in ard["items"]] == ["Personal Proj"]


def test_project_options_requires_auth(client):
    res = client.get("/api/projects/options", params={"module": "workspace"})
    assert res.status_code == 401


def test_project_options_requires_valid_module(auth_client):
    client, csrf = auth_client
    res = client.get("/api/projects/options", params={"module": "bogus"})
    assert res.status_code == 400


def test_category_options_pagination(auth_client):
    client, csrf = auth_client
    for i in range(25):
        client.post("/api/categories", json={"module": "workspace", "name": f"Cat {i:02d}", "color": "#000"}, headers={"X-CSRF-Token": csrf})

    page1 = client.get("/api/categories/options", params={"module": "workspace", "page_size": 10}).json()
    assert len(page1["items"]) == 10
    assert page1["total"] == 25
    assert page1["has_more"] is True


def test_category_options_search(auth_client):
    client, csrf = auth_client
    for name in ["Laut Jaya", "Paralife", "Alink Tech"]:
        client.post("/api/categories", json={"module": "workspace", "name": name, "color": "#000"}, headers={"X-CSRF-Token": csrf})

    res = client.get("/api/categories/options", params={"module": "workspace", "search": "alink"}).json()
    assert [c["name"] for c in res["items"]] == ["Alink Tech"]


def test_category_options_are_workspace_only(auth_client):
    # Categories are a Workspace-only concept (Ardspace activities do not use
    # them) — Ardspace module options should simply come back empty, not error.
    client, csrf = auth_client
    client.post("/api/categories", json={"module": "workspace", "name": "Work Cat", "color": "#000"}, headers={"X-CSRF-Token": csrf})

    ws = client.get("/api/categories/options", params={"module": "workspace"}).json()
    ard = client.get("/api/categories/options", params={"module": "ardspace"}).json()
    assert [c["name"] for c in ws["items"]] == ["Work Cat"]
    assert ard["items"] == []


def test_category_options_requires_auth(client):
    res = client.get("/api/categories/options", params={"module": "workspace"})
    assert res.status_code == 401


def test_existing_projects_endpoint_unchanged(auth_client):
    client, csrf = auth_client
    _make_projects(client, csrf, ["Proj A"])
    res = client.get("/api/projects", params={"module": "workspace"}).json()
    assert "projects" in res
    assert res["projects"][0]["name"] == "Proj A"


def test_existing_categories_endpoint_unchanged(auth_client):
    client, csrf = auth_client
    client.post("/api/categories", json={"module": "workspace", "name": "Cat A", "color": "#000"}, headers={"X-CSRF-Token": csrf})
    res = client.get("/api/categories", params={"module": "workspace"}).json()
    assert "categories" in res
    assert res["categories"][0]["name"] == "Cat A"


def test_activity_response_includes_category_name(auth_client):
    client, csrf = auth_client
    cat = client.post("/api/categories", json={"module": "workspace", "name": "Work Cat", "color": "#000"}, headers={"X-CSRF-Token": csrf}).json()
    created = client.post(
        "/api/activities",
        json={
            "module": "workspace", "category_id": cat["id"], "activity_type": "general", "title": "Act1",
            "notes": "", "outcome": "", "quadrant": "Q1", "status": "todo", "estimate_minutes": 0, "actual_minutes": 0,
        },
        headers={"X-CSRF-Token": csrf},
    ).json()

    detail = client.get(f"/api/activities/{created['id']}").json()
    assert detail["category_name"] == "Work Cat"

    listed = client.get("/api/activities", params={"module": "workspace"}).json()["activities"]
    match = next(a for a in listed if a["id"] == created["id"])
    assert match["category_name"] == "Work Cat"
