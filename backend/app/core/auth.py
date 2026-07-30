from __future__ import annotations

import hashlib
import secrets
from dataclasses import dataclass
from datetime import datetime, timedelta, timezone

from fastapi import Depends, HTTPException, Request, status
from argon2 import PasswordHasher
from argon2.exceptions import VerifyMismatchError
from sqlalchemy import delete, select
from sqlalchemy.orm import Session

from .config import get_settings
from .database import get_db
from ..models import AuthSession, LoginAttempt, UploadLinkAttempt, User

settings = get_settings()
password_hash = PasswordHasher()


@dataclass
class AuthContext:
    user: User
    session: AuthSession


def hash_token(token: str) -> str:
    return hashlib.sha256(token.encode("utf-8")).hexdigest()


def client_ip(request: Request) -> str:
    # Uvicorn only rewrites request.client from forwarding headers sent by
    # PROXY_TRUSTED_IPS. Reading those headers directly here would let any
    # untrusted caller spoof a new address and bypass login rate limiting.
    return (request.client.host if request.client else "unknown")[:64]


def verify_password(plain: str, hashed: str) -> bool:
    try:
        return password_hash.verify(hashed, plain)
    except VerifyMismatchError:
        return False


def make_password_hash(plain: str) -> str:
    return password_hash.hash(plain)


def login_is_rate_limited(db: Session, ip_address: str) -> bool:
    cutoff = datetime.now(timezone.utc).replace(tzinfo=None) - timedelta(minutes=15)
    attempts = db.scalars(
        select(LoginAttempt).where(
            LoginAttempt.ip_address == ip_address,
            LoginAttempt.attempted_at >= cutoff,
            LoginAttempt.successful.is_(False),
        )
    ).all()
    return len(attempts) >= 5


def record_login_attempt(db: Session, ip_address: str, successful: bool) -> None:
    if successful:
        db.execute(
            delete(LoginAttempt).where(
                LoginAttempt.ip_address == ip_address,
                LoginAttempt.successful.is_(False),
            )
        )
    else:
        db.add(LoginAttempt(ip_address=ip_address, successful=False))
    cutoff = datetime.now(timezone.utc).replace(tzinfo=None) - timedelta(days=2)
    db.execute(delete(LoginAttempt).where(LoginAttempt.attempted_at < cutoff))
    db.commit()


def upload_link_is_rate_limited(db: Session, ip_address: str) -> bool:
    """Same technique as login_is_rate_limited, but scoped to its own table
    (UploadLinkAttempt) so this route's budget never shares/collides with
    login rate limiting."""
    cutoff = datetime.now(timezone.utc).replace(tzinfo=None) - timedelta(minutes=15)
    attempts = db.scalars(
        select(UploadLinkAttempt).where(
            UploadLinkAttempt.ip_address == ip_address,
            UploadLinkAttempt.attempted_at >= cutoff,
        )
    ).all()
    return len(attempts) >= 10


def record_upload_link_attempt(db: Session, ip_address: str) -> None:
    db.add(UploadLinkAttempt(ip_address=ip_address))
    cutoff = datetime.now(timezone.utc).replace(tzinfo=None) - timedelta(days=2)
    db.execute(delete(UploadLinkAttempt).where(UploadLinkAttempt.attempted_at < cutoff))
    db.commit()


def create_session(db: Session, user: User, request: Request) -> tuple[str, AuthSession]:
    raw_token = secrets.token_urlsafe(48)
    session = AuthSession(
        token_hash=hash_token(raw_token),
        user_id=user.id,
        csrf_token=secrets.token_urlsafe(32),
        expires_at=datetime.now(timezone.utc).replace(tzinfo=None) + timedelta(days=settings.session_days),
        user_agent=request.headers.get("user-agent", "")[:1000],
    )
    db.add(session)
    db.commit()
    db.refresh(session)
    return raw_token, session


def destroy_session(db: Session, raw_token: str | None) -> None:
    if not raw_token:
        return
    session = db.get(AuthSession, hash_token(raw_token))
    if session:
        db.delete(session)
        db.commit()


def get_auth_context(
    request: Request,
    db: Session = Depends(get_db),
) -> AuthContext:
    raw_token = request.cookies.get(settings.cookie_name)
    if not raw_token:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Login diperlukan")

    session = db.get(AuthSession, hash_token(raw_token))
    if not session or session.expires_at <= datetime.now(timezone.utc).replace(tzinfo=None):
        if session:
            db.delete(session)
            db.commit()
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Sesi tidak valid")

    user = db.get(User, session.user_id)
    if not user or not user.is_active:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Akun tidak aktif")

    session.last_seen_at = datetime.now(timezone.utc).replace(tzinfo=None)
    db.commit()
    return AuthContext(user=user, session=session)


def require_csrf(
    request: Request,
    auth: AuthContext = Depends(get_auth_context),
) -> AuthContext:
    supplied = request.headers.get("x-csrf-token")
    if not supplied or not secrets.compare_digest(supplied, auth.session.csrf_token):
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="CSRF token tidak valid")
    return auth
