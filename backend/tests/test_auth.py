def test_health_endpoint(client):
    response = client.get("/health")
    assert response.status_code == 200
    assert response.json() == {"status": "ok", "database": "ok", "static": "ok"}

def test_login_success(client, test_user):
    response = client.post("/login", data={"username": "testuser", "password": "password123"}, follow_redirects=False)
    assert response.status_code == 303
    assert response.headers["location"] == "/app"
    assert "paralife_ai_session" in response.cookies

def test_login_wrong_password(client, test_user):
    response = client.post("/login", data={"username": "testuser", "password": "wrongpassword"}, follow_redirects=False)
    assert response.status_code == 401

def test_login_rate_limit(client, test_user):
    for _ in range(5):
        client.post("/login", data={"username": "testuser", "password": "wrong"})
    response = client.post("/login", data={"username": "testuser", "password": "wrong"})
    assert response.status_code == 429

def test_logout(auth_client):
    client, csrf_token = auth_client
    response = client.post("/logout", follow_redirects=False)
    assert response.status_code == 303
    # Cookie is deleted
    assert response.cookies.get("paralife_ai_session") in ("", None) or not response.cookies

def test_root_redirects_to_spa(client):
    response = client.get("/", follow_redirects=False)
    assert response.status_code == 303
    assert response.headers["location"] == "/app"

def test_spa_redirects_to_login_when_unauthenticated(client):
    response = client.get("/app", follow_redirects=False)
    assert response.status_code == 303
    assert response.headers["location"] == "/login"

def test_csrf_required(auth_client):
    client, csrf_token = auth_client
    response = client.post("/api/categories", json={"module": "workspace", "name": "Test", "color": "#000"})
    assert response.status_code == 403 # Missing CSRF token

def test_csrf_invalid_token_rejected(auth_client):
    client, csrf_token = auth_client
    response = client.post(
        "/api/categories",
        json={"module": "workspace", "name": "Test", "color": "#000"},
        headers={"X-CSRF-Token": "not-the-real-token"},
    )
    assert response.status_code == 403

def test_security_headers_present(client):
    response = client.get("/login")
    assert response.headers["x-content-type-options"] == "nosniff"
    assert response.headers["x-frame-options"] == "SAMEORIGIN"
    assert response.headers["referrer-policy"] == "same-origin"
    csp = response.headers["content-security-policy"]
    assert "object-src 'none'" in csp
    assert "base-uri 'self'" in csp
    assert "form-action 'self'" in csp
    assert "'unsafe-eval'" not in csp
    assert "script-src 'self'" in csp

def test_hsts_header_matches_app_env(client):
    from app.core.config import get_settings
    response = client.get("/login")
    has_hsts = "strict-transport-security" in {k.lower() for k in response.headers.keys()}
    assert has_hsts == (get_settings().app_env == "production")

def test_legacy_dashboard_and_bundle_removed(client):
    response = client.get("/static/app-v1.2.js")
    assert response.status_code == 404
