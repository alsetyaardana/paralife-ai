from __future__ import annotations

import argparse
import getpass
from datetime import datetime, timezone

from sqlalchemy import select

from .core.auth import make_password_hash
from .core.database import Base, SessionLocal, engine
from .models import User


def get_password() -> str:
    first = getpass.getpass("Password baru: ")
    second = getpass.getpass("Ulangi password: ")
    if first != second:
        raise SystemExit("Password tidak sama")
    if len(first) < 10:
        raise SystemExit("Password minimal 10 karakter")
    return first


def create_admin(username: str) -> None:
    Base.metadata.create_all(bind=engine)
    with SessionLocal() as db:
        existing = db.scalar(select(User).where(User.username == username))
        if existing:
            raise SystemExit("Username sudah ada. Gunakan reset-password.")
        user = User(username=username, password_hash=make_password_hash(get_password()))
        db.add(user)
        db.commit()
        print(f"Akun {username} berhasil dibuat.")


def reset_password(username: str) -> None:
    Base.metadata.create_all(bind=engine)
    with SessionLocal() as db:
        user = db.scalar(select(User).where(User.username == username))
        if not user:
            raise SystemExit("Username tidak ditemukan")
        user.password_hash = make_password_hash(get_password())
        user.password_changed_at = datetime.now(timezone.utc)
        db.commit()
        print(f"Password {username} berhasil diganti.")


def list_users() -> None:
    Base.metadata.create_all(bind=engine)
    with SessionLocal() as db:
        for user in db.scalars(select(User).order_by(User.id)).all():
            print(user.id, user.username, "active" if user.is_active else "inactive")


def main() -> None:
    parser = argparse.ArgumentParser()
    sub = parser.add_subparsers(dest="command", required=True)
    create = sub.add_parser("create-admin")
    create.add_argument("--username", required=True)
    reset = sub.add_parser("reset-password")
    reset.add_argument("--username", required=True)
    sub.add_parser("list-users")
    args = parser.parse_args()
    if args.command == "create-admin":
        create_admin(args.username)
    elif args.command == "reset-password":
        reset_password(args.username)
    else:
        list_users()


if __name__ == "__main__":
    main()
