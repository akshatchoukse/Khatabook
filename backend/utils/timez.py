"""Business dates are Asia/Kolkata calendar days; storage is UTC."""
from datetime import date, datetime, time, timedelta, timezone
from zoneinfo import ZoneInfo

IST = ZoneInfo("Asia/Kolkata")


def today_ist() -> date:
    return datetime.now(IST).date()


def ist_day_start(d: date) -> datetime:
    return datetime.combine(d, time.min, tzinfo=IST).astimezone(timezone.utc)


def ist_day_end(d: date) -> datetime:
    """Exclusive end: start of the next IST day."""
    return ist_day_start(d + timedelta(days=1))


def to_ist_date(dt: datetime) -> date:
    if dt.tzinfo is None:
        dt = dt.replace(tzinfo=timezone.utc)
    return dt.astimezone(IST).date()
