"""Regression coverage: Note.entry_type must stay aligned with the CHECK constraint
values the frontend is allowed to offer (journal, draft_blog, public_blog),
while still rejecting values the constraint has never supported (reference, other).
"""
import pytest
from sqlalchemy.exc import IntegrityError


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


@pytest.mark.parametrize("entry_type", ["journal", "draft_blog", "public_blog"])
def test_create_note_accepts_canonical_entry_types(auth_client, entry_type):
    client, csrf_token = auth_client
    response = client.post(
        "/api/notes",
        json=_base_payload(entry_type=entry_type),
        headers={"X-CSRF-Token": csrf_token},
    )
    assert response.status_code == 200
    assert response.json()["entry_type"] == entry_type


@pytest.mark.parametrize("entry_type", ["reference", "other"])
def test_create_note_rejects_frontend_dropped_entry_types(auth_client, entry_type):
    # The ck_note_type CHECK constraint still rejects these values at the DB layer
    # (no application-level validation wraps it, so this surfaces as an IntegrityError
    # rather than a clean 4xx — that error-handling gap is unrelated to this quick fix,
    # which only ensures the frontend never offers these unsupported values).
    client, csrf_token = auth_client
    with pytest.raises(IntegrityError):
        client.post(
            "/api/notes",
            json=_base_payload(entry_type=entry_type),
            headers={"X-CSRF-Token": csrf_token},
        )
