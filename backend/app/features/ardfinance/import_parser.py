from __future__ import annotations

import re
import uuid as _uuid_mod
from datetime import date
from typing import Any


# ---------------------------------------------------------------------------
# Category normalization — M18 Step 2 Revised
#
# Two layers:
#   1. normalize_category()       → canonical label (backward compat, human-readable)
#   2. normalize_to_taxonomy_id() → stable 12-ID taxonomy (machine-readable, V3 contract)
# ---------------------------------------------------------------------------

# Raw value (lowercased) → canonical label
_CATEGORY_MAP: dict[str, str] = {
    "food":          "Food",
    "transport":     "Transport",
    "lifestyle":     "Lifestyle",
    "shopping":      "Shopping",
    "bills":         "Bills",
    "utilities":     "Bills",
    "social":        "Social",
    "others":        "Others",
    "other":         "Others",
    "gift/donation": "Gift/Donation",
    "entertainment": "Entertainment",
    "leisure":       "Leisure",
    "personal care": "Personal Care",
    "reimbursement": "Reimbursement",
    "electronics":   "Electronics",
}

# Raw value (lowercased) → stable taxonomy ID (frozen, machine-readable)
# 12 IDs: housing | bills_utilities | food_dining | transport |
#          shopping_personal | health_wellness | education_growth |
#          family_gifts_social | travel_events | work_business |
#          financial_fees | others
_TAXONOMY_MAP: dict[str, str] = {
    "food":          "food_dining",
    "food & dining": "food_dining",
    "transport":     "transport",
    "lifestyle":     "shopping_personal",   # personal lifestyle spend → shopping/personal
    "shopping":      "shopping_personal",
    "electronics":   "shopping_personal",   # consumer goods → shopping/personal
    "personal care": "health_wellness",
    "bills":         "bills_utilities",
    "utilities":     "bills_utilities",
    "social":        "family_gifts_social",
    "gift/donation": "family_gifts_social",
    "entertainment": "travel_events",
    "leisure":       "travel_events",
    "others":        "others",
    "other":         "others",
    "reimbursement": "others",              # income-only in data; catch-all if appears in expense
    "housing":       "housing",
}


def normalize_category(raw: str | None) -> str | None:
    """Return canonical category label or None if unknown."""
    if raw is None:
        return None
    return _CATEGORY_MAP.get(raw.strip().lower())


def normalize_to_taxonomy_id(raw: str | None) -> str:
    """Return frozen taxonomy ID for a raw category string.

    Always returns a non-null string — unmapped values fall back to 'others'.
    """
    if raw is None:
        return "others"
    return _TAXONOMY_MAP.get(raw.strip().lower(), "others")


def _is_valid_external_id(v: str | None) -> bool:
    """Accept standard UUID (36 chars) or legacy 27-char format YYYYMMDD-xxxx-xxxx-xxxxxxxx."""
    if not v or v == "None":
        return False
    v = v.strip()
    try:
        _uuid_mod.UUID(v)
        return True
    except ValueError:
        pass
    if len(v) == 27 and v.count("-") == 3:
        parts = v.split("-")
        if len(parts[0]) == 8 and parts[0].isdigit():
            return True
    return False


def normalize_external_id(
    raw: str | None,
    sheet: str,
    source_row: int,
) -> dict:
    """Return dict with normalized external_id, generated flag, and raw value.

    Generated IDs use the format ``legacy:<sheet>:row-<source_row>`` so they
    are deterministic, stable, and collision-free across all source rows.
    Valid existing IDs are returned unchanged.
    """
    raw_str = str(raw).strip() if raw is not None else None
    if raw_str and _is_valid_external_id(raw_str):
        return {"external_id": raw_str, "generated": False, "raw_external_id": raw_str}
    generated_id = f"legacy:{sheet}:row-{source_row}"
    return {"external_id": generated_id, "generated": True, "raw_external_id": raw_str}


def parse_rows(raw_rows: list[dict[str, Any]]) -> list[dict]:
    results = []
    for i, row in enumerate(raw_rows):
        results.append(_parse_row(i, row))
    return results


def _parse_row(index: int, row: dict[str, Any]) -> dict:
    warnings: list[str] = []
    result: dict[str, Any] = {"source_index": index, "warnings": warnings}

    # external_id: support both "uuid" and "external_id" keys
    ext_id = row.get("external_id") or row.get("uuid")
    result["external_id"] = str(ext_id).strip() if ext_id else None

    # transaction_date: support "transaction_date" and "date" keys
    raw_date = row.get("transaction_date") or row.get("date")
    parsed_date = _parse_date(raw_date)
    if parsed_date is None and raw_date is not None:
        warnings.append(f"Format tanggal tidak dikenali: {raw_date!r}")
    result["transaction_date"] = parsed_date

    # direction: support "direction" and "type"
    raw_dir = row.get("direction") or row.get("type", "")
    direction = _parse_direction(str(raw_dir).strip())
    if direction is None:
        result["error"] = f"direction/type tidak valid: {raw_dir!r}"
        return result
    result["direction"] = direction

    # amount
    raw_amount = row.get("amount")
    amount = _parse_amount(raw_amount)
    if amount is None or amount <= 0:
        result["error"] = f"amount tidak valid: {raw_amount!r}"
        return result
    result["amount"] = amount

    # description
    result["description"] = str(row.get("description") or row.get("note") or "").strip()

    # category_name
    result["category_name"] = str(row.get("category") or row.get("category_name") or "").strip() or None

    # purpose + proposed_status from flow_type
    flow_type = str(row.get("flow_type") or "").strip().upper()
    is_cashflow = flow_type == "CASHFLOW"
    result["is_cashflow"] = is_cashflow

    if row.get("purpose"):
        result["purpose"] = str(row["purpose"]).strip()
        result["proposed_status"] = str(row.get("status") or "settled").strip()
    elif flow_type == "REAL":
        result["purpose"] = "personal"
        result["proposed_status"] = "settled"
    elif flow_type == "CASHFLOW":
        result["purpose"] = "reimbursable"
        result["proposed_status"] = "pending"
        warnings.append("CASHFLOW: wajib direview oleh owner sebelum dikonfirmasi")
    else:
        result["purpose"] = "personal"
        result["proposed_status"] = str(row.get("status") or "settled").strip()

    if parsed_date is None:
        result["error"] = "transaction_date tidak valid"
        return result

    return result


def _parse_date(value: Any) -> date | None:
    if value is None:
        return None
    s = str(value).strip()
    # ISO: YYYY-MM-DD
    m = re.match(r"^(\d{4})-(\d{2})-(\d{2})$", s)
    if m:
        try:
            return date(int(m.group(1)), int(m.group(2)), int(m.group(3)))
        except ValueError:
            pass
    # DD/MM/YYYY
    m = re.match(r"^(\d{2})/(\d{2})/(\d{4})$", s)
    if m:
        try:
            return date(int(m.group(3)), int(m.group(2)), int(m.group(1)))
        except ValueError:
            pass
    return None


def _parse_direction(value: str) -> str | None:
    v = value.upper()
    if v in ("INCOME", "income"):
        return "income"
    if v in ("EXPENSE", "expense"):
        return "expense"
    # legacy type mapping
    if v == "INCOME":
        return "income"
    if v == "EXPENSE":
        return "expense"
    v_lower = value.lower()
    if v_lower in ("income",):
        return "income"
    if v_lower in ("expense",):
        return "expense"
    return None


def _parse_amount(value: Any) -> int | None:
    if value is None:
        return None

    # Native numeric types (e.g. Excel float 18000.0) — convert directly to avoid
    # string-stripping the decimal dot and inflating by 10×.
    if isinstance(value, bool):
        return None
    if isinstance(value, (int, float)):
        f = float(value)
        if f != f or f == float("inf") or f == float("-inf"):  # NaN / inf
            return None
        result = int(round(f))
        return result if result > 0 else None

    s = str(value).strip()
    # Strip currency prefixes (no word-boundary requirement — IDR/Rp won't appear
    # as substring of a real numeric value)
    s = re.sub(r"(?i)IDR", "", s)
    s = re.sub(r"Rp\.?\s*", "", s)
    s = s.strip()
    # Remove negative sign — IDR amounts should be positive; caller validates
    negative = s.startswith("-")
    s = s.lstrip("-").strip()
    # Remove comma thousands separators
    s = re.sub(r",", "", s)
    # Dots that are thousands separators appear before 3 digits followed by another
    # dot or end-of-string: "50.000" → "50000", "1.000.000" → "1000000".
    s = re.sub(r"\.(\d{3})(?=\.|$)", r"\1", s)
    # Any remaining dot is a decimal point — strip the fractional part.
    # IDR has no sub-unit, so fractions are always zero (or floating-point noise).
    s = re.sub(r"\.\d*$", "", s)
    s = s.strip()
    if not s:
        return None
    try:
        result = int(s)
        if negative:
            result = -result
        return result if result > 0 else None
    except ValueError:
        return None
