> **Superseded (2026-07-23):** Notes -> Blog publishing no longer uses n8n webhooks; the backend calls the GitHub Contents API directly (see `backend/app/features/notes/github_publish.py`). This document is kept only as a historical record of the old contract.

# 11 — n8n Contract Draft

## Capture request

```json
{
  "request_id": "uuid",
  "source": "kendali",
  "timezone": "Asia/Jakarta",
  "module": "workspace",
  "text": "Besok jam 2 meeting Maipu dan review datasheet 45 menit sebelumnya",
  "context": {
    "categories": [],
    "projects": []
  }
}
```

## Capture response

```json
{
  "request_id": "uuid",
  "items": [
    {
      "client_id": "draft-1",
      "entity_type": "activity",
      "title": "Meeting Maipu",
      "category_id": 1,
      "project_id": null,
      "activity_type": "principal_meeting",
      "quadrant": "Q1",
      "timebox_date": "2026-06-24",
      "timebox_start": "14:00",
      "timebox_end": "15:00",
      "estimate_minutes": 60,
      "notes": "",
      "confidence": 0.92,
      "warnings": []
    }
  ],
  "questions": []
}
```

## Plan request

Must include active items only.

```json
{
  "request_id": "uuid",
  "date": "2026-06-24",
  "module": "workspace",
  "timezone": "Asia/Jakarta",
  "items": [],
  "existing_timeboxes": [],
  "preferences": {
    "working_start": "08:00",
    "working_end": "17:30",
    "lunch_start": "12:00",
    "lunch_end": "13:00",
    "buffer_minutes": 15
  }
}
```

## Plan response

```json
{
  "request_id": "uuid",
  "updates": [
    {
      "entity_type": "task",
      "entity_id": 10,
      "timebox_date": "2026-06-24",
      "timebox_start": "10:15",
      "timebox_end": "11:45",
      "reason": "Q1, deadline dekat, membutuhkan focus block"
    }
  ],
  "unscheduled": [],
  "warnings": []
}
```

## Validation

Kendali must reject:

- unknown entity ID
- done item
- wrong module
- invalid date/time
- overlapping proposal when overlap is disallowed
- generated category/project ID that does not exist
