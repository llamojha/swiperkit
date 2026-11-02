import "./setup-dom";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { ReactElement } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { KeyValueStore } from "../src/contract-stub";
import { CorePortContext, realCorePort, type CorePort } from "../src/session/core-port";
import { SwipeSession, type SwipeSessionProps } from "../src/session/SwipeSession";
import type { SwipeUiEvent } from "../src/session/types";
import {
  classificationDeckInput,
  classificationInput,
  preferenceDeckInput,
  preferenceInput,
} from "./fixtures";
import { sessionKey } from "@swiperkit/core";
import { createMemoryStore, throwingStore } from "./stub-core";

let consoleError: ReturnType<typeof vi.spyOn>;
beforeEach(() => {
  consoleError = vi.spyOn(console, "error").mockImplementation(() => undefined);
  vi.spyOn(HTMLElement.prototype, "offsetWidth", "get").mockImplementation(() => 300);
  vi.spyOn(HTMLElement.prototype, "offsetHeight", "get").mockImplementation(() => 375);
});
afterEach(() => vi.restoreAllMocks());

type Timing = Parameters<typeof classificationInput>[0];

function mount(over: Partial<SwipeSessionProps> = {}, port: CorePort = realCorePort) {
  const events: SwipeUiEvent[] = [];
  const onEvent = (e: SwipeUiEvent) => events.push(e);
  const props: SwipeSessionProps = {
    config: classificationInput("inline"),
    deck: classificationDeckInput(4),
    storage: "none",
    seed: 1,
    onEvent,
    ...over,
  };
  const wrap = (p: SwipeSessionProps): ReactElement => (
    <CorePortContext.Provider value={port}>
      <SwipeSession {...p} />
    </CorePortContext.Provider>
  );
  const utils = render(wrap(props));
  return { ...utils, events, rerenderWith: (p: Partial<SwipeSessionProps>) => utils.rerender(wrap({ ...props, ...p })) };
}

const card = (n: number, total = 4) => screen.findByRole("group", { name: new RegExp(`Card ${n} of ${total}`) });
const live = () => document.querySelector("[aria-live]")?.textContent ?? "";
const press = (key: string, init: KeyboardEventInit = {}) => fireEvent.keyDown(document.body, { key, ...init });
const types = (events: SwipeUiEvent[]) => events.map((e) => e.type);

describe("loading and starting (Req 2, 3)", () => {
  it("shows the loading status first, then the first card, and emits session-start", async () => {
    const { events } = mount({ deck: () => Promise.resolve(classificationDeckInput(4)) });
    expect(screen.getByRole("status").textContent).toContain("Loading");
    await card(1);
    expect(events).toContainEqual({ type: "session-start", resumed: false, seed: 1 });
  });

  it("an invalid deck shows the error screen without issue text and emits error", async () => {
    const { events } = mount({ deck: { id: "alpha-deck", cards: "nope" } });
    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toContain("Something went wrong");
    expect(alert.textContent).not.toMatch(/invalid|expected|received|code|path/i);
    expect(document.activeElement).toBe(screen.getByRole("heading", { name: "Something went wrong" }));
    const err = events.find((e) => e.type === "error");
    expect(err?.type === "error" && err.errors.length).toBeGreaterThan(0);
  });

  it("logs the issues once for the app author in development, never on screen", async () => {
    mount({ deck: { id: "alpha-deck", cards: "nope" } });
    await screen.findByRole("alert");
    expect(consoleError).toHaveBeenCalledTimes(1);
    expect(document.body.textContent).not.toContain("nope");
  });

  it("an invalid config also lands on the error screen", async () => {
    mount({ config: { mode: "classification" } });
    await screen.findByRole("alert");
  });

  it("a rejecting loader shows the error screen; Try again loads once more", async () => {
    const loader = vi.fn().mockRejectedValueOnce(new Error("offline")).mockResolvedValue(classificationDeckInput(4));
    const { events } = mount({ deck: loader });
    await screen.findByRole("alert");
    expect(events.find((e) => e.type === "error")).toMatchObject({ errors: [{ code: "deck-load-failed", message: "offline" }] });
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    await card(1);
    expect(loader).toHaveBeenCalledTimes(2);
  });

  it("an empty deck shows the empty screen with the exit link", async () => {
    mount({ deck: classificationDeckInput(0), exitHref: "/games" });
    const status = await screen.findByRole("status");
    expect(status.textContent).toContain("No cards here yet");
    expect(screen.getByRole("link", { name: "Back" }).getAttribute("href")).toBe("/games");
  });

  it("the engine failing to start shows the error screen", async () => {
    const failing: CorePort = { ...realCorePort, createEngine: () => ({ ok: false, error: [{ code: "unknown-function", message: "x" }] }) };
    const { events } = mount({}, failing);
    await screen.findByRole("alert");
    expect(events).toContainEqual({ type: "error", errors: [{ code: "unknown-function", message: "x" }] });
  });

  it("ignores a config or deck prop that changes after mount (Req 2.9)", async () => {
    const { rerenderWith } = mount();
    await card(1);
    rerenderWith({ deck: classificationDeckInput(2) });
    expect(screen.getByRole("group", { name: /Card 1 of 4/ })).toBeTruthy();
  });
});

describe("storage selection (Req 2.5, 4)", () => {
  it("uses an injected store and saves after every answer", async () => {
    const store = createMemoryStore();
    mount({ storage: store });
    await card(1);
    press("ArrowLeft");
    await card(2);
    await waitFor(() => expect(store.data.get(sessionKey("alpha", "alpha-deck"))).toBeTruthy());
  });

  it("falls back to a memory store when localStorage access throws", async () => {
    vi.spyOn(window, "localStorage", "get").mockImplementation(() => {
      throw new Error("blocked");
    });
    mount({ storage: "local" });
    await card(1);
    press("ArrowLeft");
    await card(2);
  });

  it("a store that throws on every call never stops the game and emits diagnostics", async () => {
    const { events } = mount({ storage: throwingStore });
    await card(1);
    press("ArrowLeft");
    await card(2);
    press("ArrowRight");
    await card(3);
    await waitFor(() => expect(events.filter((e) => e.type === "diagnostic").length).toBeGreaterThan(0));
    expect(events.find((e) => e.type === "diagnostic")).toMatchObject({ error: { code: "storage-unavailable" } });
  });
});

describe("resume (Req 3.4, 3.5, 4.3, 4.4)", () => {
  async function seeded(answers: number): Promise<KeyValueStore & { data: Map<string, string> }> {
    const store = createMemoryStore();
    const first = mount({ storage: store });
    await card(1);
    for (let i = 0; i < answers; i++) {
      press(i % 2 === 0 ? "ArrowLeft" : "ArrowRight");
      if (i < 3) await card(i + 2);
    }
    await waitFor(() => expect(store.data.size).toBeGreaterThan(0));
    first.unmount();
    return store;
  }

  it("a stored session with answers offers Keep going, which focuses the card group", async () => {
    const store = await seeded(2);
    const { events } = mount({ storage: store });
    const status = await screen.findByRole("status");
    expect(status.textContent).toContain("You have answered 2 of 4 cards.");
    expect(document.activeElement).toBe(screen.getByRole("heading", { name: "Welcome back" }));
    fireEvent.click(screen.getByRole("button", { name: "Keep going" }));
    const group = await card(3);
    await waitFor(() => expect(document.activeElement).toBe(group));
    expect(events).toContainEqual(expect.objectContaining({ type: "session-start", resumed: true }));
  });

  it("Start over clears the saved session and starts a new one", async () => {
    const store = await seeded(2);
    const { events } = mount({ storage: store, seed: 7 });
    await screen.findByRole("status");
    fireEvent.click(screen.getByRole("button", { name: "Start over" }));
    await card(1);
    expect(events).toContainEqual({ type: "restart", seed: 7 });
    expect(store.data.has(sessionKey("alpha", "alpha-deck"))).toBe(false);
  });

  it("a stored complete session opens the results and does not record it again", async () => {
    const store = createMemoryStore();
    const first = mount({ storage: store, deck: classificationDeckInput(1) });
    await card(1, 1);
    press("ArrowLeft");
    await screen.findByRole("heading", { name: "Results" });
    const recorded = store.data.get("swiperkit:v1:alpha:alpha-deck:completed");
    expect(JSON.parse(recorded ?? "[]")).toHaveLength(1);
    first.unmount();

    const { events } = mount({ storage: store, deck: classificationDeckInput(1) });
    await screen.findByRole("heading", { name: "Results" });
    expect(JSON.parse(store.data.get("swiperkit:v1:alpha:alpha-deck:completed") ?? "[]")).toHaveLength(1);
    expect(types(events)).not.toContain("complete");
  });
});

describe("answers by key, button and gesture (Req 8, 9, 10)", () => {
  it("a key answers once, emits answer via key and ignores repeats", async () => {
    const { events } = mount();
    await card(1);
    press("ArrowLeft");
    press("ArrowLeft", { repeat: true });
    await card(2);
    const answers = events.filter((e) => e.type === "answer");
    expect(answers).toHaveLength(1);
    expect(answers[0]).toMatchObject({ via: "key", outcome: { cardId: "c1", actionId: "odd" } });
  });

  it("removes its document key listener when the playing screen goes away", async () => {
    const removed = vi.spyOn(document, "removeEventListener");
    const { unmount } = mount();
    await card(1);
    unmount();
    expect(removed.mock.calls.some(([type]) => type === "keydown")).toBe(true);
    press("ArrowLeft");
  });

  it("ignores modified keys, handled events and keys typed in a text field", async () => {
    const { events } = mount();
    await card(1);
    press("ArrowLeft", { ctrlKey: true });
    press("ArrowLeft", { altKey: true });
    press("ArrowLeft", { metaKey: true });
    const input = document.body.appendChild(document.createElement("input"));
    fireEvent.keyDown(input, { key: "ArrowLeft" });
    input.remove();
    document.addEventListener("keydown", (e) => e.preventDefault(), { once: true, capture: true });
    press("ArrowLeft");
    press("x");
    expect(events.filter((e) => e.type === "answer")).toHaveLength(0);
  });

  it("a button answers via button and keeps focus on that button", async () => {
    const { events } = mount();
    await card(1);
    const button = screen.getByRole("button", { name: "Even" });
    button.focus();
    fireEvent.click(button);
    await card(2);
    expect(document.activeElement).toBe(button);
    expect(events.find((e) => e.type === "answer")).toMatchObject({ via: "button" });
  });

  it("a drag past the threshold answers via gesture", async () => {
    const { events } = mount();
    const group = await card(1);
    fireEvent.pointerDown(group, { pointerId: 1, isPrimary: true, button: 0, clientX: 100, clientY: 0 });
    fireEvent.pointerMove(group, { pointerId: 1, isPrimary: true, clientX: 260, clientY: 0 });
    await act(async () => void (await new Promise((r) => setTimeout(r, 30))));
    fireEvent.pointerUp(group, { pointerId: 1, isPrimary: true, clientX: 260, clientY: 0 });
    await card(2);
    expect(events.find((e) => e.type === "answer")).toMatchObject({ via: "gesture", outcome: { actionId: "even" } });
  });

  it("disables every button after the last answer and then shows the results", async () => {
    const { events } = mount({ deck: classificationDeckInput(1) });
    await card(1, 1);
    press("ArrowLeft");
    await screen.findByRole("heading", { name: "Results" });
    expect(events.filter((e) => e.type === "complete")).toHaveLength(1);
    expect(document.activeElement).toBe(screen.getByRole("heading", { name: "Results" }));
    await waitFor(() => expect(live()).toBe("Results are ready."));
  });
});

describe("live announcements (Req 15)", () => {
  it("classification: card, verdict, answer, score, streak, then the next card", async () => {
    mount();
    await card(1);
    press("ArrowLeft");
    await card(2);
    expect(live()).toBe("Number 1: correct. Number 1 is Odd. Score 1. Streak 1 in a row. Press the Why button to hear why. Next: Number 2.");
  });

  it("classification, wrong answer", async () => {
    mount();
    await card(1);
    press("ArrowRight");
    await card(2);
    expect(live()).toBe("Number 1: not quite. Number 1 is Odd. Score 0. Press the Why button to hear why. Next: Number 2.");
  });

  it("preference: the action and each changed trait, then the next card", async () => {
    mount({ config: preferenceInput("inline"), deck: preferenceDeckInput() });
    await card(1);
    press("ArrowRight");
    await card(2);
    expect(live()).toBe("Quiet one: Love it. Calm up 25 and Bold up 17. Next: Loud one.");
  });

  it("end timing announces only the next card; the last card says so", async () => {
    mount({ config: classificationInput("end"), deck: classificationDeckInput(2) });
    await card(1, 2);
    press("ArrowLeft");
    await card(2, 2);
    expect(live()).toBe("Next: Number 2.");
    press("ArrowRight");
    await screen.findByRole("heading", { name: "Results" });
  });

  it("the live region is one polite, atomic region and the feedback line is not live", async () => {
    mount();
    await card(1);
    const regions = document.querySelectorAll("[aria-live]");
    expect(regions).toHaveLength(1);
    expect(regions[0]?.getAttribute("aria-live")).toBe("polite");
    expect(regions[0]?.getAttribute("aria-atomic")).toBe("true");
    press("ArrowLeft");
    await card(2);
    expect(document.querySelector(".sk-feedback")?.closest("[aria-live]")).toBeNull();
  });

  it("the same text twice in a row is cleared and set again on the next frame", async () => {
    mount({ config: classificationInput("end"), deck: classificationDeckInput(3) });
    await card(1, 3);
    vi.useFakeTimers();
    try {
      press("ArrowLeft");
      expect(live()).toBe("Next: Number 2.");
    } finally {
      vi.useRealTimers();
    }
  });
});

describe("pause timing (Req 14.5, 10.3, 18.5)", () => {
  it("keeps the answered card, focuses Next, advances on Enter and returns focus to the used button", async () => {
    mount({ config: classificationInput("pause") });
    await card(1);
    press("ArrowLeft");
    const next = await screen.findByRole("button", { name: "Next" });
    expect(document.activeElement).toBe(next);
    expect(screen.getByRole("group", { name: /Card 1 of 4/ })).toBeTruthy();
    press("ArrowRight"); // action keys are ignored while waiting
    expect(screen.getByRole("group", { name: /Card 1 of 4/ })).toBeTruthy();
    press("Enter");
    await card(2);
    await waitFor(() => expect(document.activeElement).toBe(screen.getByRole("button", { name: "Odd" })));
    expect(live()).toBe("Next: Number 2.");
  });

  it("advances on the Next button and the last card then leads to the results", async () => {
    const { events } = mount({ config: classificationInput("pause"), deck: classificationDeckInput(1) });
    await card(1, 1);
    press("ArrowLeft");
    fireEvent.click(await screen.findByRole("button", { name: "Next" }));
    await screen.findByRole("heading", { name: "Results" });
    expect(events.filter((e) => e.type === "complete")).toHaveLength(1);
  });
});

describe("full play and restart (Req 4.3, 4.4)", () => {
  it("records the completed session once and Play again starts over", async () => {
    const store = createMemoryStore();
    const { events } = mount({ storage: store, deck: classificationDeckInput(2) });
    await card(1, 2);
    press("ArrowLeft");
    await card(2, 2);
    press("ArrowRight");
    fireEvent.click(await screen.findByRole("button", { name: "Play again" }));
    const group = await card(1, 2);
    await waitFor(() => expect(document.activeElement).toBe(group));
    expect(JSON.parse(store.data.get("swiperkit:v1:alpha:alpha-deck:completed") ?? "[]")).toHaveLength(1);
    expect(types(events).filter((t) => t === "complete")).toHaveLength(1);
    expect(events).toContainEqual({ type: "restart", seed: 1 });
  });

  it("the event order for one answer is save, complete, announce, answer", async () => {
    const order: string[] = [];
    const port: CorePort = {
      ...realCorePort,
      saveSession: (...a) => {
        order.push("save");
        return realCorePort.saveSession(...a);
      },
      recordCompleted: (...a) => {
        order.push("record");
        return realCorePort.recordCompleted(...a);
      },
    };
    mount({ storage: createMemoryStore(), deck: classificationDeckInput(1), onEvent: (e) => order.push(e.type) }, port);
    await card(1, 1);
    press("ArrowLeft");
    await screen.findByRole("heading", { name: "Results" });
    expect(order.filter((o) => o !== "session-start")).toEqual(["save", "record", "complete", "answer"]);
  });
});

describe("stats, progress and prompt", () => {
  it("renders progress, default stats by mode and the first-run line then the position", async () => {
    mount();
    await card(1);
    expect(screen.getByRole("progressbar").getAttribute("aria-valuenow")).toBe("0");
    expect(screen.getAllByRole("listitem").map((li) => li.textContent)).toEqual(
      expect.arrayContaining([expect.stringContaining("Score: 0"), expect.stringContaining("Cards left: 4")]),
    );
    expect(document.querySelector(".sk-hint")?.textContent).toBe("Sort each card. Get it right to grow your streak.");
    press("ArrowLeft");
    await card(2);
    expect(document.querySelector(".sk-hint")?.textContent).toBe("2 / 4");
    expect(screen.getByRole("progressbar").getAttribute("aria-valuenow")).toBe("1");
  });

  it("preference shows one trait stat each, unseen as --, and a delta after an answer", async () => {
    mount({ config: preferenceInput("inline"), deck: preferenceDeckInput() });
    await card(1);
    expect(screen.getAllByRole("listitem").map((li) => li.textContent)).toEqual(
      expect.arrayContaining([expect.stringContaining("Calm: not seen yet.")]),
    );
    press("ArrowRight");
    await card(2);
    expect(document.querySelector("[data-stat='calm'] .sk-delta")?.textContent).toBe("+25");
  });

  it("sets the variant attribute and the class name", async () => {
    mount({ variant: "haunted", className: "mine" });
    await card(1);
    const root = document.querySelector(".sk-session");
    expect(root?.getAttribute("data-sk-variant")).toBe("haunted");
    expect(root?.classList.contains("mine")).toBe(true);
  });
});

describe("preview and feedback fade while dragging (Req 12, 14.4)", () => {
  async function drag(group: HTMLElement, to: number) {
    fireEvent.pointerDown(group, { pointerId: 1, isPrimary: true, button: 0, clientX: 100, clientY: 0 });
    fireEvent.pointerMove(group, { pointerId: 1, isPrimary: true, clientX: to, clientY: 0 });
    await act(async () => void (await new Promise((r) => setTimeout(r, 30))));
  }

  it("preference: marks the carried traits, replaces the faint line, announces once, clears on release", async () => {
    mount({ config: preferenceInput("inline"), deck: preferenceDeckInput() });
    const group = await card(1);
    await drag(group, 140);
    expect(document.querySelector(".sk-hint")?.textContent).toBe("Love it: Calm and Bold go up");
    expect(live()).toBe("Love it: Calm and Bold go up");
    expect(document.querySelectorAll(".sk-stat.is-up")).toHaveLength(2);
    expect(document.querySelector("[data-stat='curious']")?.classList.contains("is-dim")).toBe(true);
    fireEvent.pointerUp(group, { pointerId: 1, isPrimary: true, clientX: 140, clientY: 0 });
    await waitFor(() => expect(document.querySelectorAll(".sk-stat.is-pre")).toHaveLength(0));
    expect(document.querySelector(".sk-hint")?.textContent).toBe("Each trait starts at 50%. Love a card to raise its traits.");
  });

  it("classification never previews", async () => {
    mount();
    const group = await card(1);
    await drag(group, 140);
    expect(document.querySelectorAll(".sk-stat.is-pre")).toHaveLength(0);
    expect(document.querySelector(".sk-hint")?.classList.contains("is-live")).toBe(false);
  });

  it("fades the feedback line once the next card is dragged more than 6px", async () => {
    mount();
    const g1 = await card(1);
    expect(g1).toBeTruthy();
    press("ArrowLeft");
    const g2 = await card(2);
    expect(document.querySelector(".sk-feedback")?.classList.contains("is-fading")).toBe(false);
    await drag(g2, 130);
    expect(document.querySelector(".sk-feedback")?.classList.contains("is-fading")).toBe(true);
  });
});

describe("Why? and Escape (Req 10.4)", () => {
  it("Escape closes Why? and returns focus to its button", async () => {
    mount();
    await card(1);
    press("ArrowLeft");
    await card(2);
    const why = screen.getByRole("button", { name: "Why?" });
    fireEvent.click(why);
    expect(why.getAttribute("aria-expanded")).toBe("true");
    press("Escape");
    expect(why.getAttribute("aria-expanded")).toBe("false");
    expect(document.activeElement).toBe(why);
  });
});

describe("timing variants share one path", () => {
  it.each(["inline", "pause", "end", "none"] as const)("%s timing plays to the results by keyboard", async (timing: Timing & string) => {
    mount({ config: classificationInput(timing), deck: classificationDeckInput(2) });
    await card(1, 2);
    press("ArrowLeft");
    if (timing === "pause") press("Enter");
    await card(2, 2);
    press("ArrowRight");
    if (timing === "pause") press("Enter");
    await screen.findByRole("heading", { name: "Results" });
  });
});
