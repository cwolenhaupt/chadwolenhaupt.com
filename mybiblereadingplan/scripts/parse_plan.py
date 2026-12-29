#!/usr/bin/env python3
"""Parse the Stonebridge 2027 plan's pdftotext output into app JSON."""

from __future__ import annotations

import argparse
import calendar
import json
import re
from datetime import date
from pathlib import Path

YEAR = 2027
MONTHS = {name: index for index, name in enumerate(calendar.month_name) if name}
DAY_RE = re.compile(r"^\s*(\d{1,2})\s+(.+?)\s*$")


def parse_plan(text: str) -> list[dict[str, object]]:
    current_month: int | None = None
    entries: list[dict[str, object]] = []

    for raw_line in text.splitlines():
        line = raw_line.strip()
        if line in MONTHS:
            current_month = MONTHS[line]
            continue
        if current_month is None:
            continue

        match = DAY_RE.match(raw_line)
        if not match:
            continue

        day = int(match.group(1))
        try:
            plan_date = date(YEAR, current_month, day)
        except ValueError:
            continue

        readings: list[str] = []
        for item in (part.strip() for part in match.group(2).split(";")):
            # A semicolon can join noncontiguous chapters inside one reading,
            # as in "Jer. 36; 45". A bare numeric reference continues the
            # preceding book instead of starting a fifth reading column.
            if readings and re.fullmatch(r"\d+(?::\d+(?:[–-]\d+)?)?(?:[–-]\d+)?", item):
                readings[-1] += f"; {item}"
            else:
                readings.append(item)
        if len(readings) != 4 or any(not item for item in readings):
            raise ValueError(f"Expected four readings for {plan_date}: {readings!r}")

        entries.append(
            {
                "date": plan_date.isoformat(),
                "dayOfYear": plan_date.timetuple().tm_yday,
                "readings": readings,
            }
        )

    expected_dates = [
        date(YEAR, month, day).isoformat()
        for month in range(1, 13)
        for day in range(1, calendar.monthrange(YEAR, month)[1] + 1)
    ]
    actual_dates = [str(entry["date"]) for entry in entries]
    if actual_dates != expected_dates:
        missing = sorted(set(expected_dates) - set(actual_dates))
        duplicates = sorted({item for item in actual_dates if actual_dates.count(item) > 1})
        raise ValueError(
            f"Calendar mismatch: {len(entries)} entries; "
            f"missing={missing}; duplicates={duplicates}"
        )

    return entries


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("input", type=Path, help="pdftotext -layout output")
    parser.add_argument("output", type=Path, help="JSON output path")
    args = parser.parse_args()

    entries = parse_plan(args.input.read_text(encoding="utf-8"))
    args.output.parent.mkdir(parents=True, exist_ok=True)
    args.output.write_text(
        json.dumps(entries, ensure_ascii=False, indent=2) + "\n",
        encoding="utf-8",
    )
    print(f"Wrote {len(entries)} entries to {args.output}")


if __name__ == "__main__":
    main()
