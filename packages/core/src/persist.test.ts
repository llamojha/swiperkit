import { describe, expect, it } from "vitest";
import type { SessionState } from "@swiperkit/schema";
import { card, classificationConfig, deckOf, engineFor } from "../test/fixtures.js";
import {
  clearSession,
  createMemoryStore,
  createWebStore,
  listCompleted,
  loadSession,
  recordCompleted,
  saveSession,
  sessionKey,
} from "./index.js";
import type { Engine, EngineError, KeyValueStore } from "./index.js";

const cards = () => [
  card("a", { expected: "yes" }),
  card("b", { expected: "no" }),
  card("c", { expected: "yes" }),
];

const config = classificationConfig({ feedback: { timing: "inline" } });
const engine = (): Engine => engineFor(config, deckOf(cards(), config));

const throwing: KeyValueStore = {
  get: () => {
    throw new Error("denied");
  },
  set: () => {
    throw new Error("quota");
  },
  remove: () => {
    throw new Error("denied");
  },
};

function finish(e: Engine, seed = 7): SessionState {
  let state = e.createSession({ seed });
  while (state.phase !== "complete") {
    const step = e.applyAction(state, "yes");
    if (!step.ok) throw new Error(step.error.message);
    state = step.value.state;
  }
  return state;
}

describe("sessionKey (Req 13.2)", () => {
  it("is namespaced by app and deck", () => {
    expect(sessionKey("app", "deck")).toBe("swiperkit:v1:app:deck");
  });
});

describe("storage failures give storage-unavailable and never throw (Req 13.3)", () => {
  it("covers save, load, clear and record", () => {
    const e = engine();
    const state = e.createSession({ seed: 1 });
    const done = finish(e);
    expect(saveSession(throwing, e, state)).toMatchObject({ ok: false, error: { code: "storage-unavailable" } });
    expect(loadSession(throwing, e)).toMatchObject({ ok: false, error: { code: "storage-unavailable" } });
    expect(clearSession(throwing, e)).toMatchObject({ ok: false, error: { code: "storage-unavailable" } });
    expect(recordCompleted(throwing, e, done, 5)).toMatchObject({ ok: false, error: { code: "storage-unavailable" } });
    expect(listCompleted(throwing, e)).toEqual([]);
  });

  it("wraps a StorageLike whose methods throw", () => {
    const store = createWebStore({
      getItem: () => {
        throw new Error("blocked");
      },
      setItem: () => {
        throw new Error("blocked");
      },
      removeItem: () => {
        throw new Error("blocked");
      },
    });
    const e = engine();
    expect(saveSession(store, e, e.createSession({ seed: 1 })).ok).toBe(false);
  });
});

describe("save and load (Req 13.2)", () => {
  it("round-trips through a memory store and clears", () => {
    const e = engine();
    const store = createMemoryStore();
    expect(loadSession(store, e)).toEqual({ ok: true, value: null });
    const state = e.applyAction(e.createSession({ seed: 3 }), "yes");
    if (!state.ok) throw new Error("setup");
    expect(saveSession(store, e, state.value.state).ok).toBe(true);
    expect(loadSession(store, e)).toEqual({ ok: true, value: state.value.state });
    expect(clearSession(store, e).ok).toBe(true);
    expect(loadSession(store, e)).toEqual({ ok: true, value: null });
  });

  it("works through createWebStore over a Map-backed StorageLike", () => {
    const data = new Map<string, string>();
    const store = createWebStore({
      getItem: (k) => data.get(k) ?? null,
      setItem: (k, v) => void data.set(k, v),
      removeItem: (k) => void data.delete(k),
    });
    const e = engine();
    const state = e.createSession({ seed: 9 });
    saveSession(store, e, state);
    expect([...data.keys()]).toEqual([sessionKey(config.app.id, config.deck.id)]);
    expect(loadSession(store, e)).toEqual({ ok: true, value: state });
  });
});

describe("stale and invalid snapshots are discarded with a diagnostic (Req 12.4, 13.4)", () => {
  it("discards a snapshot made for another deck build", () => {
    const e = engine();
    const other = engineFor(config, deckOf([...cards(), card("d", { expected: "no" })], config));
    const store = createMemoryStore();
    saveSession(store, other, other.createSession({ seed: 1 }));
    const seen: EngineError[] = [];
    expect(loadSession(store, e, (d) => seen.push(d))).toEqual({ ok: true, value: null });
    expect(seen.map((d) => d.code)).toEqual(["stale-session"]);
    expect(store.get(sessionKey(config.app.id, config.deck.id))).toBeNull();
  });

  it("discards corrupted JSON", () => {
    const e = engine();
    const store = createMemoryStore();
    const key = sessionKey(config.app.id, config.deck.id);
    store.set(key, "{not json");
    const seen: EngineError[] = [];
    expect(loadSession(store, e, (d) => seen.push(d))).toEqual({ ok: true, value: null });
    expect(seen.map((d) => d.code)).toEqual(["invalid-serialized-state"]);
    expect(store.get(key)).toBeNull();
  });

  it("restore reports each error code", () => {
    const e = engine();
    const good = e.serialize(e.createSession({ seed: 1 }));
    const parsed = JSON.parse(good) as { schemaVersion: string; state: SessionState };
    const code = (raw: unknown) => {
      const r = e.restore(typeof raw === "string" ? raw : JSON.stringify(raw));
      return r.ok ? "ok" : r.error.code;
    };
    expect(code(good)).toBe("ok");
    expect(code("[]")).toBe("invalid-serialized-state");
    expect(code({ ...parsed, schemaVersion: "9.0.0" })).toBe("unsupported-schema-version");
    expect(code({ ...parsed, state: { ...parsed.state, appId: "other-app" } })).toBe("stale-session");
    // Partition: a card listed twice, an unknown card, and an inconsistent phase.
    const dup = { ...parsed.state, queue: [...parsed.state.queue, parsed.state.queue[0]] };
    expect(code({ ...parsed, state: dup })).toBe("invalid-serialized-state");
    const unknown = { ...parsed.state, queue: ["zzz", ...parsed.state.queue.slice(1)] };
    expect(code({ ...parsed, state: unknown })).toBe("invalid-serialized-state");
    const phase = { ...parsed.state, phase: "complete" };
    expect(code({ ...parsed, state: phase })).toBe("invalid-serialized-state");
    const feedback = { ...parsed.state, phase: "feedback" };
    expect(code({ ...parsed, state: feedback })).toBe("invalid-serialized-state");
  });

  it("serialize writes sorted keys", () => {
    const e = engine();
    const raw = e.serialize(e.createSession({ seed: 1 }));
    const keys = Object.keys(JSON.parse(raw) as object);
    expect(keys).toEqual([...keys].sort());
    expect(raw).toBe(e.serialize(e.createSession({ seed: 1 })));
  });
});

describe("completed sessions (Req 13.5)", () => {
  it("records a complete session with the caller's time and keeps the newest 20", () => {
    const e = engine();
    const store = createMemoryStore();
    const done = finish(e, 11);
    for (let at = 1; at <= 25; at++) expect(recordCompleted(store, e, done, at).ok).toBe(true);
    const list = listCompleted(store, e);
    expect(list).toHaveLength(20);
    expect(list.map((x) => x.at)).toEqual(Array.from({ length: 20 }, (_, i) => i + 6));
    expect(list[0]).toMatchObject({ seed: 11, answered: 3, total: 3 });
    expect(list[0]?.result).toEqual(e.getResult(done));
  });

  it("refuses a session that is not complete", () => {
    const e = engine();
    const store = createMemoryStore();
    expect(recordCompleted(store, e, e.createSession({ seed: 1 }), 1)).toMatchObject({ ok: false });
    expect(listCompleted(store, e)).toEqual([]);
  });

  it("drops malformed entries and reads a corrupt list as empty", () => {
    const e = engine();
    const store = createMemoryStore();
    const key = `${sessionKey(config.app.id, config.deck.id)}:completed`;
    const good = { at: 1, seed: 2, answered: 3, total: 3, result: { answered: 3, total: 3, sections: [] } };
    store.set(key, JSON.stringify([good, { ...good, at: "x" }, null, 5, { ...good, result: null }, good]));
    expect(listCompleted(store, e)).toEqual([good, good]);
    store.set(key, "{oops");
    expect(listCompleted(store, e)).toEqual([]);
    store.set(key, "{}");
    expect(listCompleted(store, e)).toEqual([]);
  });
});
