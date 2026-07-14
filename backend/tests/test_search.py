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


def test_search_includes_archived_project_by_default(auth_client, db_session):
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
    assert "Archived Proj" in titles


def test_search_excludes_archived_project_when_flag_off(auth_client, db_session):
    client, _ = auth_client
    cat = Category(module="workspace", name="Cat2b", color="#000")
    db_session.add(cat)
    db_session.flush()
    proj = Project(module="workspace", category_id=cat.id, name="Archived Proj Off", status="archived")
    db_session.add(proj)
    db_session.commit()

    res = client.get("/api/search?q=archived proj off&include_archived=false")
    assert res.status_code == 200
    titles = [r["title"] for r in res.json()["results"] if r["entity_type"] == "project"]
    assert "Archived Proj Off" not in titles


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


def test_search_respects_page_size(auth_client, db_session):
    client, _ = auth_client
    cat = Category(module="workspace", name="CatL", color="#000")
    db_session.add(cat)
    db_session.flush()
    for i in range(10):
        db_session.add(Project(module="workspace", category_id=cat.id, name=f"Kappa Project {i}", status="active"))
    db_session.commit()

    res = client.get("/api/search?q=kappa&page_size=5")
    data = res.json()
    assert data["total"] == 10
    assert len(data["results"]) <= 5
    assert data["page_size"] == 5


def test_search_bootstrap_unaffected(auth_client):
    client, _ = auth_client
    res = client.get("/api/bootstrap")
    assert res.status_code == 200
    assert "csrf_token" in res.json()


# ---------------------------------------------------------------------------
# Historical scope — default include_completed / include_archived (Final Polish)
# ---------------------------------------------------------------------------

def _make_project(db_session, cat, name):
    proj = Project(module="workspace", category_id=cat.id, name=name, status="active")
    db_session.add(proj)
    db_session.flush()
    return proj


def _make_task(db_session, proj, title, status, **kwargs):
    task = Task(project_id=proj.id, title=title, status=status, quadrant="Q2", progress=0, notes=kwargs.get("notes", ""))
    db_session.add(task)
    return task


@pytest.fixture
def scope_cat(db_session):
    cat = Category(module="workspace", name="ScopeCat", color="#000")
    db_session.add(cat)
    db_session.flush()
    return cat


@pytest.fixture
def scope_project(db_session, scope_cat):
    return _make_project(db_session, scope_cat, "Scope Project")


def _make_tasks_all_statuses(db_session, proj, prefix):
    statuses = ["todo", "pending", "doing", "deferred", "done", "archived"]
    for status in statuses:
        _make_task(db_session, proj, f"{prefix} {status.title()} Task", status)
    db_session.commit()
    return statuses


def test_default_search_includes_todo(auth_client, db_session, scope_project):
    client, _ = auth_client
    _make_tasks_all_statuses(db_session, scope_project, "ScopeQ1")
    res = client.get("/api/search?q=ScopeQ1")
    titles = [r["title"] for r in res.json()["results"]]
    assert "ScopeQ1 Todo Task" in titles


def test_default_search_includes_pending(auth_client, db_session, scope_project):
    client, _ = auth_client
    _make_tasks_all_statuses(db_session, scope_project, "ScopeQ2")
    res = client.get("/api/search?q=ScopeQ2")
    titles = [r["title"] for r in res.json()["results"]]
    assert "ScopeQ2 Pending Task" in titles


def test_default_search_includes_doing(auth_client, db_session, scope_project):
    client, _ = auth_client
    _make_tasks_all_statuses(db_session, scope_project, "ScopeQ3")
    res = client.get("/api/search?q=ScopeQ3")
    titles = [r["title"] for r in res.json()["results"]]
    assert "ScopeQ3 Doing Task" in titles


def test_default_search_includes_deferred(auth_client, db_session, scope_project):
    client, _ = auth_client
    _make_tasks_all_statuses(db_session, scope_project, "ScopeQ4")
    res = client.get("/api/search?q=ScopeQ4")
    titles = [r["title"] for r in res.json()["results"]]
    assert "ScopeQ4 Deferred Task" in titles


def test_default_search_includes_done(auth_client, db_session, scope_project):
    client, _ = auth_client
    _make_tasks_all_statuses(db_session, scope_project, "ScopeQ5")
    res = client.get("/api/search?q=ScopeQ5")
    titles = [r["title"] for r in res.json()["results"]]
    assert "ScopeQ5 Done Task" in titles


def test_default_search_includes_archived(auth_client, db_session, scope_project):
    client, _ = auth_client
    _make_tasks_all_statuses(db_session, scope_project, "ScopeQ6")
    res = client.get("/api/search?q=ScopeQ6")
    titles = [r["title"] for r in res.json()["results"]]
    assert "ScopeQ6 Archived Task" in titles


def test_include_completed_false_excludes_done(auth_client, db_session, scope_project):
    client, _ = auth_client
    _make_tasks_all_statuses(db_session, scope_project, "ScopeC1")
    res = client.get("/api/search?q=ScopeC1&include_completed=false")
    titles = [r["title"] for r in res.json()["results"]]
    assert "ScopeC1 Done Task" not in titles


def test_include_completed_false_does_not_exclude_archived(auth_client, db_session, scope_project):
    client, _ = auth_client
    _make_tasks_all_statuses(db_session, scope_project, "ScopeC2")
    res = client.get("/api/search?q=ScopeC2&include_completed=false")
    titles = [r["title"] for r in res.json()["results"]]
    assert "ScopeC2 Archived Task" in titles


def test_include_archived_false_excludes_archived(auth_client, db_session, scope_project):
    client, _ = auth_client
    _make_tasks_all_statuses(db_session, scope_project, "ScopeA1")
    res = client.get("/api/search?q=ScopeA1&include_archived=false")
    titles = [r["title"] for r in res.json()["results"]]
    assert "ScopeA1 Archived Task" not in titles


def test_include_archived_false_does_not_exclude_done(auth_client, db_session, scope_project):
    client, _ = auth_client
    _make_tasks_all_statuses(db_session, scope_project, "ScopeA2")
    res = client.get("/api/search?q=ScopeA2&include_archived=false")
    titles = [r["title"] for r in res.json()["results"]]
    assert "ScopeA2 Done Task" in titles


def test_both_flags_false_returns_only_active_statuses(auth_client, db_session, scope_project):
    client, _ = auth_client
    _make_tasks_all_statuses(db_session, scope_project, "ScopeBoth")
    res = client.get("/api/search?q=ScopeBoth&include_completed=false&include_archived=false")
    titles = {r["title"] for r in res.json()["results"]}
    assert titles == {
        "ScopeBoth Todo Task", "ScopeBoth Pending Task", "ScopeBoth Doing Task", "ScopeBoth Deferred Task",
    }


# ---------------------------------------------------------------------------
# Content fields (notes, outcome)
# ---------------------------------------------------------------------------

def test_search_matches_task_notes(auth_client, db_session, scope_project):
    client, _ = auth_client
    task = Task(project_id=scope_project.id, title="Unrelated Title", status="todo", quadrant="Q2", progress=0, notes="MnemonicNotesWord appears here")
    db_session.add(task)
    db_session.commit()

    res = client.get("/api/search?q=MnemonicNotesWord")
    titles = [r["title"] for r in res.json()["results"] if r["entity_type"] == "task"]
    assert "Unrelated Title" in titles


def test_search_matches_activity_outcome(auth_client, db_session, scope_cat):
    client, _ = auth_client
    act = Activity(module="workspace", category_id=scope_cat.id, title="Unrelated Activity", status="todo", quadrant="Q2", outcome="MnemonicOutcomeWord achieved")
    db_session.add(act)
    db_session.commit()

    res = client.get("/api/search?q=MnemonicOutcomeWord")
    titles = [r["title"] for r in res.json()["results"] if r["entity_type"] == "activity"]
    assert "Unrelated Activity" in titles


# ---------------------------------------------------------------------------
# Pagination and ordering
# ---------------------------------------------------------------------------

def test_search_pagination_first_and_next_page_no_overlap(auth_client, db_session, scope_cat):
    client, _ = auth_client
    for i in range(30):
        db_session.add(Project(module="workspace", category_id=scope_cat.id, name=f"PagerProj {i:02d}", status="active"))
    db_session.commit()

    page1 = client.get("/api/search?q=PagerProj&page=1&page_size=10").json()
    page2 = client.get("/api/search?q=PagerProj&page=2&page_size=10").json()
    ids1 = {(r["entity_type"], r["id"]) for r in page1["results"]}
    ids2 = {(r["entity_type"], r["id"]) for r in page2["results"]}
    assert len(page1["results"]) == 10
    assert not ids1 & ids2
    assert page1["total"] == 30
    assert page1["total_pages"] == 3


def test_search_pagination_is_not_truncated_at_fifty_per_entity(auth_client, db_session, scope_cat):
    client, _ = auth_client
    for i in range(55):
        db_session.add(Project(module="workspace", category_id=scope_cat.id, name=f"BeyondCap {i:02d}", status="active"))
    db_session.commit()

    last_page = client.get("/api/search?q=BeyondCap&page=6&page_size=10").json()
    assert last_page["total"] == 55
    assert last_page["total_pages"] == 6
    assert len(last_page["results"]) == 5


def test_search_stable_sorting_across_repeated_calls(auth_client, db_session, scope_cat):
    client, _ = auth_client
    for i in range(5):
        db_session.add(Project(module="workspace", category_id=scope_cat.id, name=f"StableProj {i}", status="active"))
    db_session.commit()

    first = client.get("/api/search?q=StableProj").json()["results"]
    second = client.get("/api/search?q=StableProj").json()["results"]
    assert [(r["entity_type"], r["id"]) for r in first] == [(r["entity_type"], r["id"]) for r in second]


def test_search_task_and_activity_same_numeric_id_do_not_collide(auth_client, db_session, scope_project, scope_cat):
    client, _ = auth_client
    task = Task(project_id=scope_project.id, title="CollideCheck Task", status="todo", quadrant="Q2", progress=0)
    act = Activity(module="workspace", category_id=scope_cat.id, title="CollideCheck Activity", status="todo", quadrant="Q2")
    db_session.add_all([task, act])
    db_session.commit()

    res = client.get("/api/search?q=CollideCheck").json()
    task_r = next(r for r in res["results"] if r["entity_type"] == "task")
    act_r = next(r for r in res["results"] if r["entity_type"] == "activity")
    assert task_r["id"] == act_r["id"]
    assert task_r["route"] != act_r["route"]


def test_search_reports_correct_module_for_workspace_and_ardspace(auth_client, db_session, scope_project):
    client, _ = auth_client
    ws_task = Task(project_id=scope_project.id, title="ModuleCheck Workspace", status="todo", quadrant="Q2", progress=0)
    ard_act = Activity(module="ardspace", category_id=None, title="ModuleCheck Ardspace", status="todo", quadrant="Q2")
    db_session.add_all([ws_task, ard_act])
    db_session.commit()

    res = client.get("/api/search?q=ModuleCheck").json()
    ws_r = next(r for r in res["results"] if r["title"] == "ModuleCheck Workspace")
    ard_r = next(r for r in res["results"] if r["title"] == "ModuleCheck Ardspace")
    assert ws_r["module"] == "workspace"
    assert ard_r["module"] == "ardspace"


def test_search_invalid_boolean_param_returns_422_not_500(auth_client):
    client, _ = auth_client
    res = client.get("/api/search?q=test&include_completed=maybe")
    assert res.status_code == 422
