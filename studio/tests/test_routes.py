import asyncio
import importlib.util
import json
import sys
from pathlib import Path
from types import SimpleNamespace

from conftest import ROOT

spec = importlib.util.spec_from_file_location("studio_routes", ROOT / "backend/routes.py")
routes = importlib.util.module_from_spec(spec)
sys.modules["studio_routes"] = routes
spec.loader.exec_module(routes)


class Req:
    def __init__(self, body=None, **match):
        self._body, self.match_info = body or {}, match

    async def json(self):
        return self._body


def call(handler, ctx, body=None, **match):
    res = asyncio.run(handler(Req(body, **match), ctx))
    return res.status, json.loads(res.text)


class FakeSpawn:
    def __init__(self):
        self.calls, self.done = [], set()

    async def run(self, task, agent=""):
        self.calls.append((agent, task))
        return f"id{len(self.calls)}"

    def is_done(self, sid):
        return sid in self.done


def ctx_for(tmp_path, spawn=None):
    return SimpleNamespace(data_dir=tmp_path / "data", spawn=spawn)


def test_twelve_routes_registered():
    assert len(routes.register_routes(None)) == 12


def test_full_flow_ctx_spawn(make_clone, tmp_path):
    clone, spawn = make_clone(), FakeSpawn()
    ctx = ctx_for(tmp_path, spawn)
    assert call(routes.post_clone, ctx, {"path": str(clone)})[1]["ready"]
    status, state = call(routes.get_state, ctx)
    assert state["spawnMode"] == "ctx" and [e["id"] for e in state["catalogue"]] == ["recycle", "rehearsal"]
    status, draft = call(routes.post_draft, ctx, {"dataset": "recycle", "description": "Sort things"})
    assert draft["spawnId"] == "id1" and spawn.calls[0][0] == "brief-writer"
    assert call(routes.get_draft, ctx, draft_id=draft["id"])[1]["state"] == "drafting"
    spawn.done.add("id1")
    assert call(routes.get_draft, ctx, draft_id=draft["id"])[1]["state"] == "failed"
    text = (clone / "briefs/recycle/BRIEF.md").read_text().replace("# Brief: Which Bin?\n", "# Brief: Which Bin?\nApp id: bin-sorter\n", 1)
    assert call(routes.post_validate, ctx, {"text": text})[1]["ok"]
    assert call(routes.post_run, ctx, {"dataset": "recycle", "brief": ""})[0] == 400
    status, started = call(routes.post_run, ctx, {"dataset": "recycle", "brief": text})
    assert status == 200 and started["spawnId"] == "id2" and spawn.calls[1][0] == "generator"
    assert call(routes.post_run, ctx, {"dataset": "recycle", "brief": text})[0] == 409  # one run at a time
    assert call(routes.get_run, ctx)[1]["stage"] == "running"
    app = Path(tmp_path / "data/runs/bin-sorter/bin-sorter-app")
    app.mkdir()
    (app / "GENERATION.md").write_text("State: core-gap\n\n## Gaps\nneeds X\n")
    run = call(routes.get_run, ctx)[1]
    assert run["stage"] == "result" and run["failed"] is False and run["log"]["state"] == "core-gap"
    assert call(routes.post_preview, ctx)[0] == 400  # only 'generated' can preview
    call(routes.post_release, ctx)
    assert call(routes.get_run, ctx)[1]["run"] is None
    assert (tmp_path / "data/runs/bin-sorter").is_dir()  # nothing deleted


def test_fallback_page_mode_returns_task(make_clone, tmp_path):
    ctx = ctx_for(tmp_path, spawn=None)
    call(routes.post_clone, ctx, {"path": str(make_clone())})
    status, draft = call(routes.post_draft, ctx, {"dataset": "rehearsal", "description": "x"})
    assert draft["spawnId"] is None and draft["page"]["agent"] == "brief-writer" and "DATA" in draft["page"]["task"]
    assert call(routes.post_draft_attach, ctx, {"spawnId": "abc"})[0] == 200
    forced = ctx_for(tmp_path, FakeSpawn())
    save = routes.save_config
    save(forced, {**routes.load_config(forced), "spawnMode": "page"})
    assert routes.spawn_mode(forced, routes.load_config(forced)) == "page"


def test_bad_inputs(make_clone, tmp_path):
    ctx = ctx_for(tmp_path, FakeSpawn())
    assert call(routes.post_draft, ctx, {"dataset": "recycle", "description": "x"})[0] == 400  # no clone yet
    call(routes.post_clone, ctx, {"path": str(make_clone())})
    assert call(routes.post_draft, ctx, {"dataset": "recycle", "description": "a\nb"})[0] == 400
    assert call(routes.get_draft, ctx, draft_id="../../x")[0] == 400
    assert call(routes.post_clone, ctx, {"path": str(tmp_path)})[1]["ready"] is False
