"""Safe command running, name validation and path confinement (R8.1, R8.2)."""
from __future__ import annotations

import re
import subprocess
from dataclasses import dataclass
from pathlib import Path

NAME_RE = re.compile(r"^[a-z](?:[a-z0-9]|-(?=[a-z0-9])){1,30}$")
OUTPUT_CAP = 200_000  # bytes kept per stream


class UnsafeInput(ValueError):
    """A name or path failed validation."""


@dataclass(frozen=True)
class CmdResult:
    code: int
    out: str
    err: str
    timed_out: bool = False


def validate_name(name: object) -> str:
    """Return the app name or raise UnsafeInput. Fixed pattern, no separators."""
    if not isinstance(name, str) or not NAME_RE.fullmatch(name):
        raise UnsafeInput(f"invalid app name: {name!r}")
    return name


def resolve_within(root: Path, candidate: str | Path) -> Path:
    """Resolve candidate (symlinks included) and require it to stay under root."""
    base = Path(root).resolve()
    target = (base / candidate).resolve()
    if target != base and base not in target.parents:
        raise UnsafeInput(f"path escapes {base}: {candidate}")
    return target


def run(argv: list[str], cwd: Path | str, timeout: float = 60.0) -> CmdResult:
    """Run an argument list. No shell, a timeout, capped output."""
    if not isinstance(argv, list) or not argv or not all(isinstance(a, str) for a in argv):
        raise UnsafeInput("argv must be a non-empty list of strings")
    try:
        proc = subprocess.run(  # noqa: S603 - argument list, no shell
            argv, cwd=str(cwd), capture_output=True, text=True,
            timeout=timeout, errors="replace", stdin=subprocess.DEVNULL,
        )
    except subprocess.TimeoutExpired as exc:
        out = exc.stdout if isinstance(exc.stdout, str) else ""
        err = exc.stderr if isinstance(exc.stderr, str) else ""
        return CmdResult(124, out[-OUTPUT_CAP:], err[-OUTPUT_CAP:], True)
    except FileNotFoundError as exc:
        return CmdResult(127, "", str(exc))
    return CmdResult(proc.returncode, proc.stdout[-OUTPUT_CAP:], proc.stderr[-OUTPUT_CAP:])
