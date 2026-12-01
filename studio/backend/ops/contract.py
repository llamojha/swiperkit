"""Read the generator skill's contract version (R2.2)."""
from __future__ import annotations

import re
from pathlib import Path

SUPPORTED_CONTRACTS = (2,)
_FIELD = re.compile(r"^contract-version:\s*(\S+)\s*$", re.MULTILINE)


def read_contract_version(skill_md: Path) -> int | None:
    """Return the integer contract-version from the front matter, or None."""
    try:
        text = skill_md.read_text(encoding="utf-8")
    except OSError:
        return None
    if not text.startswith("---"):
        return None
    end = text.find("\n---", 3)
    front = text[3:end] if end != -1 else ""
    match = _FIELD.search(front)
    if not match or not match.group(1).isdigit():
        return None
    return int(match.group(1))


def contract_problem(found: int | None) -> str | None:
    """A message naming found and supported versions, or None when supported."""
    if found in SUPPORTED_CONTRACTS:
        return None
    supported = ", ".join(str(v) for v in SUPPORTED_CONTRACTS)
    shown = "none" if found is None else str(found)
    return f"Generator contract version {shown} found; Studio supports {supported}."
