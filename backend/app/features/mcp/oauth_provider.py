from __future__ import annotations

import json
import secrets
import time
from datetime import datetime, timezone

from pydantic import AnyUrl

from fastmcp.server.auth.auth import OAuthProvider
from mcp.server.auth.provider import (
    AccessToken,
    AuthorizationCode,
    AuthorizationParams,
    RefreshToken,
    construct_redirect_uri,
)
from mcp.server.auth.settings import ClientRegistrationOptions, RevocationOptions
from mcp.shared.auth import OAuthClientInformationFull, OAuthToken

from ...core.auth import hash_token
from ...core.database import SessionLocal
from ...models import (
    McpToken,
    OAuthAccessToken,
    OAuthAuthCode,
    OAuthClient,
    OAuthPendingAuthorization,
    OAuthRefreshToken,
)

ACCESS_TOKEN_TTL_SECONDS = 60 * 60 * 24 * 30  # 30 days — single-owner personal app, long-lived is fine
AUTH_CODE_TTL_SECONDS = 300


class ParalifeOAuthProvider(OAuthProvider):
    """RFC 6749 (+ PKCE, RFC 7636) authorization-code flow, RFC 7591 dynamic
    client registration, backed by Paralife's own SQLite tables and its
    existing session-cookie login for the actual "who are you" step (see the
    /oauth/consent route in router.py, which is where a real user identity
    enters this flow — this provider only stores/validates OAuth artifacts).

    Built on fastmcp's OAuthProvider (not the bare mcp SDK's
    OAuthAuthorizationServerProvider) to match the same library ardrag uses,
    and because it exposes get_routes()/get_well_known_routes()/
    get_middleware() as purpose-built integration points for mounting into an
    existing FastAPI app — the official mcp SDK's monolithic
    streamable_http_app() required several manual workarounds (route
    splicing, hand-added middleware, a custom TransportSecuritySettings) to
    achieve the same thing. fastmcp's OAuthProvider is itself still built on
    the same underlying mcp.server.auth primitives, so the abstract methods
    below are unchanged from the original implementation.

    load_access_token() also accepts a manually-generated McpToken (Settings >
    MCP Access) — the "simple bearer token" mode — so both auth modes work
    against the same /mcp resource endpoint."""

    def __init__(self, base_url: str, resource_base_url: str, consent_url: str) -> None:
        super().__init__(
            base_url=base_url,
            resource_base_url=resource_base_url,
            client_registration_options=ClientRegistrationOptions(enabled=True, valid_scopes=["full"], default_scopes=["full"]),
            revocation_options=RevocationOptions(enabled=True),
            required_scopes=["full"],
        )
        self.consent_url = consent_url

    async def verify_token(self, token: str) -> AccessToken | None:
        """Required by fastmcp's TokenVerifier protocol (distinct from the
        mcp SDK's own auto-derived ProviderTokenVerifier) — same check as
        load_access_token, just exposed under the name fastmcp's
        AuthenticationMiddleware calls."""
        return await self.load_access_token(token)

    async def get_client(self, client_id: str) -> OAuthClientInformationFull | None:
        with SessionLocal() as db:
            row = db.get(OAuthClient, client_id)
            if not row:
                return None
            return OAuthClientInformationFull(
                client_id=row.client_id,
                client_secret=row.client_secret,
                client_name=row.client_name,
                redirect_uris=[AnyUrl(u) for u in json.loads(row.redirect_uris)],
                grant_types=json.loads(row.grant_types),
                token_endpoint_auth_method=row.token_endpoint_auth_method,
                scope=row.scope,
            )

    async def register_client(self, client_info: OAuthClientInformationFull) -> None:
        with SessionLocal() as db:
            db.add(
                OAuthClient(
                    client_id=client_info.client_id,
                    client_secret=client_info.client_secret,
                    client_name=client_info.client_name or "MCP Client",
                    redirect_uris=json.dumps([str(u) for u in (client_info.redirect_uris or [])]),
                    grant_types=json.dumps(client_info.grant_types),
                    token_endpoint_auth_method=client_info.token_endpoint_auth_method or "none",
                    scope=client_info.scope,
                )
            )
            db.commit()

    async def authorize(self, client: OAuthClientInformationFull, params: AuthorizationParams) -> str:
        request_id = secrets.token_urlsafe(24)
        with SessionLocal() as db:
            db.add(
                OAuthPendingAuthorization(
                    request_id=request_id,
                    client_id=client.client_id,
                    scopes=json.dumps(params.scopes or []),
                    code_challenge=params.code_challenge,
                    redirect_uri=str(params.redirect_uri),
                    redirect_uri_provided_explicitly=params.redirect_uri_provided_explicitly,
                    resource=params.resource,
                    state=params.state,
                )
            )
            db.commit()
        return f"{self.consent_url}?request_id={request_id}"

    async def load_authorization_code(
        self, client: OAuthClientInformationFull, authorization_code: str
    ) -> AuthorizationCode | None:
        with SessionLocal() as db:
            row = db.get(OAuthAuthCode, authorization_code)
            if not row or row.client_id != client.client_id or row.consumed or row.expires_at < time.time():
                return None
            return AuthorizationCode(
                code=row.code,
                scopes=json.loads(row.scopes),
                expires_at=row.expires_at,
                client_id=row.client_id,
                code_challenge=row.code_challenge,
                redirect_uri=AnyUrl(row.redirect_uri),
                redirect_uri_provided_explicitly=row.redirect_uri_provided_explicitly,
                resource=row.resource,
            )

    async def exchange_authorization_code(
        self, client: OAuthClientInformationFull, authorization_code: AuthorizationCode
    ) -> OAuthToken:
        with SessionLocal() as db:
            row = db.get(OAuthAuthCode, authorization_code.code)
            if not row or row.consumed:
                raise ValueError("Kode otorisasi sudah dipakai atau tidak valid")
            row.consumed = True
            subject = row.subject
            scopes = json.loads(row.scopes)
            access_raw = secrets.token_urlsafe(32)
            refresh_raw = secrets.token_urlsafe(32)
            expires_at = int(time.time()) + ACCESS_TOKEN_TTL_SECONDS
            db.add(OAuthAccessToken(token_hash=hash_token(access_raw), client_id=client.client_id, scopes=json.dumps(scopes), subject=subject, expires_at=expires_at))
            db.add(OAuthRefreshToken(token_hash=hash_token(refresh_raw), client_id=client.client_id, scopes=json.dumps(scopes), subject=subject))
            db.commit()
        return OAuthToken(access_token=access_raw, token_type="Bearer", expires_in=ACCESS_TOKEN_TTL_SECONDS, scope=" ".join(scopes) or None, refresh_token=refresh_raw)

    async def load_refresh_token(self, client: OAuthClientInformationFull, refresh_token: str) -> RefreshToken | None:
        with SessionLocal() as db:
            row = db.query(OAuthRefreshToken).filter(OAuthRefreshToken.token_hash == hash_token(refresh_token)).first()
            if not row or row.revoked or row.client_id != client.client_id:
                return None
            return RefreshToken(token=refresh_token, client_id=row.client_id, scopes=json.loads(row.scopes), expires_at=None)

    async def exchange_refresh_token(
        self, client: OAuthClientInformationFull, refresh_token: RefreshToken, scopes: list[str]
    ) -> OAuthToken:
        with SessionLocal() as db:
            row = db.query(OAuthRefreshToken).filter(OAuthRefreshToken.token_hash == hash_token(refresh_token.token)).first()
            if not row or row.revoked:
                raise ValueError("Refresh token tidak valid")
            row.revoked = True  # rotate — a used refresh token is single-use
            subject = row.subject
            new_scopes = scopes or json.loads(row.scopes)
            access_raw = secrets.token_urlsafe(32)
            new_refresh_raw = secrets.token_urlsafe(32)
            expires_at = int(time.time()) + ACCESS_TOKEN_TTL_SECONDS
            db.add(OAuthAccessToken(token_hash=hash_token(access_raw), client_id=client.client_id, scopes=json.dumps(new_scopes), subject=subject, expires_at=expires_at))
            db.add(OAuthRefreshToken(token_hash=hash_token(new_refresh_raw), client_id=client.client_id, scopes=json.dumps(new_scopes), subject=subject))
            db.commit()
        return OAuthToken(access_token=access_raw, token_type="Bearer", expires_in=ACCESS_TOKEN_TTL_SECONDS, scope=" ".join(new_scopes) or None, refresh_token=new_refresh_raw)

    async def load_access_token(self, token: str) -> AccessToken | None:
        token_hash = hash_token(token)
        with SessionLocal() as db:
            row = db.query(OAuthAccessToken).filter(OAuthAccessToken.token_hash == token_hash).first()
            if row:
                if row.expires_at < time.time():
                    return None
                return AccessToken(token=token, client_id=row.client_id, scopes=json.loads(row.scopes), expires_at=row.expires_at, subject=row.subject)

            # Fall back to a manually-generated Personal Access Token
            # (Settings > MCP Access) — the "simple bearer token" mode.
            pat = db.query(McpToken).filter(McpToken.token_hash == token_hash).first()
            if pat and pat.revoked_at is None:
                pat.last_used_at = datetime.now(timezone.utc).replace(tzinfo=None)
                db.commit()
                return AccessToken(token=token, client_id="paralife-pat", scopes=["full"], expires_at=None, subject="owner")
        return None

    async def revoke_token(self, token: AccessToken | RefreshToken) -> None:
        token_hash = hash_token(token.token)
        with SessionLocal() as db:
            access_row = db.query(OAuthAccessToken).filter(OAuthAccessToken.token_hash == token_hash).first()
            if access_row:
                db.delete(access_row)
            refresh_row = db.query(OAuthRefreshToken).filter(OAuthRefreshToken.token_hash == token_hash).first()
            if refresh_row:
                refresh_row.revoked = True
            pat_row = db.query(McpToken).filter(McpToken.token_hash == token_hash).first()
            if pat_row:
                pat_row.revoked_at = datetime.now(timezone.utc).replace(tzinfo=None)
            db.commit()


__all__ = ["ParalifeOAuthProvider", "construct_redirect_uri", "AUTH_CODE_TTL_SECONDS"]
