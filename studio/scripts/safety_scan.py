#!/usr/bin/env python3
"""Fail on unsafe patterns in backend/ and ui/src, and on a vendored generator skill (R1.5, R8.1)."""
import pathlib
import re
import sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
BANNED = {
    "shell=True": re.compile(r"shell\s*=\s*True"),
    "os.system": re.compile(r"os\.system\s*\("),
    "eval(": re.compile(r"(?<![\w.])eval\s*\("),
    "dangerouslySetInnerHTML": re.compile(r"dangerouslySetInnerHTML"),
}
SCAN = [("backend", "*.py"), ("ui/src", "*.ts"), ("ui/src", "*.tsx")]


def scan(root: pathlib.Path) -> list[str]:
    findings: list[str] = []
    for folder, pattern in SCAN:
        for path in sorted((root / folder).rglob(pattern)):
            text = path.read_text(encoding="utf-8")
            for label, rx in BANNED.items():
                if rx.search(text):
                    findings.append(f"{path.relative_to(root)}: {label}")
    for skill in root.rglob("SKILL.md"):
        if ".venv" in skill.parts or "node_modules" in skill.parts:
            continue
        if "swiperkit-app-generator" in skill.read_text(encoding="utf-8")[:300]:
            findings.append(f"{skill.relative_to(root)}: vendored generator skill")
    return findings


if __name__ == "__main__":
    found = scan(ROOT)
    for line in found:
        print(line)
    sys.exit(1 if found else 0)
