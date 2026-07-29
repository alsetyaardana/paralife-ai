from __future__ import annotations

import html
import secrets
import time
from datetime import datetime, timezone
from urllib.parse import quote

from fastapi import APIRouter, Depends, HTTPException, Request
from fastapi.responses import HTMLResponse, RedirectResponse
from pydantic import BaseModel, Field
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from ...core.auth import AuthContext, get_auth_context, require_csrf
from ...core.database import get_db
from ...core.helpers import current_auth_or_none, dt
from ...models import (
    McpToken,
    OAuthAccessToken,
    OAuthAuthCode,
    OAuthClient,
    OAuthPendingAuthorization,
    OAuthRefreshToken,
)
from . import tools as mcp_tools
from .auth import generate_mcp_token
from .oauth_provider import AUTH_CODE_TTL_SECONDS, construct_redirect_uri

router = APIRouter(tags=["mcp"])


@router.get("/api/mcp/tools")
def list_available_mcp_tools(_auth: AuthContext = Depends(get_auth_context)):
    """Every known MCP tool (name + short description), for the Settings
    "Kelola MCP Tools" popup. Enable/disable state itself lives on AISettings
    (see GET/PUT /api/ai/settings's disabled_mcp_tools), not here — this is
    just the fixed catalog of what exists to toggle."""
    return {"tools": mcp_tools.list_mcp_tools()}


def _redirect_via_meta_refresh(url: str) -> HTMLResponse:
    """Cross-origin redirect out of a POST /oauth/consent form submission.

    A plain RedirectResponse here gets silently swallowed by Chrome: this
    app's own CSP sends 'form-action self' (deliberately strict for every
    other form in the app — login, settings, etc. should never redirect
    off-site), and CSP3's form-action directive restricts not just the form's
    immediate submission target but the *final* destination reached after
    any redirect that submission triggers. Since the whole point of the OAuth
    consent step is to hand control back to an external client's redirect_uri
    (Claude, or whichever MCP client), that's exactly what form-action 'self'
    blocks — server logs show the 302 succeeding every time, but the browser
    never navigates. A meta-refresh is not a form submission, so form-action
    doesn't apply to it; this keeps the site-wide CSP unweakened everywhere
    else instead of loosening form-action globally."""
    escaped_url = html.escape(url, quote=True)
    return HTMLResponse(f"""
<!doctype html>
<html lang="id"><head><meta charset="utf-8">
<meta http-equiv="refresh" content="0;url={escaped_url}">
<title>Mengalihkan…</title></head>
<body style="font-family: system-ui, sans-serif; max-width: 440px; margin: 80px auto;">
  <p>Mengalihkan kembali... Jika tidak otomatis pindah, <a href="{escaped_url}">klik di sini</a>.</p>
</body></html>
""", headers={"Cache-Control": "no-store"})


class McpTokenCreateIn(BaseModel):
    label: str = Field(default="MCP Client", max_length=120)


def _serialize(token: McpToken) -> dict:
    return {
        "id": token.id,
        "label": token.label,
        "created_at": dt(token.created_at),
        "last_used_at": dt(token.last_used_at),
        "revoked": token.revoked_at is not None,
    }


@router.get("/api/mcp/tokens")
def list_mcp_tokens(_auth: AuthContext = Depends(get_auth_context), db: Session = Depends(get_db)):
    # Revoked tokens are permanently excluded here (not just hidden client-side)
    # — a dead token adds nothing actionable to this list and just becomes
    # noise over time. The row itself is kept in the DB (audit trail), just
    # never returned to this endpoint.
    tokens = db.scalars(
        select(McpToken).where(McpToken.revoked_at.is_(None)).order_by(McpToken.created_at.desc())
    ).all()
    return {"tokens": [_serialize(t) for t in tokens]}


def _serialize_oauth_client(client: OAuthClient, connected_at, last_active_at: object) -> dict:
    return {
        "client_id": client.client_id,
        "client_name": client.client_name,
        "connected_at": dt(connected_at) if connected_at else None,
        "last_active_at": dt(last_active_at) if last_active_at else None,
    }


@router.get("/api/mcp/oauth-clients")
def list_oauth_clients(_auth: AuthContext = Depends(get_auth_context), db: Session = Depends(get_db)):
    """MCP clients that connected via the OAuth ('user') flow — e.g. Claude's
    dynamic-client-registration + PKCE dance — as opposed to a manually
    generated bearer token (see /api/mcp/tokens above). A client only shows
    up here once it actually holds a live (unexpired) access token; a client
    that merely registered but never completed consent isn't "connected" in
    any user-meaningful sense, so it's left out rather than adding noise."""
    now = time.time()
    rows = (
        db.query(
            OAuthClient,
            func.min(OAuthAccessToken.created_at),
            func.max(OAuthAccessToken.created_at),
        )
        .join(OAuthAccessToken, OAuthAccessToken.client_id == OAuthClient.client_id)
        .filter(OAuthAccessToken.expires_at > now)
        .group_by(OAuthClient.client_id)
        .order_by(func.max(OAuthAccessToken.created_at).desc())
        .all()
    )
    return {"clients": [_serialize_oauth_client(client, connected_at, last_active_at) for client, connected_at, last_active_at in rows]}


@router.delete("/api/mcp/oauth-clients/{client_id}")
def disconnect_oauth_client(client_id: str, _auth: AuthContext = Depends(require_csrf), db: Session = Depends(get_db)):
    """Revoke every access/refresh token for this client — the effective
    "Disconnect" action for an OAuth-connected MCP client. The client
    registration itself is left in place (RFC 7591 registrations aren't
    normally deleted), so a reconnect just goes through consent again rather
    than dynamic registration again."""
    db.query(OAuthAccessToken).filter(OAuthAccessToken.client_id == client_id).delete()
    db.query(OAuthRefreshToken).filter(OAuthRefreshToken.client_id == client_id).delete()
    db.commit()
    return {"ok": True}


@router.post("/api/mcp/tokens")
def create_mcp_token(payload: McpTokenCreateIn, _auth: AuthContext = Depends(require_csrf), db: Session = Depends(get_db)):
    row, raw_token = generate_mcp_token(db, payload.label)
    return {**_serialize(row), "token": raw_token}


@router.delete("/api/mcp/tokens/{token_id}")
def revoke_mcp_token(token_id: int, _auth: AuthContext = Depends(require_csrf), db: Session = Depends(get_db)):
    row = db.get(McpToken, token_id)
    if not row:
        raise HTTPException(404, "Token tidak ditemukan")
    if row.revoked_at is None:
        row.revoked_at = datetime.now(timezone.utc).replace(tzinfo=None)
        db.commit()
    return {"ok": True}


# ── OAuth consent screen ("user" auth mode) ──────────────────────────────
# The MCP SDK's own /authorize route calls ParalifeOAuthProvider.authorize(),
# which stores the pending request and redirects here. This is deliberately a
# plain server-rendered page (not part of the React SPA) reusing Paralife's
# existing session-cookie login — the same login the web app already uses is
# what answers "who is granting this consent".

@router.get("/oauth/consent", include_in_schema=False)
def oauth_consent_page(request: Request, request_id: str, db: Session = Depends(get_db)):
    auth = current_auth_or_none(request, db)
    if not auth:
        next_path = f"/oauth/consent?request_id={quote(request_id, safe='')}"
        return RedirectResponse(f"/login?next={quote(next_path, safe='')}", status_code=303)

    pending = db.get(OAuthPendingAuthorization, request_id)
    if not pending:
        return HTMLResponse("<p>Permintaan otorisasi tidak ditemukan atau sudah kedaluwarsa.</p>", status_code=404)

    client = db.get(OAuthClient, pending.client_id)
    client_name = (client.client_name if client else None) or pending.client_id

    return HTMLResponse(f"""
<!doctype html>
<html lang="id"><head><meta charset="utf-8"><title>Izinkan Akses — Paralife</title></head>
<body style="font-family: system-ui, sans-serif; max-width: 440px; margin: 80px auto; color: #1a1a1a;">
  <h2>Izinkan akses ke Paralife?</h2>
  <p><b>{client_name}</b> meminta akses ke data Workspace dan Ardspace kamu di Paralife
  (login sebagai <b>{auth.user.username}</b>).</p>
  <form method="post" action="/oauth/consent">
    <input type="hidden" name="request_id" value="{request_id}" />
    <input type="hidden" name="csrf_token" value="{auth.session.csrf_token}" />
    <button type="submit" name="decision" value="approve" style="padding: 10px 20px; margin-right: 8px;">Izinkan</button>
    <button type="submit" name="decision" value="deny" style="padding: 10px 20px;">Tolak</button>
  </form>
</body></html>
""")


@router.post("/oauth/consent", include_in_schema=False)
async def oauth_consent_submit(request: Request, db: Session = Depends(get_db)):
    auth = current_auth_or_none(request, db)
    if not auth:
        raise HTTPException(401, "Login diperlukan")

    form = await request.form()
    request_id = str(form.get("request_id") or "")
    csrf_token = str(form.get("csrf_token") or "")
    decision = str(form.get("decision") or "")

    if not csrf_token or not secrets.compare_digest(csrf_token, auth.session.csrf_token):
        raise HTTPException(403, "CSRF token tidak valid")

    pending = db.get(OAuthPendingAuthorization, request_id)
    if not pending:
        return HTMLResponse("<p>Permintaan otorisasi tidak ditemukan atau sudah kedaluwarsa.</p>", status_code=404)

    db.delete(pending)
    db.commit()

    if decision != "approve":
        redirect_url = construct_redirect_uri(pending.redirect_uri, error="access_denied", state=pending.state)
        return _redirect_via_meta_refresh(redirect_url)

    code = secrets.token_urlsafe(32)
    db.add(
        OAuthAuthCode(
            code=code,
            client_id=pending.client_id,
            scopes=pending.scopes,
            code_challenge=pending.code_challenge,
            redirect_uri=pending.redirect_uri,
            redirect_uri_provided_explicitly=pending.redirect_uri_provided_explicitly,
            resource=pending.resource,
            subject=str(auth.user.id),
            expires_at=time.time() + AUTH_CODE_TTL_SECONDS,
        )
    )
    db.commit()

    redirect_url = construct_redirect_uri(pending.redirect_uri, code=code, state=pending.state)
    return _redirect_via_meta_refresh(redirect_url)
