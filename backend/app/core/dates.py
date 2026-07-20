from __future__ import annotations

from datetime import date, datetime, time, timedelta, timezone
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


def business_day_bounds_utc(d: date) -> tuple[datetime, datetime]:
    """Naive-UTC (start, end) instants spanning a business-timezone calendar day, inclusive.

    Storage columns like completed_at are naive UTC (see utcnow()), while "today"/date_from/
    date_to are business-timezone (Asia/Jakarta) calendar dates. Comparing a UTC timestamp's
    raw calendar date against a business date is wrong for roughly a third of every day (the
    UTC-to-business-timezone offset window) — convert the business day's boundaries into UTC
    instants instead, and filter the UTC timestamp against those.
    """
    tz = business_timezone()
    start_local = datetime.combine(d, time.min, tzinfo=tz)
    end_local = datetime.combine(d, time.max, tzinfo=tz)
    start_utc = start_local.astimezone(timezone.utc).replace(tzinfo=None)
    end_utc = end_local.astimezone(timezone.utc).replace(tzinfo=None)
    return start_utc, end_utc
