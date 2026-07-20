"""Regression coverage: Note.entry_type validation.

The ck_note_type CHECK constraint at the DB layer supports six canonical
values (diary, journal, insight, technical, draft_blog, public_blog). The
NoteIn schema now validates entry_type against that same set via a Literal
type (NoteEntryType in app/core/schemas.py) *before* the request reaches the
database, so invalid values are rejected with a clean 422 instead of an
unhandled IntegrityError/500. The frontend only ever offers a subset of
these (journal, draft_blog, public_blog), but the backend must keep
supporting all six so legacy diary/insight/technical records stay readable
and editable.
"""
import pytest

CANONICAL_ENTRY_TYPES = ["diary", "journal", "insight", "technical", "draft_blog", "public_blog"]
INVALID_ENTRY_TYPES = ["reference", "other", "not_a_real_type"]


def _base_payload(**overrides):
    payload = {
        "category_id": None,
        "entry_type": "journal",
        "title": "Test note",
        "slug": "",
        "content": "hello",
        "keywords": "",
        "status": "draft",
        "visibility": "internal",
        "note_date": "2026-07-14",
    }
    payload.update(overrides)
    return payload


@pytest.mark.parametrize("entry_type", CANONICAL_ENTRY_TYPES)
def test_create_note_accepts_every_canonical_entry_type(auth_client, entry_type):
    client, csrf_token = auth_client
    response = client.post(
        "/api/notes",
        json=_base_payload(entry_type=entry_type),
        headers={"X-CSRF-Token": csrf_token},
    )
    assert response.status_code == 200
    assert response.json()["entry_type"] == entry_type


@pytest.mark.parametrize("entry_type", INVALID_ENTRY_TYPES)
def test_create_note_rejects_invalid_entry_type_with_422(auth_client, entry_type):
    client, csrf_token = auth_client
    response = client.post(
        "/api/notes",
        json=_base_payload(entry_type=entry_type),
        headers={"X-CSRF-Token": csrf_token},
    )
    assert response.status_code == 422
    body = response.json()
    assert any(err.get("loc", [None])[-1] == "entry_type" for err in body["detail"])


def test_create_note_rejects_missing_entry_type_gracefully(auth_client):
    # Explicit null is a common client mistake — must not reach the DB either.
    client, csrf_token = auth_client
    payload = _base_payload()
    payload["entry_type"] = None
    response = client.post(
        "/api/notes",
        json=payload,
        headers={"X-CSRF-Token": csrf_token},
    )
    assert response.status_code == 422


@pytest.mark.parametrize("entry_type", INVALID_ENTRY_TYPES)
def test_update_note_rejects_invalid_entry_type_with_422(auth_client, entry_type):
    client, csrf_token = auth_client
    created = client.post(
        "/api/notes",
        json=_base_payload(entry_type="journal"),
        headers={"X-CSRF-Token": csrf_token},
    ).json()

    response = client.put(
        f"/api/notes/{created['id']}",
        json=_base_payload(entry_type=entry_type),
        headers={"X-CSRF-Token": csrf_token},
    )
    assert response.status_code == 422

    # The record itself must be untouched — no partial/corrupted write.
    unchanged = client.get(f"/api/notes/{created['id']}").json()
    assert unchanged["entry_type"] == "journal"


@pytest.mark.parametrize("legacy_entry_type", ["diary", "insight", "technical"])
def test_update_other_fields_on_legacy_note_succeeds_without_changing_entry_type(auth_client, db_session, legacy_entry_type):
    # Legacy notes with diary/insight/technical are never created through the
    # API (the frontend no longer offers them and this test suite's payloads
    # use only canonical values above); seed one directly to simulate an
    # existing production row and confirm it stays fully editable.
    from datetime import date
    from app.models import Note

    note = Note(
        entry_type=legacy_entry_type,
        title="Legacy note",
        slug=f"legacy-{legacy_entry_type}",
        content="original content",
        note_date=date(2026, 1, 1),
        status="draft",
        visibility="internal",
    )
    db_session.add(note)
    db_session.commit()
    db_session.refresh(note)

    client, csrf_token = auth_client
    response = client.put(
        f"/api/notes/{note.id}",
        json=_base_payload(entry_type=legacy_entry_type, title="Legacy note (edited)", content="updated content"),
        headers={"X-CSRF-Token": csrf_token},
    )
    assert response.status_code == 200
    body = response.json()
    assert body["entry_type"] == legacy_entry_type
    assert body["title"] == "Legacy note (edited)"
    assert body["content"] == "updated content"
