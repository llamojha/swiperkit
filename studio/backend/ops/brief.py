"""Brief validation (R4.3)."""
from __future__ import annotations

import re

from .safe import NAME_RE

REQUIRED_SECTIONS = ("Audience", "Decision", "Dataset")
_APP_ID = re.compile(r"^App id:\s*(\S+)\s*$", re.MULTILINE)
_LICENCE_WORD = re.compile(r"licen[cs]e", re.IGNORECASE)


def find_app_id(text: str) -> str | None:
    match = _APP_ID.search(text)
    return match.group(1) if match else None


def validate_brief(text: str) -> dict:
    """Return {ok, problems, appId}. Lists every problem found."""
    problems: list[str] = []
    if not isinstance(text, str) or not text.strip():
        return {"ok": False, "problems": ["Brief is empty."], "appId": None}
    if not re.search(r"^# Brief:\s*\S", text, re.MULTILINE):
        problems.append("Missing the '# Brief: <title>' heading.")
    for section in REQUIRED_SECTIONS:
        if not re.search(rf"^##\s+{section}\s*$", text, re.MULTILINE):
            problems.append(f"Missing section: {section}")
    app_id = find_app_id(text)
    if app_id is None:
        problems.append("Missing 'App id: <id>' line.")
    elif not NAME_RE.fullmatch(app_id):
        problems.append(f"App id {app_id!r} does not match ^[a-z](?:[a-z0-9]|-(?=[a-z0-9])){{1,30}}$.")
    if not _LICENCE_WORD.search(text):
        problems.append("The Dataset section needs a licence line.")
    return {"ok": not problems, "problems": problems, "appId": app_id}
