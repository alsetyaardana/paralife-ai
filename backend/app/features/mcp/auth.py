from __future__ import annotations

import secrets

from sqlalchemy.orm import Session

from ...core.auth import hash_token
from ...models import McpToken


def generate_mcp_token(db: Session, label: str) -> tuple[McpToken, str]:
    raw_token = secrets.token_urlsafe(32)
    row = McpToken(label=(label or "MCP Client").strip()[:120] or "MCP Client", token_hash=hash_token(raw_token))
    db.add(row)
    db.commit()
    db.refresh(row)
    return row, raw_token
