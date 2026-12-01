# App Kit findings (task 1.1)

Source: Kiro Crew 0.13.1 docs and installed source, read on 2026-11-27 and 29 (see the owner's `appkit-verification.md`), plus `kiro_crew/apps/route_registry.py`, `context.py`, `spawn_sdk.py` and `module_loader.py` read for this build. **No live install or spawn has run yet.** Rows marked "unproven" need the owner's proof run.

| Id | Answer | Status |
|---|---|---|
| K1 manifest keys | `agents`, `skills`, `ui`, `backend.hooks`, `permissions`, `dependencies`, `minKiroCrewVersion`, `license` are valid. `setup.onInstall` is not used: local-path install skips it, so `ui/dist/index.mjs` is committed. | docs |
| K2 page starts an agent | A page cannot. The backend route calls `await ctx.spawn.run(task, agent=...)` (`permissions.spawn: true`, agent must be the app's own). Done check: `ctx.spawn.is_done(id)`. Fallback: the page posts to `/api/spawn` (listed in `permissions.api`). | source; spawn loop **unproven** |
| K3 backend routes with subprocesses | `backend.hooks.routes` = `module:callable`, called as `register_routes(ctx)`, returns `list[AppRoute]`; handlers get `(request, ctx)`; served at `/api/apps/<name>/<path>`. Runs in the gateway process, unsandboxed. Needs `agent.apps_trusted` to contain `swiperkit-studio` (or `agent.apps_allow_third_party: true`). | source; **unproven** at runtime |
| K4 frame 127.0.0.1 | No. The dashboard frame policy accepts only `https://<host>` origins. Studio shows an open-in-browser link. | source |
| K5 per-agent tool restriction | Yes, `tools` / `allowedTools` in the agent JSON. Write scope is not enforced by the platform; Studio confines paths in its own code and the Generator prompt. | docs |
| K6 permissions enforced | Mixed. `spawn` and `storage` are real gates; the app token is limited to `permissions.api` prefixes. Hook code is not sandboxed. README does not claim sandboxing. | docs |
| K7 storage and commands | `ctx.data_dir` (under `~/.kiro/crew/apps/<name>/data/`) holds Studio's `config.json`, `run.json`, `draft.json`, `drafts/` and `runs/` worktrees. Commands: `kirocrew app init`, `install <path or git URL>`, `enable`, `dev`. | docs |
