"""Gateway route hook: register_routes(ctx) -> list[AppRoute] (verified in kiro_crew/apps/route_registry.py).

Handlers are served at /api/apps/swiperkit-studio/<path> and receive (request, ctx).
The gateway loads this file by path, so sibling modules are loaded as the package `ops`.
"""
from __future__ import annotations

import importlib.util
import json
import sys
from pathlib import Path
from typing import Any, Awaitable, Callable

from aiohttp import web

try:  # inside the gateway
    from kiro_crew.apps.route_registry import AppRoute
except ImportError:  # tests and local runs
    class AppRoute:  # type: ignore[no-redef]
        def __init__(self, method: str, path: str, handler: Callable[..., Awaitable[web.Response]]) -> None:
            self.method, self.path, self.handler = method, path, handler

_PKG = "swiperkit_studio_ops"


def _ops():
    """Load backend/ops as a package once (no sys.path changes)."""
    if _PKG not in sys.modules:
        init = Path(__file__).resolve().parent / "ops" / "__init__.py"
        spec = importlib.util.spec_from_file_location(_PKG, init, submodule_search_locations=[str(init.parent)])
        module = importlib.util.module_from_spec(spec)
        sys.modules[_PKG] = module
        spec.loader.exec_module(module)
    return sys.modules[_PKG]


def _mod(name: str):
    _ops()
    return importlib.import_module(f"{_PKG}.{name}")


_PREVIEW = None


def _preview():
    global _PREVIEW
    if _PREVIEW is None:
        _PREVIEW = _mod("preview").Preview()
    return _PREVIEW


def _json(data: Any, status: int = 200) -> web.Response:
    return web.json_response(data, status=status)


async def _body(request: web.Request) -> dict:
    try:
        data = await request.json()
    except ValueError:
        return {}
    return data if isinstance(data, dict) else {}


# --- config ---------------------------------------------------------------

def _config_path(ctx) -> Path:
    return Path(ctx.data_dir) / "config.json"


def load_config(ctx) -> dict:
    try:
        return json.loads(_config_path(ctx).read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return {}


def save_config(ctx, config: dict) -> None:
    path = _config_path(ctx)
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(config, indent=2), encoding="utf-8")


def spawn_mode(ctx, config: dict) -> str:
    """'ctx' = the backend starts agents through ctx.spawn (primary).
    'page' = fallback: the page posts the task to /api/spawn. Switch: config.json {"spawnMode": "page"},
    or automatic when ctx.spawn is missing."""
    if config.get("spawnMode") == "page" or getattr(ctx, "spawn", None) is None:
        return "page"
    return "ctx"


async def start_agent(ctx, config: dict, task: str, agent: str) -> dict:
    if spawn_mode(ctx, config) == "ctx":
        return {"spawnId": await ctx.spawn.run(task, agent=agent)}
    return {"spawnId": None, "page": {"task": task, "agent": agent}}


def _clone(ctx) -> Path | None:
    path = load_config(ctx).get("clonePath")
    return Path(path) if path else None


def _done(ctx, spawn_id: str | None) -> bool:
    spawn = getattr(ctx, "spawn", None)
    return bool(spawn_id and spawn is not None and spawn.is_done(spawn_id))


# --- handlers -------------------------------------------------------------

async def get_state(request, ctx):
    ops_clone, ops_cat = _mod("clone"), _mod("catalogue")
    config = load_config(ctx)
    out: dict = {"spawnMode": spawn_mode(ctx, config), "clonePath": config.get("clonePath", ""),
                 "clone": None, "catalogue": []}
    if config.get("clonePath"):
        out["clone"] = ops_clone.check_clone(config["clonePath"])
        if out["clone"]["ready"]:
            try:
                out["catalogue"] = ops_cat.read_catalogue(Path(out["clone"]["path"]))
            except (ops_cat.CatalogueError, OSError, ValueError) as exc:
                out["clone"]["ready"] = False
                out["clone"]["problems"].append(str(exc))
    return _json(out)


async def post_clone(request, ctx):
    check = _mod("clone").check_clone(str((await _body(request)).get("path", "")))
    if check["ready"]:
        config = load_config(ctx)
        config["clonePath"] = check["path"]
        save_config(ctx, config)
    return _json(check)


async def post_draft(request, ctx):
    runs, safe = _mod("runs"), _mod("safe")
    body, clone, config = await _body(request), _clone(ctx), load_config(ctx)
    if clone is None:
        return _json({"error": "Set the clone path first."}, 400)
    try:
        draft = runs.new_draft(Path(ctx.data_dir), clone, str(body.get("dataset", "")), body.get("description"))
        started = await start_agent(ctx, config, draft["task"], draft["agent"])
    except (runs.RunRefused, safe.UnsafeInput, OSError, ValueError) as exc:
        return _json({"error": str(exc)}, 400)
    except Exception as exc:  # SpawnError and similar: report, never crash the gateway route
        return _json({"error": f"Could not start the Brief writer: {exc}"}, 502)
    meta = {"id": draft["id"], "spawnId": started.get("spawnId")}
    (Path(ctx.data_dir) / "draft.json").write_text(json.dumps(meta), encoding="utf-8")
    return _json({"id": draft["id"], **started})


async def post_draft_attach(request, ctx):
    spawn_id = str((await _body(request)).get("spawnId", ""))[:128]
    path = Path(ctx.data_dir) / "draft.json"
    try:
        meta = json.loads(path.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return _json({"error": "No draft to attach to."}, 400)
    meta["spawnId"] = spawn_id
    path.write_text(json.dumps(meta), encoding="utf-8")
    return _json({"ok": True})


async def get_draft(request, ctx):
    runs, safe = _mod("runs"), _mod("safe")
    draft_id = request.match_info.get("draft_id", "")
    try:
        text = runs.read_draft(Path(ctx.data_dir), draft_id)
    except safe.UnsafeInput as exc:
        return _json({"error": str(exc)}, 400)
    spawn_id = None
    try:
        spawn_id = json.loads((Path(ctx.data_dir) / "draft.json").read_text(encoding="utf-8")).get("spawnId")
    except (OSError, ValueError):
        pass
    if text is not None:
        return _json({"state": "ready", "text": text})
    if _done(ctx, spawn_id):
        return _json({"state": "failed", "error": "The Brief writer finished without writing a draft."})
    return _json({"state": "drafting"})


async def post_validate(request, ctx):
    return _json(_mod("brief").validate_brief((await _body(request)).get("text", "")))


async def post_run(request, ctx):
    runs, safe = _mod("runs"), _mod("safe")
    body, config, clone = await _body(request), load_config(ctx), _clone(ctx)
    if clone is None:
        return _json({"error": "Set the clone path first."}, 400)
    store = runs.RunStore(Path(ctx.data_dir))
    current = store.load()
    if current and not current.get("released") and not _finished(ctx, current):
        return _json({"error": "A run is already in progress."}, 409)
    check = _mod("clone").check_clone(str(clone))
    if not check["ready"]:
        return _json({"error": "; ".join(check["problems"])}, 400)
    _preview().stop()
    try:
        prepared = runs.prepare_run(clone, Path(ctx.data_dir) / "runs", str(body.get("dataset", "")), str(body.get("brief", "")))
        started = await start_agent(ctx, config, prepared["task"], prepared["agent"])
    except (runs.RunRefused, safe.UnsafeInput, OSError, ValueError) as exc:
        return _json({"error": str(exc)}, 400)
    except Exception as exc:
        return _json({"error": f"Could not start the Generator: {exc}"}, 502)
    store.save({k: prepared[k] for k in ("name", "dataset", "branch", "worktree")} | {"spawnId": started.get("spawnId")})
    return _json({"name": prepared["name"], **started})


async def post_run_attach(request, ctx):
    runs = _mod("runs")
    store = runs.RunStore(Path(ctx.data_dir))
    record = store.load()
    if not record:
        return _json({"error": "No run."}, 400)
    record["spawnId"] = str((await _body(request)).get("spawnId", ""))[:128]
    store.save(record)
    return _json({"ok": True})


def _app_dir(record: dict) -> Path:
    return Path(record["worktree"]) / f"{record['name']}-app"


def _finished(ctx, record: dict) -> bool:
    files = _mod("logs").read_run_files(_app_dir(record))
    return bool(files["log"] and files["log"]["valid"]) or _done(ctx, record.get("spawnId"))


async def get_run(request, ctx):
    record = _mod("runs").RunStore(Path(ctx.data_dir)).load()
    if not record or record.get("released"):
        return _json({"run": None})
    files = _mod("logs").read_run_files(_app_dir(record))
    valid = bool(files["log"] and files["log"]["valid"])
    finished = valid or _done(ctx, record.get("spawnId"))
    stage = "running" if not finished else "result"
    return _json({"run": {k: record[k] for k in ("name", "dataset", "branch", "worktree")},
                  "stage": stage, "failed": finished and not valid, **files,
                  "dirtyNote": "pnpm-lock.yaml may show a new importer entry; Studio does not commit it.",
                  "preview": _preview().status()})


async def post_release(request, ctx):
    runs = _mod("runs")
    store = runs.RunStore(Path(ctx.data_dir))
    record = store.load()
    if record:
        _preview().stop()
        record["released"] = True  # the worktree stays on disk; Studio deletes nothing
        store.save(record)
    return _json({"ok": True})


async def post_preview(request, ctx):
    record = _mod("runs").RunStore(Path(ctx.data_dir)).load()
    if not record or record.get("released"):
        return _json({"error": "No run."}, 400)
    log = _mod("logs").read_run_files(_app_dir(record))["log"]
    if not (log and log["valid"] and log["state"] == "generated"):
        return _json({"error": "Preview needs a run that ended in 'generated'."}, 400)
    _preview().start(Path(record["worktree"]), record["name"])
    return _json(_preview().status())


async def post_preview_stop(request, ctx):
    _preview().stop()
    return _json(_preview().status())


def register_routes(ctx) -> list:
    return [
        AppRoute("GET", "/state", get_state),
        AppRoute("POST", "/clone", post_clone),
        AppRoute("POST", "/brief/draft", post_draft),
        AppRoute("POST", "/brief/draft/attach", post_draft_attach),
        AppRoute("GET", "/brief/draft/{draft_id}", get_draft),
        AppRoute("POST", "/brief/validate", post_validate),
        AppRoute("POST", "/runs", post_run),
        AppRoute("POST", "/runs/attach", post_run_attach),
        AppRoute("GET", "/runs/current", get_run),
        AppRoute("POST", "/runs/current/release", post_release),
        AppRoute("POST", "/runs/current/preview", post_preview),
        AppRoute("POST", "/runs/current/preview/stop", post_preview_stop),
    ]
