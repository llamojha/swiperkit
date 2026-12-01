"""Check the user's SwiperKit clone (R2.1 to R2.4)."""
from __future__ import annotations

import shutil
from pathlib import Path

from .contract import contract_problem, read_contract_version
from .safe import run

SKILL_REL = ".kiro/skills/swiperkit-app-generator/SKILL.md"
REQUIRED = (
    SKILL_REL,
    "templates/next-app/create-app.mjs",
    "briefs/recycle/BRIEF.md",
    "briefs/rehearsal/BRIEF.md",
)
TOOLS = ("git", "node", "pnpm")


def check_clone(path: str, which=shutil.which) -> dict:
    """Return {ready, problems, missing, contract, tools_missing, dirty}."""
    problems: list[str] = []
    tools_missing = [t for t in TOOLS if which(t) is None]
    if tools_missing:
        problems.append("Missing tool on PATH: " + ", ".join(tools_missing))
    root = Path(path).expanduser() if path else None
    result = {"path": str(root) if root else "", "missing": [], "contract": None,
              "tools_missing": tools_missing, "dirty": False}
    if root is None or not root.is_dir():
        problems.append("Clone path is not a folder.")
        return {**result, "ready": False, "problems": problems}
    root = root.resolve()
    result["path"] = str(root)
    if "git" not in tools_missing:
        top = run(["git", "rev-parse", "--show-toplevel"], root, 15)
        if top.code != 0 or Path(top.out.strip()).resolve() != root:
            problems.append("Clone path is not the top of a git repository.")
    missing = [rel for rel in REQUIRED if not (root / rel).is_file()]
    result["missing"] = missing
    problems.extend(f"Missing file: {rel}" for rel in missing)
    if SKILL_REL not in missing:
        version = read_contract_version(root / SKILL_REL)
        result["contract"] = version
        message = contract_problem(version)
        if message:
            problems.append(message)
    if "git" not in tools_missing and not problems:
        status = run(["git", "status", "--porcelain", "--untracked-files=no"], root, 30)
        result["dirty"] = bool(status.out.strip())
    return {**result, "ready": not problems, "problems": problems}
