import io
import threading

import pytest
from fastapi.testclient import TestClient

from app.core.database import SessionLocal, Base, engine as real_engine, get_db
from app.core.dates import utcnow
from app.main import app
from app.core.auth import make_password_hash
from app.models import AttachmentUploadToken, Attachment, Project, UploadLinkAttempt, User
from app.features.mcp import tools as mcp_tools

# create_upload_link (an MCP tool) opens its own SessionLocal() bound to the
# app's "real" configured engine (settings.database_url / DATABASE_PATH),
# same as every other tool in features/mcp/tools.py. The REST test client
# elsewhere in this suite is wired (via conftest.py) to a separate in-memory
# engine through the get_db dependency override, so the two never see the
# same rows. To exercise create_upload_link and the upload REST route
# together against one consistent database, this module overrides get_db to
# use the real engine's SessionLocal instead, for the duration of these
# tests only.


Base.metadata.create_all(bind=real_engine)


def _make_project() -> int:
    with SessionLocal() as db:
        project = Project(module="workspace", name="Upload Link Target")
        db.add(project)
        db.commit()
        db.refresh(project)
        return project.id


@pytest.fixture
def upload_client():
    Base.metadata.create_all(bind=real_engine)

    # The real engine is a single file/session-scoped database (unlike the
    # in-memory engine other suites reset per test via conftest's db_session
    # fixture), so explicitly clear out rows this module writes — most
    # importantly UploadLinkAttempt, since leftover attempts from an earlier
    # test in this file would desync the rate-limit threshold test below.
    with SessionLocal() as db:
        db.query(UploadLinkAttempt).delete()
        db.query(AttachmentUploadToken).delete()
        db.query(Attachment).delete()
        db.query(Project).delete()
        db.commit()
        # The upload route attributes the Attachment row to the app's (single)
        # owner user — attribution mirrors upload_attachment's auth.user.id,
        # but this route has no session/auth.user since the URL token IS its
        # auth, so it falls back to the sole registered User row.
        if db.query(User).count() == 0:
            db.add(User(username="upload-link-owner", password_hash=make_password_hash("password123")))
            db.commit()

    def override_get_db():
        db = SessionLocal()
        try:
            yield db
        finally:
            db.close()

    previous_override = app.dependency_overrides.get(get_db)
    app.dependency_overrides[get_db] = override_get_db
    try:
        with TestClient(app, base_url="http://127.0.0.1") as c:
            yield c
    finally:
        if previous_override is not None:
            app.dependency_overrides[get_db] = previous_override
        else:
            app.dependency_overrides.pop(get_db, None)


def test_create_upload_link_rejects_unknown_entity_type():
    with pytest.raises(ValueError):
        mcp_tools.create_upload_link(entity_type="bogus", entity_id=1)


def test_create_upload_link_rejects_missing_entity():
    with pytest.raises(ValueError):
        mcp_tools.create_upload_link(entity_type="project", entity_id=999999)


def test_create_upload_link_clamps_ttl():
    project_id = _make_project()
    link = mcp_tools.create_upload_link(entity_type="project", entity_id=project_id, ttl_minutes=999)
    assert "/api/attachments/upload/" in link["upload_url"]
    with SessionLocal() as db:
        row = db.query(AttachmentUploadToken).order_by(AttachmentUploadToken.id.desc()).first()
        delta = row.expires_at - utcnow()
        assert delta.total_seconds() <= 60 * 60 + 5


def test_valid_token_upload_succeeds_then_becomes_unusable(upload_client):
    project_id = _make_project()
    link = mcp_tools.create_upload_link(entity_type="project", entity_id=project_id, ttl_minutes=15)
    raw_token = link["upload_url"].rsplit("/", 1)[-1]

    files = {"file": ("note.txt", io.BytesIO(b"hello from mcp upload link"), "text/plain")}
    response = upload_client.post(f"/api/attachments/upload/{raw_token}", files=files)
    assert response.status_code == 200
    body = response.json()
    assert body["entity_type"] == "project"
    assert body["entity_id"] == project_id

    listed = mcp_tools.list_attachments(entity_type="project", entity_id=project_id)
    assert any(item["id"] == body["id"] for item in listed)

    # Second attempt with the same (now-consumed) token must fail generically.
    files_again = {"file": ("note2.txt", io.BytesIO(b"second try"), "text/plain")}
    second = upload_client.post(f"/api/attachments/upload/{raw_token}", files=files_again)
    assert second.status_code == 404


def test_entity_scope_comes_from_token_not_form_data(upload_client):
    project_id = _make_project()
    other_project_id = _make_project()
    link = mcp_tools.create_upload_link(entity_type="project", entity_id=project_id, ttl_minutes=15)
    raw_token = link["upload_url"].rsplit("/", 1)[-1]

    files = {"file": ("note.txt", io.BytesIO(b"scoped upload"), "text/plain")}
    # Attempt to override entity_type/entity_id via form data alongside the file.
    response = upload_client.post(
        f"/api/attachments/upload/{raw_token}",
        files=files,
        data={"entity_type": "project", "entity_id": str(other_project_id)},
    )
    assert response.status_code == 200
    body = response.json()
    # Must land on the token's own entity, never the client-supplied override.
    assert body["entity_id"] == project_id


def test_expired_token_returns_404(upload_client):
    project_id = _make_project()
    link = mcp_tools.create_upload_link(entity_type="project", entity_id=project_id, ttl_minutes=1)
    raw_token = link["upload_url"].rsplit("/", 1)[-1]

    with SessionLocal() as db:
        row = db.query(AttachmentUploadToken).order_by(AttachmentUploadToken.id.desc()).first()
        row.expires_at = utcnow()
        db.commit()

    files = {"file": ("note.txt", io.BytesIO(b"too late"), "text/plain")}
    response = upload_client.post(f"/api/attachments/upload/{raw_token}", files=files)
    assert response.status_code == 404


def test_unknown_token_returns_404(upload_client):
    files = {"file": ("note.txt", io.BytesIO(b"nope"), "text/plain")}
    response = upload_client.post("/api/attachments/upload/not-a-real-token", files=files)
    assert response.status_code == 404


def test_concurrent_uploads_with_same_token_only_one_succeeds(upload_client):
    # Simulates the TOCTOU race QA flagged: two near-simultaneous requests
    # sharing a single-use token. Both threads pass the initial "is this
    # token already consumed" SELECT (since neither has committed yet when
    # the other starts), then race to store the file and claim the token
    # via the atomic conditional UPDATE. Only one may succeed; the loser
    # must get a generic 404 and must NOT leave an orphaned Attachment row.
    project_id = _make_project()
    link = mcp_tools.create_upload_link(entity_type="project", entity_id=project_id, ttl_minutes=15)
    raw_token = link["upload_url"].rsplit("/", 1)[-1]

    barrier = threading.Barrier(2)
    results = []
    results_lock = threading.Lock()

    def attempt(payload: bytes):
        barrier.wait()
        files = {"file": ("race.txt", io.BytesIO(payload), "text/plain")}
        response = upload_client.post(f"/api/attachments/upload/{raw_token}", files=files)
        with results_lock:
            results.append(response.status_code)

    threads = [
        threading.Thread(target=attempt, args=(b"first racer",)),
        threading.Thread(target=attempt, args=(b"second racer",)),
    ]
    for t in threads:
        t.start()
    for t in threads:
        t.join()

    assert sorted(results) == [200, 404]

    with SessionLocal() as db:
        attachments = db.query(Attachment).filter(
            Attachment.entity_type == "project", Attachment.entity_id == project_id
        ).all()
        assert len(attachments) == 1

        row = db.query(AttachmentUploadToken).order_by(AttachmentUploadToken.id.desc()).first()
        assert row.consumed_at is not None


def test_failed_upload_does_not_burn_token_and_retry_succeeds(upload_client, monkeypatch):
    # The atomic-claim fix must not regress the original "only consumed on
    # success" retryability property: if store_upload() (or anything before
    # the final commit) raises, the token must remain unconsumed so the
    # client can retry with the same link.
    from app.features.files import router as files_router

    project_id = _make_project()
    link = mcp_tools.create_upload_link(entity_type="project", entity_id=project_id, ttl_minutes=15)
    raw_token = link["upload_url"].rsplit("/", 1)[-1]

    original_store_upload = files_router.store_upload
    call_count = {"n": 0}

    async def flaky_store_upload(*args, **kwargs):
        call_count["n"] += 1
        if call_count["n"] == 1:
            raise RuntimeError("simulated transient storage failure")
        return await original_store_upload(*args, **kwargs)

    monkeypatch.setattr(files_router, "store_upload", flaky_store_upload)

    files = {"file": ("note.txt", io.BytesIO(b"first attempt fails"), "text/plain")}
    # TestClient re-raises unhandled server exceptions rather than returning
    # them as a response, since RuntimeError has no registered exception
    # handler (only HTTPException does).
    with pytest.raises(RuntimeError):
        upload_client.post(f"/api/attachments/upload/{raw_token}", files=files)

    with SessionLocal() as db:
        row = db.query(AttachmentUploadToken).order_by(AttachmentUploadToken.id.desc()).first()
        assert row.consumed_at is None

    files_retry = {"file": ("note.txt", io.BytesIO(b"retry succeeds"), "text/plain")}
    second = upload_client.post(f"/api/attachments/upload/{raw_token}", files=files_retry)
    assert second.status_code == 200


def test_rate_limit_kicks_in_after_threshold(upload_client):
    files = {"file": ("note.txt", io.BytesIO(b"x"), "text/plain")}
    statuses = []
    for _ in range(11):
        response = upload_client.post("/api/attachments/upload/definitely-invalid", files=files)
        statuses.append(response.status_code)
    assert statuses[:10] == [404] * 10
    assert statuses[10] == 429
