def test_json_export(auth_client):
    client, csrf = auth_client
    res = client.get("/api/backup/json")
    assert res.status_code == 200
    data = res.json()
    assert "projects" in data
    assert "activities" in data
    
from unittest.mock import patch

@patch("pathlib.Path.unlink")
def test_zip_backup(mock_unlink, auth_client):
    client, csrf = auth_client
    res = client.get("/api/backup/full")
    assert res.status_code == 200
    assert res.headers["content-type"] in ("application/zip", "application/x-zip-compressed")
