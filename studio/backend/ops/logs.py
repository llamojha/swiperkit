"""Parse GENERATION.md and deck.report.json (R6.1 to R6.3). Never raises on odd input."""
from __future__ import annotations

import json
import re
from pathlib import Path

STATES = ("generated", "needs-input", "core-gap")
SHOWN_SECTIONS = ("Gaps", "Decisions", "Build iterations", "Tests")
_STATE = re.compile(r"^State:\s*(\S+)\s*$", re.MULTILINE)
_HEADING = re.compile(r"^##\s+(.+?)\s*$", re.MULTILINE)


def parse_generation(text: str) -> dict:
    """Return {state, valid, sections}. valid is True only for one known state."""
    match = _STATE.search(text or "")
    state = match.group(1) if match else None
    sections: dict[str, str] = {}
    heads = list(_HEADING.finditer(text or ""))
    for i, head in enumerate(heads):
        name = head.group(1)
        if name in SHOWN_SECTIONS:
            end = heads[i + 1].start() if i + 1 < len(heads) else len(text)
            sections[name] = text[head.end():end].strip()
    return {"state": state, "valid": state in STATES, "sections": sections}


def parse_report(text: str) -> dict:
    """Return {counts, warnings} or {error} for an unreadable report."""
    try:
        data = json.loads(text)
        counts_in = data["deck"]["counts"]
        counts = {k: counts_in.get(k) for k in ("read", "filteredOut", "dropped", "candidates", "requested", "selected")}
        warnings = [
            {"code": str(w.get("code", "")), "message": str(w.get("message", "")), "count": w.get("count")}
            for w in data.get("warnings", []) if isinstance(w, dict)
        ]
    except (ValueError, KeyError, TypeError, AttributeError):
        return {"error": "unreadable report"}
    return {"counts": counts, "warnings": warnings}


def _read(path: Path) -> str | None:
    try:
        return path.read_text(encoding="utf-8", errors="replace")
    except OSError:
        return None


def read_run_files(app_dir: Path) -> dict:
    """What a run has produced so far, for the 2 s poll (R6.4)."""
    log_text = _read(app_dir / "GENERATION.md")
    report_text = _read(app_dir / "deck.report.json")
    files = {
        "GENERATION.md": log_text is not None,
        "deck.json": (app_dir / "deck.json").is_file(),
        "deck.report.json": report_text is not None,
    }
    result: dict = {"files": files, "log": None, "report": None, "raw": None}
    if log_text is not None:
        result["log"] = parse_generation(log_text)
        if not result["log"]["valid"]:
            result["raw"] = log_text[:4000]  # "unreadable log": show the file as text
    if report_text is not None:
        result["report"] = parse_report(report_text)
    return result
