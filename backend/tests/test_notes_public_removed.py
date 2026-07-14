def test_public_notes_list_removed(client):
    response = client.get("/notes")
    assert response.status_code == 410

def test_public_note_detail_removed(client):
    response = client.get("/notes/example-slug")
    assert response.status_code == 410

def test_public_media_route_removed(client):
    response = client.get("/media/some-attachment-id")
    assert response.status_code == 404

def test_notes_publish_requires_auth(client):
    response = client.post("/api/notes/1/publish")
    assert response.status_code == 401

def test_notes_publish_requires_csrf(auth_client):
    client, _csrf_token = auth_client
    response = client.post("/api/notes/1/publish")
    assert response.status_code == 403

def test_notes_publish_rejects_missing_note(auth_client):
    client, csrf_token = auth_client
    response = client.post("/api/notes/9999/publish", headers={"X-CSRF-Token": csrf_token})
    assert response.status_code == 404

def _make_blog_note(db_session):
    from datetime import date
    from app.models import Note

    note = Note(
        entry_type="draft_blog",
        title="Test Post",
        slug="test-post",
        content="Hello world",
        note_date=date(2026, 7, 14),
        status="draft",
        visibility="internal",
    )
    db_session.add(note)
    db_session.commit()
    db_session.refresh(note)
    return note


def test_notes_publish_requires_configured_webhook(auth_client, db_session):
    client, csrf_token = auth_client
    note = _make_blog_note(db_session)

    response = client.post(f"/api/notes/{note.id}/publish", headers={"X-CSRF-Token": csrf_token})
    assert response.status_code == 409


def _configure_webhooks(db_session, content_url="https://n8n.example.test/publish", image_url="https://n8n.example.test/image"):
    from app.core.helpers import ai_settings_row

    row = ai_settings_row(db_session)
    row.publish_content_webhook_url = content_url
    row.publish_image_webhook_url = image_url
    db_session.commit()


def test_notes_publish_timeout_returns_safe_error(auth_client, db_session, monkeypatch):
    import httpx

    client, csrf_token = auth_client
    note = _make_blog_note(db_session)
    _configure_webhooks(db_session)

    async def fake_post(self, url, **kwargs):
        raise httpx.ConnectTimeout("timed out")

    monkeypatch.setattr(httpx.AsyncClient, "post", fake_post)

    response = client.post(f"/api/notes/{note.id}/publish", headers={"X-CSRF-Token": csrf_token})
    assert response.status_code == 502
    assert response.json()["detail"] == "Publikasi gagal dikirim. Silakan coba lagi."
    # Note must not be marked published locally when the webhook fails.
    unchanged = client.get(f"/api/notes/{note.id}").json()
    assert unchanged["status"] == "draft"
    assert unchanged["visibility"] == "internal"


def test_notes_publish_non_2xx_returns_safe_error_without_leaking_body(auth_client, db_session, monkeypatch):
    import httpx

    client, csrf_token = auth_client
    note = _make_blog_note(db_session)
    _configure_webhooks(db_session)

    async def fake_post(self, url, **kwargs):
        request = httpx.Request("POST", url)
        return httpx.Response(500, request=request, text="internal n8n stack trace secret-detail")

    monkeypatch.setattr(httpx.AsyncClient, "post", fake_post)

    response = client.post(f"/api/notes/{note.id}/publish", headers={"X-CSRF-Token": csrf_token})
    assert response.status_code == 502
    body = response.text
    assert "secret-detail" not in body
    assert response.json()["detail"] == "Publikasi gagal dikirim. Silakan coba lagi."


def test_notes_publish_success_does_not_expose_raw_webhook_response(auth_client, db_session, monkeypatch):
    import httpx

    client, csrf_token = auth_client
    note = _make_blog_note(db_session)
    _configure_webhooks(db_session)

    async def fake_post(self, url, **kwargs):
        request = httpx.Request("POST", url)
        return httpx.Response(200, request=request, text="upstream-secret-response")

    monkeypatch.setattr(httpx.AsyncClient, "post", fake_post)

    response = client.post(f"/api/notes/{note.id}/publish", headers={"X-CSRF-Token": csrf_token})
    assert response.status_code == 200
    body = response.json()
    assert body["ok"] is True
    assert body["note"]["status"] == "published"
    assert body["note"]["visibility"] == "public"
    assert "response" not in body
    assert "upstream-secret-response" not in response.text
