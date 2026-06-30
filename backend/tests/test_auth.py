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
