from __future__ import annotations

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
from mcp.shared.auth import OAuthClientInformationFull, OAuthClientMetadata

from ...core.config import get_settings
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

for _fn in (
    tools.list_projects,
    tools.list_categories,
    tools.list_tasks_and_activities,
    tools.get_command_day,
    tools.list_areas,
    tools.list_routines,
    tools.search_paralife,
    tools.create_project,
    tools.create_task,
    tools.create_activity,
    tools.update_status,
    tools.update_timebox,
    tools.update_project,
    tools.delete_project,
    tools.update_task,
    tools.delete_task,
    tools.update_activity,
    tools.delete_activity,
    tools.create_note,
    tools.update_note,
    tools.delete_note,
    tools.create_routine,
    tools.update_routine,
    tools.complete_routine,
    tools.uncomplete_routine,
    tools.list_finance_accounts,
    tools.list_finance_transactions,
    tools.create_finance_transaction,
    tools.update_finance_transaction,
    tools.get_finance_summary,
):
    mcp_server.add_tool(_fn)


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
