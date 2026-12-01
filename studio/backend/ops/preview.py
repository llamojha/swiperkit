"""Build the generated app and serve its static export on 127.0.0.1 only (R7)."""
from __future__ import annotations

import functools
import http.server
import socket
import threading
from pathlib import Path

from .safe import resolve_within, run, validate_name

PORT_START = 4300
BUILD_TIMEOUT = 900


def build_argv(name: str) -> list[str]:
    return ["pnpm", "--filter", f"{validate_name(name)}-app", "build"]


def tail(text: str, lines: int = 40) -> str:
    return "\n".join(text.splitlines()[-lines:])


class _Handler(http.server.SimpleHTTPRequestHandler):
    root: Path

    def translate_path(self, path: str) -> str:
        path = super().translate_path(path)
        try:
            resolve_within(self.root, Path(path).relative_to(self.root))
        except Exception:  # outside the root, symlink escape: serve nothing
            return str(self.root / ".studio-denied")
        return path

    def log_message(self, *args) -> None:  # keep the gateway log quiet
        return


def _free_port(start: int) -> int:
    for port in range(start, start + 100):
        with socket.socket() as probe:
            if probe.connect_ex(("127.0.0.1", port)) != 0:
                return port
    raise OSError("no free port")


def start_server(out_dir: Path, port_start: int = PORT_START) -> tuple[http.server.ThreadingHTTPServer, int]:
    root = out_dir.resolve()
    if not root.is_dir():
        raise FileNotFoundError(f"{root} is not a folder")
    handler = type("StudioHandler", (_Handler,), {"root": root})
    server = http.server.ThreadingHTTPServer(("127.0.0.1", _free_port(port_start)), functools.partial(handler, directory=str(root)))
    threading.Thread(target=server.serve_forever, daemon=True).start()
    return server, server.server_address[1]


class Preview:
    """Holds at most one build thread and one server."""

    def __init__(self) -> None:
        self.state = "idle"  # idle | building | serving | failed
        self.url = ""
        self.output = ""
        self._server: http.server.ThreadingHTTPServer | None = None
        self._lock = threading.Lock()

    def start(self, worktree: Path, name: str) -> None:
        with self._lock:
            if self.state == "building":
                return
            self.stop()
            self.state, self.output = "building", ""
        threading.Thread(target=self._build, args=(worktree, name), daemon=True).start()

    def _build(self, worktree: Path, name: str) -> None:
        result = run(build_argv(name), worktree, BUILD_TIMEOUT)
        if result.code != 0:
            self.output, self.state = tail(result.out + "\n" + result.err), "failed"
            return
        try:
            self._server, port = start_server(resolve_within(worktree, f"{name}-app/out"))
        except (OSError, ValueError) as exc:
            self.output, self.state = str(exc), "failed"
            return
        self.url, self.state = f"http://127.0.0.1:{port}/", "serving"

    def stop(self) -> None:
        server, self._server = self._server, None
        if server is not None:
            server.shutdown()
            server.server_close()
        self.url = ""
        if self.state in ("serving", "failed"):
            self.state = "idle"

    def status(self) -> dict:
        return {"state": self.state, "url": self.url, "output": self.output}
