"""Tests for M10 Search — /api/search endpoint."""
import datetime
import pytest
from app.models import Activity, Category, Note, Project, Routine, Task


# ---------------------------------------------------------------------------
# Auth guard
# ---------------------------------------------------------------------------

def test_search_requires_auth(client):
    res = client.get("/api/search?q=test")
    assert res.status_code == 401


# ---------------------------------------------------------------------------
# Empty / short query
# ---------------------------------------------------------------------------

def test_search_empty_query_returns_empty(auth_client):
    client, _ = auth_client
    res = client.get("/api/search?q=")
    assert res.status_code == 200
    data = res.json()
    assert data["total"] == 0
    assert data["results"] == []


def test_search_single_char_returns_empty(auth_client):
    client, _ = auth_client
    res = client.get("/api/search?q=a")
    assert res.status_code == 200
    assert res.json()["total"] == 0


def test_search_no_query_param_returns_empty(auth_client):
    client, _ = auth_client
    res = client.get("/api/search")
    assert res.status_code == 200
    assert res.json()["total"] == 0


# ---------------------------------------------------------------------------
# Project search
# ---------------------------------------------------------------------------

def test_search_finds_project(auth_client, db_session):
    client, _ = auth_client
    cat = Category(module="workspace", name="Cat", color="#000")
    db_session.add(cat)
    db_session.flush()
    proj = Project(module="workspace", category_id=cat.id, name="Alpha Project", status="active")
    db_session.add(proj)
    db_session.commit()

    res = client.get("/api/search?q=alpha")
    assert res.status_code == 200
    data = res.json()
    assert data["total"] >= 1
    types = [r["entity_type"] for r in data["results"]]
    assert "project" in types
    titles = [r["title"] for r in data["results"] if r["entity_type"] == "project"]
    assert "Alpha Project" in titles


def test_search_excludes_archived_project(auth_client, db_session):
    client, _ = auth_client
    cat = Category(module="workspace", name="Cat2", color="#000")
    db_session.add(cat)
    db_session.flush()
    proj = Project(module="workspace", category_id=cat.id, name="Archived Proj", status="archived")
    db_session.add(proj)
    db_session.commit()

    res = client.get("/api/search?q=archived proj")
    assert res.status_code == 200
    titles = [r["title"] for r in res.json()["results"] if r["entity_type"] == "project"]
    assert "Archived Proj" not in titles


# ---------------------------------------------------------------------------
# Task search
# ---------------------------------------------------------------------------

def test_search_finds_task(auth_client, db_session):
    client, _ = auth_client
    cat = Category(module="workspace", name="CatT", color="#000")
    db_session.add(cat)
    db_session.flush()
    proj = Project(module="workspace", category_id=cat.id, name="Container Project", status="active")
    db_session.add(proj)
    db_session.flush()
    task = Task(project_id=proj.id, title="Beta Task Review", status="todo", quadrant="Q2", progress=0)
    db_session.add(task)
    db_session.commit()

    res = client.get("/api/search?q=beta task")
    data = res.json()
    assert data["total"] >= 1
    task_results = [r for r in data["results"] if r["entity_type"] == "task"]
    assert any(r["title"] == "Beta Task Review" for r in task_results)
    assert task_results[0]["project_id"] == proj.id


# ---------------------------------------------------------------------------
# Activity search
# ---------------------------------------------------------------------------

def test_search_finds_activity(auth_client, db_session):
    client, _ = auth_client
    cat = Category(module="workspace", name="CatA", color="#000")
    db_session.add(cat)
    db_session.flush()
    act = Activity(module="workspace", category_id=cat.id, title="Gamma Meeting", status="todo", quadrant="Q2")
    db_session.add(act)
    db_session.commit()

    res = client.get("/api/search?q=gamma")
    data = res.json()
    act_results = [r for r in data["results"] if r["entity_type"] == "activity"]
    assert any(r["title"] == "Gamma Meeting" for r in act_results)


# ---------------------------------------------------------------------------
# Routine search
# ---------------------------------------------------------------------------

def test_search_finds_routine(auth_client, db_session):
    client, _ = auth_client
    routine = Routine(module="ardspace", title="Delta Morning Run", cadence="daily", status="active")
    db_session.add(routine)
    db_session.commit()

    res = client.get("/api/search?q=delta")
    data = res.json()
    routine_results = [r for r in data["results"] if r["entity_type"] == "routine"]
    assert any(r["title"] == "Delta Morning Run" for r in routine_results)


# ---------------------------------------------------------------------------
# Note search (title and content)
# ---------------------------------------------------------------------------

def test_search_finds_note_by_title(auth_client, db_session):
    client, _ = auth_client
    note = Note(
        title="Epsilon Reflection",
        slug="epsilon-reflection",
        content="Some content here",
        entry_type="journal",
        status="draft",
        visibility="internal",
        note_date=datetime.date.today(),
    )
    db_session.add(note)
    db_session.commit()

    res = client.get("/api/search?q=epsilon")
    data = res.json()
    note_results = [r for r in data["results"] if r["entity_type"] == "note"]
    assert any(r["title"] == "Epsilon Reflection" for r in note_results)


def test_search_finds_note_by_content(auth_client, db_session):
    client, _ = auth_client
    note = Note(
        title="Random Title",
        slug="random-title-zeta",
        content="Zeta keyword buried in content",
        entry_type="journal",
        status="draft",
        visibility="internal",
        note_date=datetime.date.today(),
    )
    db_session.add(note)
    db_session.commit()

    res = client.get("/api/search?q=zeta keyword")
    data = res.json()
    note_results = [r for r in data["results"] if r["entity_type"] == "note"]
    assert any(r["title"] == "Random Title" for r in note_results)


def test_search_note_content_truncated_to_200(auth_client, db_session):
    client, _ = auth_client
    long_content = "theta " * 100
    note = Note(
        title="Theta Note",
        slug="theta-note",
        content=long_content,
        entry_type="journal",
        status="draft",
        visibility="internal",
        note_date=datetime.date.today(),
    )
    db_session.add(note)
    db_session.commit()

    res = client.get("/api/search?q=theta")
    note_results = [r for r in res.json()["results"] if r["entity_type"] == "note"]
    assert note_results
    assert len(note_results[0]["content"]) <= 200


# ---------------------------------------------------------------------------
# Grouping and limit
# ---------------------------------------------------------------------------

def test_search_result_has_required_fields(auth_client, db_session):
    client, _ = auth_client
    cat = Category(module="workspace", name="CatF", color="#000")
    db_session.add(cat)
    db_session.flush()
    proj = Project(module="workspace", category_id=cat.id, name="Iota Project Check", status="active")
    db_session.add(proj)
    db_session.commit()

    res = client.get("/api/search?q=iota")
    data = res.json()
    assert "query" in data
    assert "total" in data
    assert "results" in data
    for r in data["results"]:
        assert "entity_type" in r
        assert "id" in r
        assert "title" in r
        assert "subtitle" in r
        assert "status" in r


def test_search_respects_limit(auth_client, db_session):
    client, _ = auth_client
    cat = Category(module="workspace", name="CatL", color="#000")
    db_session.add(cat)
    db_session.flush()
    for i in range(10):
        db_session.add(Project(module="workspace", category_id=cat.id, name=f"Kappa Project {i}", status="active"))
    db_session.commit()

    res = client.get("/api/search?q=kappa&limit=5")
    data = res.json()
    assert data["total"] <= 5


def test_search_bootstrap_unaffected(auth_client):
    client, _ = auth_client
    res = client.get("/api/bootstrap")
    assert res.status_code == 200
    assert "csrf_token" in res.json()
