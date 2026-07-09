from __future__ import annotations

import csv
from io import BytesIO, StringIO
from pathlib import Path
from typing import Any

from fastapi import HTTPException
from openpyxl import load_workbook


SUPPORTED_EXTENSIONS = {".csv", ".xlsx", ".xlsm"}


def parse_import_file(filename: str, content: bytes) -> list[dict[str, Any]]:
    suffix = Path(filename or "").suffix.lower()
    if suffix == ".csv":
        return _parse_csv(content)
    if suffix in {".xlsx", ".xlsm"}:
        return _parse_xlsx(content)
    raise HTTPException(status_code=400, detail="Format file import harus CSV atau XLSX")


def _parse_csv(content: bytes) -> list[dict[str, Any]]:
    try:
        text = content.decode("utf-8-sig")
    except UnicodeDecodeError as exc:
        raise HTTPException(status_code=400, detail="CSV harus menggunakan encoding UTF-8") from exc
    reader = csv.DictReader(StringIO(text))
    if not reader.fieldnames:
        raise HTTPException(status_code=400, detail="CSV tidak memiliki header")
    return [_clean_row(row) for row in reader if _has_values(row.values())]


def _parse_xlsx(content: bytes) -> list[dict[str, Any]]:
    try:
        wb = load_workbook(BytesIO(content), read_only=True, data_only=True)
    except Exception as exc:
        raise HTTPException(status_code=400, detail="File Excel tidak bisa dibaca") from exc

    sheet_name = "finance_import" if "finance_import" in wb.sheetnames else wb.sheetnames[0]
    ws = wb[sheet_name]
    rows_iter = ws.iter_rows(values_only=True)
    try:
        raw_headers = next(rows_iter)
    except StopIteration as exc:
        raise HTTPException(status_code=400, detail="Sheet import kosong") from exc

    headers = [_clean_header(value) for value in raw_headers]
    if not any(headers):
        raise HTTPException(status_code=400, detail="Sheet import tidak memiliki header")

    rows: list[dict[str, Any]] = []
    for values in rows_iter:
        if not _has_values(values):
            continue
        row: dict[str, Any] = {}
        for header, value in zip(headers, values):
            if header:
                row[header] = _coerce_cell(value)
        rows.append(row)
    return rows


def _clean_header(value: Any) -> str:
    return str(value).strip() if value is not None else ""


def _clean_row(row: dict[str, Any]) -> dict[str, Any]:
    return {str(k).strip(): _coerce_cell(v) for k, v in row.items() if k and str(k).strip()}


def _coerce_cell(value: Any) -> Any:
    if value is None:
        return None
    if hasattr(value, "isoformat"):
        return value.isoformat()
    if isinstance(value, str):
        value = value.strip()
        return value or None
    return value


def _has_values(values: Any) -> bool:
    return any(value is not None and str(value).strip() != "" for value in values)
