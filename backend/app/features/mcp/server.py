from __future__ import annotations

import json
import secrets
import time
import uuid
from urllib.parse import urlparse

from fastapi import FastAPI
from pydantic import ValidationError
from starlette.requests import Request
from starlette.responses import JSONResponse
from starlette.routing import Route

from fastmcp import FastMCP
from fastmcp.exceptions import ToolError
from fastmcp.server.middleware import CallNext, Middleware, MiddlewareContext
from mcp import types as mcp_types
from mcp.shared.auth import OAuthClientInformationFull, OAuthClientMetadata

from ...core.config import get_settings
from ...core.database import SessionLocal
from ...models import AISettings
from . import tools
from .oauth_provider import ParalifeOAuthProvider

settings = get_settings()

# RFC 8414 (Authorization Server Metadata) / RFC 9728 (Protected Resource
# Metadata) both require a real, absolute, externally-reachable issuer/
# resource URL — see Settings.public_base_url (PUBLIC_BASE_URL env var).
# http://127.0.0.1 or http://localhost are allowed for local testing only;
# production must set this to the real https domain.
_ISSUER_URL = settings.public_base_url.rstrip("/")
_CONSENT_URL = f"{_ISSUER_URL}/oauth/consent"
_HOST_HEADER = urlparse(_ISSUER_URL).netloc

oauth_provider = ParalifeOAuthProvider(
    base_url=_ISSUER_URL,
    # resource_base_url must NOT already include "/mcp" — fastmcp appends the
    # mcp_path itself (via set_mcp_path()) to compute the final resource URL;
    # passing the full ".../mcp" here doubled it into ".../mcp/mcp".
    resource_base_url=_ISSUER_URL,
    consent_url=_CONSENT_URL,
)

mcp_server = FastMCP(
    "paralife",
    instructions=(
        "Tools for Paralife, a personal work/life OS. Workspace items are for professional/work "
        "context; Ardspace items are for personal life context. Projects contain tasks; activities "
        "are one-off items (meetings, admin, non-project work) not tied to a project. Workspace "
        "projects/activities require a category_id from list_categories — pick the closest match, "
        "or ask the user if none fits well."
    ),
    # Full RFC-compliant OAuth 2.1 authorization-code + PKCE flow ("user"
    # auth mode — the MCP client redirects the owner's browser to Paralife's
    # own login + consent screen) is provided by oauth_provider. It also
    # accepts a manually-generated long-lived token from Settings > MCP
    # Access ("bearer token" / simple API-key mode) via the same
    # load_access_token() check — both modes validate against the same /mcp
    # resource endpoint.
    auth=oauth_provider,
)

_mcp_asgi_app = mcp_server.http_app(
    path="/mcp",
    transport="streamable-http",
    allowed_hosts=[_HOST_HEADER, "127.0.0.1", "localhost"],
    allowed_origins=[_ISSUER_URL, "http://127.0.0.1:*", "http://localhost:*"],
)
# Since auth=oauth_provider was passed to FastMCP() above, _mcp_asgi_app.routes
# already bundles the OAuth routes (get_routes()) and the /mcp endpoint
# together — no need to add oauth_provider.get_routes() separately (that
# would just duplicate them). get_well_known_routes() is still added
# separately in mount_mcp(): it's the one piece fastmcp's own docs call out
# as needing to live outside whatever prefix the MCP app is mounted under,
# for RFC 8414 path-aware discovery.
mcp_asgi_app = _mcp_asgi_app
mcp_lifespan = _mcp_asgi_app.lifespan

def _disabled_tool_names() -> set[str]:
    """Read AISettings.disabled_mcp_tools fresh from the DB. Cheap single-row
    SQLite lookup by primary key — safe to call on every sync tick. Any DB/
    parse issue fails open (treats nothing as disabled) rather than breaking
    tool listing/calling."""
    try:
        with SessionLocal() as db:
            row = db.get(AISettings, 1)
            if row is None or not row.disabled_mcp_tools:
                return set()
            parsed = json.loads(row.disabled_mcp_tools)
            return {str(name) for name in parsed} if isinstance(parsed, list) else set()
    except Exception:
        return set()


# All tools are always registered with FastMCP at startup; whether a given
# tool is actually usable is decided dynamically per-request (see
# _ToolAvailabilityMiddleware below) by toggling FastMCP's own visibility
# transforms — this is what lets Settings > MCP Tools take effect without a
# backend restart.
for _fn in tools.MCP_TOOL_FUNCTIONS:
    mcp_server.add_tool(_fn)

# In-process cache of the disabled-tool set actually applied to mcp_server's
# visibility transforms, plus the monotonic time it was last refreshed from
# the DB. Re-querying the DB on literally every list_tools/call_tool request
# would be wasteful; instead we re-check at most once per _CACHE_TTL_SECONDS,
# and the settings PUT handler calls invalidate_disabled_tools_cache() to
# force an immediate re-check right after a save, so "toggle in Settings"
# takes effect within one cache tick (a couple seconds at most), not after an
# unbounded window and never requiring a restart.
_CACHE_TTL_SECONDS = 3.0
_last_applied_disabled: set[str] = set()
_cache_ts = 0.0


def _apply_disabled_tools(*, force: bool = False) -> set[str]:
    """Sync mcp_server's tool visibility with AISettings.disabled_mcp_tools.
    Only touches FastMCP's visibility transforms (calls .enable()/.disable())
    when the disabled set actually changed, since each call appends a new
    transform — calling it unconditionally on every request would grow that
    list forever. Returns the currently-applied disabled set."""
    global _cache_ts
    now = time.monotonic()
    if not force and (now - _cache_ts) < _CACHE_TTL_SECONDS:
        return _last_applied_disabled
    _cache_ts = now

    current = _disabled_tool_names()
    if current == _last_applied_disabled:
        return _last_applied_disabled

    to_enable = _last_applied_disabled - current
    to_disable = current - _last_applied_disabled
    if to_enable:
        mcp_server.enable(names=to_enable, components={"tool"})
    if to_disable:
        mcp_server.disable(names=to_disable, components={"tool"})

    _last_applied_disabled.clear()
    _last_applied_disabled.update(current)
    return _last_applied_disabled


def invalidate_disabled_tools_cache() -> None:
    """Call right after AISettings.disabled_mcp_tools is saved (see
    features/ai/router.py's PUT /api/ai/settings) so the next MCP list/call
    request re-reads the DB immediately instead of waiting out the cache TTL."""
    _apply_disabled_tools(force=True)


class _ToolAvailabilityMiddleware(Middleware):
    """Keeps FastMCP's tool visibility in sync with AISettings.disabled_mcp_tools
    on every list_tools/call_tool request (subject to the short cache above),
    so a Settings toggle takes effect without a backend restart:
    - list_tools: disabled tools are simply excluded (FastMCP's own filtering,
      driven by the visibility transforms we apply).
    - call_tool: if the requested tool is currently disabled, reject with a
      clear error instead of either running it or falling through to FastMCP's
      generic "Unknown tool" NotFoundError.
    """

    async def on_list_tools(
        self,
        context: MiddlewareContext[mcp_types.ListToolsRequest],
        call_next: CallNext[mcp_types.ListToolsRequest, object],
    ) -> object:
        _apply_disabled_tools()
        return await call_next(context)

    async def on_call_tool(
        self,
        context: MiddlewareContext[mcp_types.CallToolRequestParams],
        call_next: CallNext[mcp_types.CallToolRequestParams, object],
    ) -> object:
        disabled = _apply_disabled_tools()
        tool_name = context.message.name
        if tool_name in disabled:
            raise ToolError(f"Tool '{tool_name}' is currently disabled in Settings.")
        return await call_next(context)


mcp_server.add_middleware(_ToolAvailabilityMiddleware())
# Apply once at import time too, so the very first request after a fresh
# backend start already reflects whatever was saved in Settings (not just
# "after the first cache tick").
_apply_disabled_tools(force=True)


async def _register_client_public_by_default(request: Request) -> JSONResponse:
    """fastmcp's get_routes() still delegates POST /register to the mcp SDK's
    own RegistrationHandler, which hardcodes: 'If auth method is None, default
    to client_secret_post' — forcing every client that doesn't explicitly ask
    for a secret into a confidential-client flow anyway. Real native/desktop
    MCP clients (Claude among them) commonly omit token_endpoint_auth_method
    expecting a public, PKCE-only client, and never send a client_secret at
    /token — which then fails ClientAuthenticator's "Client secret is
    required" check. Default to "none" instead; an explicit request for a
    confidential method is still honored. Registered ahead of the SDK's own
    /register route in mount_mcp() so it takes precedence."""
    try:
        body = await request.json()
        client_metadata = OAuthClientMetadata.model_validate(body)
    except (ValidationError, ValueError) as exc:
        return JSONResponse({"error": "invalid_client_metadata", "error_description": str(exc)}, status_code=400)

    if client_metadata.token_endpoint_auth_method is None:
        client_metadata.token_endpoint_auth_method = "none"

    if not {"authorization_code", "refresh_token"}.issubset(set(client_metadata.grant_types)):
        return JSONResponse(
            {"error": "invalid_client_metadata", "error_description": "grant_types must include authorization_code and refresh_token"},
            status_code=400,
        )
    if "code" not in client_metadata.response_types:
        return JSONResponse(
            {"error": "invalid_client_metadata", "error_description": "response_types must include 'code'"},
            status_code=400,
        )

    client_secret = secrets.token_hex(32) if client_metadata.token_endpoint_auth_method != "none" else None
    client_info = OAuthClientInformationFull(
        client_id=str(uuid.uuid4()),
        client_id_issued_at=int(time.time()),
        client_secret=client_secret,
        redirect_uris=client_metadata.redirect_uris,
        token_endpoint_auth_method=client_metadata.token_endpoint_auth_method,
        grant_types=client_metadata.grant_types,
        response_types=client_metadata.response_types,
        client_name=client_metadata.client_name,
        scope=client_metadata.scope or "full",
    )
    await oauth_provider.register_client(client_info)
    return JSONResponse(client_info.model_dump(mode="json", exclude_none=True), status_code=201)


def mount_mcp(app: FastAPI) -> None:
    """Splice the MCP tool endpoint, OAuth routes, and well-known metadata
    routes directly into the main app's route table (not app.mount()) —
    RFC 8414/9728 well-known paths are root-level absolute paths, not
    relative to wherever the app happens to be mounted, so a prefix-mount
    would nest them incorrectly (e.g. "/mcp/.well-known/...").

    Splicing raw routes doesn't carry over an app's own middleware stack
    (Starlette middleware is applied at the app level, not per-route) — the
    /mcp route's own auth check only *reads* request.auth/request.user;
    oauth_provider.get_middleware() (AuthenticationMiddleware +
    AuthContextMiddleware) is what actually populates them from the
    Authorization header, so it's added directly to the main app instead."""
    app.router.routes.insert(0, Route("/register", endpoint=_register_client_public_by_default, methods=["POST"]))
    app.router.routes.extend(oauth_provider.get_well_known_routes(mcp_path="/mcp"))
    app.router.routes.extend(_mcp_asgi_app.routes)
    # get_middleware() returns [AuthenticationMiddleware, AuthContextMiddleware]
    # in the order they must RUN (Authentication populates request.auth from
    # the header first; AuthContext then copies it into a contextvar) — since
    # app.user_middleware.insert(0, ...) makes the LAST-inserted entry the
    # outermost/first-to-run layer, insert in reverse to preserve that order.
    for middleware in reversed(oauth_provider.get_middleware()):
        app.user_middleware.insert(0, middleware)
