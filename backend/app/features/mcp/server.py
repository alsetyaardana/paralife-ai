from __future__ import annotations

import secrets
import time
import uuid
from urllib.parse import urlparse

from fastapi import FastAPI
from pydantic import ValidationError
from starlette.middleware.authentication import AuthenticationMiddleware
from starlette.requests import Request
from starlette.responses import JSONResponse
from starlette.routing import Route

from mcp.server.auth.middleware.auth_context import AuthContextMiddleware
from mcp.server.auth.middleware.bearer_auth import BearerAuthBackend
from mcp.server.auth.provider import ProviderTokenVerifier
from mcp.server.fastmcp import FastMCP
from mcp.server.auth.settings import AuthSettings, ClientRegistrationOptions, RevocationOptions
from mcp.server.transport_security import TransportSecuritySettings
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
_RESOURCE_URL = f"{_ISSUER_URL}/mcp"
_CONSENT_URL = f"{_ISSUER_URL}/oauth/consent"
_PARSED_BASE_URL = urlparse(_ISSUER_URL)
_HOST_HEADER = _PARSED_BASE_URL.netloc  # includes :port if PUBLIC_BASE_URL has one

# FastMCP auto-enables DNS-rebinding-protection host/origin checks, but ONLY
# with the localhost-pattern allowlist it ships with — it has no idea what
# real domain we're deployed at. Without this, every real request to /mcp is
# rejected before it does anything ("Invalid Host header: hub.alindra.my.id"
# logged by the SDK itself) even though the rest of the app works fine, since
# that check is separate from (and in addition to) Starlette's own
# TrustedHostMiddleware in main.py.
_TRANSPORT_SECURITY = TransportSecuritySettings(
    enable_dns_rebinding_protection=True,
    allowed_hosts=[_HOST_HEADER, "127.0.0.1:*", "localhost:*"],
    allowed_origins=[_ISSUER_URL, "http://127.0.0.1:*", "http://localhost:*"],
)

oauth_provider = ParalifeOAuthProvider(consent_url=_CONSENT_URL)

mcp_server = FastMCP(
    "paralife",
    # Default streamable_http_path ("/mcp") is kept as-is: its routes (and the
    # OAuth /authorize, /token, /register, /revoke, /.well-known/* routes
    # created alongside it below) are spliced directly into the main app's
    # route table in mount_mcp() — not app.mount()'d under a prefix — because
    # RFC 8414/9728 well-known metadata paths are hardcoded by the SDK as
    # root-level absolute paths (e.g. "/.well-known/oauth-authorization-server"),
    # not relative to wherever the app happens to be mounted.
    instructions=(
        "Tools for Paralife, a personal work/life OS. Workspace items are for professional/work "
        "context; Ardspace items are for personal life context. Projects contain tasks; activities "
        "are one-off items (meetings, admin, non-project work) not tied to a project. Workspace "
        "projects/activities require a category_id from list_categories — pick the closest match, "
        "or ask the user if none fits well."
    ),
    # Full RFC-compliant OAuth 2.1 authorization-code + PKCE flow ("user"
    # auth mode — the MCP client redirects the owner's browser to Paralife's
    # own login + consent screen) is provided by oauth_provider below. It also
    # accepts a manually-generated long-lived token from Settings > MCP
    # Access ("bearer token" / simple API-key mode) via the same
    # load_access_token() check — both modes validate against the same /mcp
    # resource endpoint.
    auth_server_provider=oauth_provider,
    auth=AuthSettings(
        issuer_url=_ISSUER_URL,
        resource_server_url=_RESOURCE_URL,
        client_registration_options=ClientRegistrationOptions(enabled=True, valid_scopes=["full"], default_scopes=["full"]),
        revocation_options=RevocationOptions(enabled=True),
        required_scopes=["full"],
    ),
    transport_security=_TRANSPORT_SECURITY,
)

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
):
    mcp_server.add_tool(_fn)


async def _register_client_public_by_default(request: Request) -> JSONResponse:
    """Replaces the SDK's own POST /register handler (see mount_mcp below for
    how it's shadowed). The SDK's RegistrationHandler hardcodes: 'If auth
    method is None, default to client_secret_post' — forcing every client
    that doesn't explicitly ask for a secret into a confidential-client flow
    anyway. Real native/desktop MCP clients (Claude among them) commonly omit
    token_endpoint_auth_method expecting a public, PKCE-only client, and never
    send a client_secret at /token — which then fails ClientAuthenticator's
    "Client secret is required" check. Default to "none" instead; an explicit
    request for a confidential method is still honored."""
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
    """Splice the MCP + OAuth routes directly into the main app's route
    table (not app.mount(), see the streamable_http_path comment above).
    Also triggers FastMCP's lazy session-manager creation, which main.py's
    lifespan depends on being already created when it calls
    mcp_server.session_manager.run().

    Splicing raw routes (rather than app.mount()) means the sub-app's own
    middleware stack (which normally wraps it as a single Starlette app) is
    NOT carried over automatically — Starlette middleware is applied at the
    app level, not per-route. The /mcp route's own RequireAuthMiddleware
    wrapper only *checks* request.auth/request.user; something upstream has
    to actually populate them from the Authorization header first. That's
    AuthenticationMiddleware + BearerAuthBackend below, added directly to the
    main app so it runs for every request (a request with no Authorization
    header is simply left unauthenticated by this backend and continues on
    to whatever auth *that* route actually requires — cookie+CSRF for the
    rest of the app, RequireAuthMiddleware's scope check for /mcp)."""
    # Inserted BEFORE the SDK's own routes so it matches first and shadows
    # the SDK's built-in POST /register (see _register_client_public_by_default).
    app.router.routes.insert(0, Route("/register", endpoint=_register_client_public_by_default, methods=["POST"]))
    app.router.routes.extend(mcp_server.streamable_http_app().routes)
    token_verifier = ProviderTokenVerifier(oauth_provider)
    app.add_middleware(AuthContextMiddleware)
    app.add_middleware(AuthenticationMiddleware, backend=BearerAuthBackend(token_verifier))
