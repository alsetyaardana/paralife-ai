import io

from starlette.testclient import TestClient

from app.main import app
from app.models import Project


def _make_project(db_session) -> Project:
    project = Project(module="workspace", name="Attachment Target")
    db_session.add(project)
    db_session.commit()
    db_session.refresh(project)
    return project


def test_upload_requires_auth(client):
    files = {"file": ("note.txt", io.BytesIO(b"hello"), "text/plain")}
    response = client.post("/api/attachments", data={"entity_type": "project", "entity_id": "1"}, files=files)
    assert response.status_code == 401


def test_attachment_mutations_require_csrf(auth_client, db_session):
    client, csrf_token = auth_client
    project = _make_project(db_session)
    files = {"file": ("note.txt", io.BytesIO(b"hello"), "text/plain")}
    upload = client.post(
        "/api/attachments",
        data={"entity_type": "project", "entity_id": str(project.id)},
        files=files,
    )
    assert upload.status_code == 403

    authorized_upload = client.post(
        "/api/attachments",
        data={"entity_type": "project", "entity_id": str(project.id)},
        files={"file": ("note.txt", io.BytesIO(b"hello"), "text/plain")},
        headers={"X-CSRF-Token": csrf_token},
    )
    assert authorized_upload.status_code == 200
    delete = client.delete(f"/api/attachments/{authorized_upload.json()['id']}")
    assert delete.status_code == 403


def test_upload_rejects_disallowed_extension(auth_client, db_session):
    client, csrf_token = auth_client
    project = _make_project(db_session)
    files = {"file": ("payload.exe", io.BytesIO(b"MZ\x90\x00"), "application/octet-stream")}
    response = client.post(
        "/api/attachments",
        data={"entity_type": "project", "entity_id": str(project.id)},
        files=files,
        headers={"X-CSRF-Token": csrf_token},
    )
    assert response.status_code == 415


def test_upload_rejects_signature_mismatch(auth_client, db_session):
    client, csrf_token = auth_client
    project = _make_project(db_session)
    # Extension/MIME claim JPEG but content bytes are plain text — magic-byte check must catch this.
    files = {"file": ("fake.jpg", io.BytesIO(b"not a real jpeg"), "image/jpeg")}
    response = client.post(
        "/api/attachments",
        data={"entity_type": "project", "entity_id": str(project.id)},
        files=files,
        headers={"X-CSRF-Token": csrf_token},
    )
    assert response.status_code == 415


def test_upload_accepts_valid_file_and_download_requires_auth(auth_client, db_session):
    authed_client, csrf_token = auth_client
    project = _make_project(db_session)
    files = {"file": ("note.txt", io.BytesIO(b"hello world"), "text/plain")}
    response = authed_client.post(
        "/api/attachments",
        data={"entity_type": "project", "entity_id": str(project.id)},
        files=files,
        headers={"X-CSRF-Token": csrf_token},
    )
    assert response.status_code == 200
    attachment_id = response.json()["id"]

    download = authed_client.get(f"/api/attachments/{attachment_id}/download")
    assert download.status_code == 200

    # Separate client with no session cookie at all — auth_client's underlying
    # TestClient already carries the authenticated cookie, so it can't be reused here.
    with TestClient(app, base_url="http://127.0.0.1") as anonymous_client:
        unauthenticated = anonymous_client.get(f"/api/attachments/{attachment_id}/download")
    assert unauthenticated.status_code == 401


def test_download_missing_attachment_returns_404(auth_client):
    client, _csrf_token = auth_client
    response = client.get("/api/attachments/does-not-exist/download")
    assert response.status_code == 404
