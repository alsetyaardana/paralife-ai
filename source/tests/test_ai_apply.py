def test_ai_apply_plan_rejects_unknown_entity_id(auth_client):
    client, csrf = auth_client
    res = client.post("/api/ai/apply-plan", json={"updates": [{"entity_type": "task", "id": 99999, "timebox_date": "2026-06-25", "timebox_start": "10:00", "timebox_end": "11:00"}]}, headers={"X-CSRF-Token": csrf})
    assert res.status_code == 404
