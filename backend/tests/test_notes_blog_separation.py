"""Batch 3: Notes-vs-Blog workflow separation over the shared Note entity.

Notes group (diary/journal/insight/technical) is internal-only; Blog group
(draft_blog/public_blog) is publication-oriented. Publishing endpoints are
Blog-only and a rejected Note must never trigger an n8n webhook call.
"""
from datetime import date

import httpx
import pytest

from app.core.schemas import BLOG_ENTRY_TYPES, NOTE_ENTRY_TYPES
from app.models import Attachment, Note

NOTE_GROUP = sorted(NOTE_ENTRY_TYPES)
BLOG_GROUP = sorted(BLOG_ENTRY_TYPES)


def _make_note(db_session, entry_type="journal", **overrides):
    fields = {
        "entry_type": entry_type,
        "title": f"Entry {entry_type}",
        "slug": f"entry-{entry_type}",
        "content": "Isi konten",
        "note_date": date(2026, 7, 20),
        "status": "draft",
        "visibility": "internal",
    }
    fields.update(overrides)
    note = Note(**fields)
    db_session.add(note)
    db_session.commit()
    db_session.refresh(note)
    return note


def _configure_github(monkeypatch):
    from app.core.config import get_settings

    settings = get_settings()
    monkeypatch.setattr(settings, "github_token", "fake-test-token")
    monkeypatch.setattr(settings, "github_pages_repo", "alsetyaardana/notes-alindra")


def _forbid_github_publish(monkeypatch):
    from app.features.notes import github_publish

    calls = []

    async def fail_publish_content(*args, **kwargs):
        calls.append("publish_content")
        raise AssertionError("github publish must not be called")

    async def fail_publish_images(*args, **kwargs):
        calls.append("publish_images")
        raise AssertionError("github publish must not be called")

    async def fail_unpublish(*args, **kwargs):
        calls.append("unpublish")
        raise AssertionError("github publish must not be called")

    monkeypatch.setattr(github_publish, "publish_content", fail_publish_content)
    monkeypatch.setattr(github_publish, "publish_images", fail_publish_images)
    monkeypatch.setattr(github_publish, "unpublish", fail_unpublish)
    return calls


def _payload(entry_type="journal", **overrides):
    payload = {
        "category_id": None,
        "entry_type": entry_type,
        "title": "Guarded note",
        "slug": "",
        "content": "isi",
        "keywords": "",
        "status": "draft",
        "visibility": "internal",
        "note_date": "2026-07-20",
    }
    payload.update(overrides)
    return payload


def test_classification_constants_cover_all_canonical_types():
    assert NOTE_ENTRY_TYPES | BLOG_ENTRY_TYPES == {
        "diary", "journal", "insight", "technical", "draft_blog", "public_blog",
    }
    assert not NOTE_ENTRY_TYPES & BLOG_ENTRY_TYPES


# ── Publish guardrails ───────────────────────────────────────────────────────

@pytest.mark.parametrize("entry_type", NOTE_GROUP)
@pytest.mark.parametrize("endpoint", ["publish", "unpublish", "publish-images", "publish-content"])
def test_publish_endpoints_reject_notes_group_without_webhook_call(auth_client, db_session, monkeypatch, entry_type, endpoint):
    client, csrf_token = auth_client
    _configure_github(monkeypatch)
    calls = _forbid_github_publish(monkeypatch)
    note = _make_note(db_session, entry_type=entry_type)

    response = client.post(f"/api/notes/{note.id}/{endpoint}", headers={"X-CSRF-Token": csrf_token})

    assert response.status_code == 400
    assert "Blog" in response.json()["detail"]
    assert calls == []
    db_session.refresh(note)
    assert note.status == "draft"
    assert note.visibility == "internal"
    assert note.published_at is None


def test_publish_still_works_for_draft_blog(auth_client, db_session, monkeypatch):
    from app.features.notes import github_publish

    client, csrf_token = auth_client
    _configure_github(monkeypatch)
    note = _make_note(db_session, entry_type="draft_blog")

    async def fake_publish_images(slug, images, filename_fn):
        return [], []

    async def fake_publish_content(*args, **kwargs):
        return {"slug": "x", "path": "content/posts/x.md", "content": ""}

    monkeypatch.setattr(github_publish, "publish_images", fake_publish_images)
    monkeypatch.setattr(github_publish, "publish_content", fake_publish_content)
    response = client.post(f"/api/notes/{note.id}/publish", headers={"X-CSRF-Token": csrf_token})
    assert response.status_code == 200
    db_session.refresh(note)
    assert note.status == "published"
    assert note.visibility == "public"


@pytest.mark.parametrize("field,value", [("status", "published"), ("visibility", "public")])
def test_create_notes_group_rejects_published_state(auth_client, field, value):
    client, csrf_token = auth_client
    response = client.post(
        "/api/notes",
        json=_payload(entry_type="journal", **{field: value}),
        headers={"X-CSRF-Token": csrf_token},
    )
    assert response.status_code == 400
    assert "internal" in response.json()["detail"].lower()


def test_update_notes_group_rejects_newly_public_state(auth_client, db_session):
    client, csrf_token = auth_client
    note = _make_note(db_session, entry_type="insight")
    response = client.put(
        f"/api/notes/{note.id}",
        json=_payload(entry_type="insight", visibility="public"),
        headers={"X-CSRF-Token": csrf_token},
    )
    assert response.status_code == 400
    db_session.refresh(note)
    assert note.visibility == "internal"


def test_update_legacy_published_note_passthrough_stays_editable(auth_client, db_session):
    # A legacy diary that is already published/public must remain editable
    # when the client passes its stored state through unchanged.
    client, csrf_token = auth_client
    note = _make_note(db_session, entry_type="diary", status="published", visibility="public")
    response = client.put(
        f"/api/notes/{note.id}",
        json=_payload(entry_type="diary", title="Edited legacy diary", status="published", visibility="public"),
        headers={"X-CSRF-Token": csrf_token},
    )
    assert response.status_code == 200
    assert response.json()["title"] == "Edited legacy diary"
    assert response.json()["status"] == "published"


def test_create_blog_group_still_accepts_editorial_state(auth_client):
    client, csrf_token = auth_client
    response = client.post(
        "/api/notes",
        json=_payload(entry_type="draft_blog", visibility="public"),
        headers={"X-CSRF-Token": csrf_token},
    )
    assert response.status_code == 200
    assert response.json()["visibility"] == "public"


# ── Jadikan Artikel conversion ───────────────────────────────────────────────

def test_make_blog_converts_note_in_place(auth_client, db_session, monkeypatch, test_user):
    client, csrf_token = auth_client
    calls = _forbid_github_publish(monkeypatch)
    note = _make_note(db_session, entry_type="journal", title="Ide bagus")
    attachment = Attachment(
        id="att-conv-1", entity_type="note", entity_id=note.id,
        original_name="ref.png", stored_name="stored-conv-1.png",
        relative_path="2026/07/stored-conv-1.png", mime_type="image/png",
        file_size=10, uploaded_by=test_user.id,
    )
    db_session.add(attachment)
    db_session.commit()

    response = client.post(f"/api/notes/{note.id}/make-blog", headers={"X-CSRF-Token": csrf_token})

    assert response.status_code == 200
    body = response.json()
    assert body["id"] == note.id
    assert body["entry_type"] == "draft_blog"
    assert body["title"] == "Ide bagus"
    # Never auto-published, no webhook.
    assert body["status"] == "draft"
    assert body["visibility"] == "internal"
    assert body["published_at"] is None
    assert calls == []
    # Same record — total note count unchanged, attachment still linked.
    assert db_session.query(Note).count() == 1
    att = db_session.query(Attachment).filter_by(entity_type="note", entity_id=note.id).all()
    assert [a.id for a in att] == ["att-conv-1"]


def test_make_blog_moves_record_between_list_groups(auth_client, db_session):
    client, csrf_token = auth_client
    note = _make_note(db_session, entry_type="technical")

    client.post(f"/api/notes/{note.id}/make-blog", headers={"X-CSRF-Token": csrf_token})

    notes = client.get("/api/notes").json()["notes"]
    entry = next(n for n in notes if n["id"] == note.id)
    assert entry["entry_type"] == "draft_blog"
    assert entry["entry_type"] in BLOG_ENTRY_TYPES
    assert entry["entry_type"] not in NOTE_ENTRY_TYPES


def test_make_blog_rejects_existing_blog(auth_client, db_session):
    client, csrf_token = auth_client
    note = _make_note(db_session, entry_type="draft_blog")
    response = client.post(f"/api/notes/{note.id}/make-blog", headers={"X-CSRF-Token": csrf_token})
    assert response.status_code == 409


def test_make_blog_requires_auth(client, db_session):
    note = _make_note(db_session, entry_type="journal")
    assert client.post(f"/api/notes/{note.id}/make-blog").status_code == 401


def test_make_blog_requires_csrf(auth_client, db_session):
    authed, _csrf = auth_client
    note = _make_note(db_session, entry_type="journal")
    assert authed.post(f"/api/notes/{note.id}/make-blog").status_code == 403


def test_make_blog_missing_note_404(auth_client):
    client, csrf_token = auth_client
    response = client.post("/api/notes/99999/make-blog", headers={"X-CSRF-Token": csrf_token})
    assert response.status_code == 404


# ── Search routing ───────────────────────────────────────────────────────────

def test_search_routes_note_and_blog_results_to_their_sections(auth_client, db_session):
    client, _csrf = auth_client
    journal = _make_note(db_session, entry_type="journal", title="Cari jurnal unik")
    blog = _make_note(db_session, entry_type="draft_blog", title="Cari artikel unik", slug="cari-artikel")

    results = client.get("/api/search", params={"q": "Cari"}).json()["results"]
    by_id = {r["id"]: r for r in results if r["entity_type"] == "note"}

    assert by_id[journal.id]["route"] == f"/app/ardnotes/notes/{journal.id}"
    assert by_id[journal.id]["content_kind"] == "notes"
    assert by_id[blog.id]["route"] == f"/app/ardnotes/blog/{blog.id}"
    assert by_id[blog.id]["content_kind"] == "blog"
    # No result may point at the removed public routes.
    for r in results:
        assert not (r["route"] or "").startswith("/notes")
