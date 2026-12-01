"""The two built-in datasets, read from the clone's briefs (R3.1)."""
from __future__ import annotations

import json
import re
from pathlib import Path

CATALOGUE_IDS = ("recycle", "rehearsal")
# Studio never reuses the id of an app the clone already has.
SUGGESTED_APP_ID = {"recycle": "bin-sorter", "rehearsal": "instrument-quiz"}
MIN_RECORDS = 40

_TITLE = re.compile(r"^# Brief:\s*(.+?)\s*$", re.MULTILINE)
_LICENCE = re.compile(r"^\s*-\s*Licen[cs]e:\s*\*\*(.+?)\*\*", re.MULTILINE)
_ATTRIBUTION = re.compile(r"Attribution text to use \(exact\):\s*`([^`]+)`")


class CatalogueError(ValueError):
    pass


def read_sample(root: Path, dataset: str) -> list:
    data = json.loads((root / "briefs" / dataset / "sample.json").read_text(encoding="utf-8"))
    if not isinstance(data, list):
        raise CatalogueError(f"{dataset}: sample is not a JSON array")
    return data


def read_entry(root: Path, dataset: str) -> dict:
    if dataset not in CATALOGUE_IDS:
        raise CatalogueError(f"unknown dataset: {dataset!r}")
    brief = (root / "briefs" / dataset / "BRIEF.md").read_text(encoding="utf-8")
    title = _TITLE.search(brief)
    licence = _LICENCE.search(brief)
    if not title:
        raise CatalogueError(f"{dataset}: brief has no '# Brief:' title")
    if not licence:
        raise CatalogueError(f"{dataset}: brief has no licence line")
    records = read_sample(root, dataset)
    if len(records) < MIN_RECORDS:
        raise CatalogueError(f"{dataset}: sample has {len(records)} records, need {MIN_RECORDS}")
    attribution = _ATTRIBUTION.search(brief)
    return {
        "id": dataset,
        "title": title.group(1),
        "records": len(records),
        "licence": licence.group(1),
        # shortcut: a brief with no exact attribution text (CC0 data) shows the licence only.
        "attribution": attribution.group(1) if attribution else "",
        "suggestedAppId": SUGGESTED_APP_ID[dataset],
    }


def read_catalogue(root: Path) -> list[dict]:
    return [read_entry(root, d) for d in CATALOGUE_IDS]
