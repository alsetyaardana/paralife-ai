from __future__ import annotations

from datetime import date, datetime, timedelta, timezone
from zoneinfo import ZoneInfo
from zoneinfo._common import ZoneInfoNotFoundError

from .config import get_settings


def utcnow() -> datetime:
    """Return current UTC time as a naive datetime for SQLite storage."""
    return datetime.now(timezone.utc).replace(tzinfo=None)


def business_timezone() -> ZoneInfo:
    name = get_settings().timezone
    try:
        return ZoneInfo(name)
    except ZoneInfoNotFoundError:
        if name == "Asia/Jakarta":
            return timezone(timedelta(hours=7), name="Asia/Jakarta")
        raise


def business_today(now: datetime | None = None) -> date:
    moment = now or datetime.now(timezone.utc)
    if moment.tzinfo is None:
        moment = moment.replace(tzinfo=timezone.utc)
    return moment.astimezone(business_timezone()).date()


def parse_business_date(value: str | None) -> date:
    if not value:
        return business_today()
    try:
        return date.fromisoformat(value)
    except ValueError as error:
        raise ValueError("Tanggal harus YYYY-MM-DD") from error
