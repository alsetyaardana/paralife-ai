def test_health_endpoint(client):
    response = client.get("/health")
    assert response.status_code == 200
    assert response.json() == {"status": "ok", "database": "ok", "static": "ok"}

def test_login_success(client, test_user):
    response = client.post("/api/login", json={"username": "testuser", "password": "password123"})
    assert response.status_code == 200
    assert "csrf_token" in response.json()
    assert "paralife_ai_session" in response.cookies

def test_login_wrong_password(client, test_user):
    response = client.post("/api/login", json={"username": "testuser", "password": "wrongpassword"})
    assert response.status_code == 401

def test_login_rate_limit(client, test_user):
    for _ in range(5):
        client.post("/api/login", json={"username": "testuser", "password": "wrong"})
    response = client.post("/api/login", json={"username": "testuser", "password": "wrong"})
    assert response.status_code == 429

def test_login_rate_limit_ip_ignores_untrusted_forwarding_headers():
    from types import SimpleNamespace
    from app.core.auth import client_ip

    request = SimpleNamespace(
        headers={"x-forwarded-for": "198.51.100.99", "cf-connecting-ip": "198.51.100.100"},
        client=SimpleNamespace(host="203.0.113.10"),
    )
    assert client_ip(request) == "203.0.113.10"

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
    assert response.headers["location"] == "/login?next=%2Fapp"

def test_spa_deep_link_redirects_preserve_next(client):
    response = client.get("/app/workspace/report", follow_redirects=False)
    assert response.status_code == 303
    assert response.headers["location"] == "/login?next=%2Fapp%2Fworkspace%2Freport"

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

def test_login_page_serves_spa(client):
    response = client.get("/login")
    assert response.status_code == 200
    assert response.headers["content-type"].startswith("text/html")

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
