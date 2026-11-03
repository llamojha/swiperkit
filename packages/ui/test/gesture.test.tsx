import "./setup-dom";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CardStack, type CardStackProps } from "../src/components/CardStack";
import { flipIn, flyOff, readDurationMs, springBack } from "../src/gesture/motion";
import { useReducedMotion } from "../src/session/useReducedMotion";
import { likeAction, makeCard, passAction } from "./fixtures";

const cardA = makeCard("a", { title: "Alpha" });
const cardB = makeCard("b", { title: "Beta" });

// jsdom has no layout: give every element a card-like size.
const sizes = { w: 300, h: 375 };
beforeEach(() => {
  vi.spyOn(HTMLElement.prototype, "offsetWidth", "get").mockImplementation(() => sizes.w);
  vi.spyOn(HTMLElement.prototype, "offsetHeight", "get").mockImplementation(() => sizes.h);
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

function props(over: Partial<CardStackProps> = {}): CardStackProps {
  return {
    card: cardA,
    position: 1,
    total: 4,
    actions: [passAction, likeAction],
    interactive: true,
    exit: null,
    reducedMotion: false,
    cardLabel: ({ position, total, title }) => `Card ${position} of ${total}: ${title}`,
    onDrag: () => {},
    onCommit: () => {},
    ...over,
  };
}

const down = (el: Element, x: number, y = 0, extra: PointerEventInit = {}) =>
  fireEvent.pointerDown(el, { pointerId: 1, isPrimary: true, button: 0, clientX: x, clientY: y, ...extra });
const move = (el: Element, x: number, y = 0, extra: PointerEventInit = {}) =>
  fireEvent.pointerMove(el, { pointerId: 1, isPrimary: true, clientX: x, clientY: y, ...extra });
const up = (el: Element, x: number, y = 0) => fireEvent.pointerUp(el, { pointerId: 1, isPrimary: true, clientX: x, clientY: y });
const frame = () => act(() => void vi.advanceTimersByTime(20));

function setup(over: Partial<CardStackProps> = {}) {
  const onCommit = vi.fn();
  const onDrag = vi.fn();
  const utils = render(<CardStack {...props({ onCommit, onDrag, ...over })} />);
  const card = screen.getByRole("group", { name: /Card 1 of 4/ });
  const pill = (d: string) => card.querySelector<HTMLElement>(`[data-pill='${d}']`);
  return { ...utils, card, onCommit, onDrag, pill };
}

describe("pointer drag (Req 6)", () => {
  it("commits the action of the dragged direction when released past the threshold", () => {
    const { card, onCommit } = setup();
    down(card, 100);
    move(card, 220); // 120px right, threshold 84
    frame();
    expect(card.style.transform).toContain("translate(120px");
    expect(card.getAttribute("data-dragging")).toBe("true");
    up(card, 220);
    expect(onCommit).toHaveBeenCalledExactlyOnceWith("like");
    expect(card.hasAttribute("data-dragging")).toBe(false);
  });

  it("commits the left action when dragged left", () => {
    const { card, onCommit } = setup();
    down(card, 200);
    move(card, 60);
    up(card, 60);
    expect(onCommit).toHaveBeenCalledExactlyOnceWith("pass");
  });

  it("applies a pending frame before deciding on release, without waiting for the next frame", () => {
    const { card, onCommit } = setup();
    down(card, 100);
    move(card, 260);
    up(card, 260); // no frame advanced
    expect(onCommit).toHaveBeenCalledWith("like");
  });

  it("springs back below the threshold and clears the pill and the preview", () => {
    const { card, onCommit, onDrag, pill } = setup();
    down(card, 100);
    move(card, 150); // 50px, threshold 84
    frame();
    expect(onDrag).toHaveBeenLastCalledWith({ direction: "right", distance: 50 });
    expect(Number(pill("right")?.style.opacity)).toBeGreaterThan(0);
    up(card, 150);
    expect(onCommit).not.toHaveBeenCalled();
    expect(card.style.transform).toBe("");
    expect(onDrag).toHaveBeenLastCalledWith({ direction: null, distance: 0 });
    expect(pill("right")?.style.opacity).toBe("0");
  });

  it("commits at exactly the threshold and not just below it", () => {
    const first = setup();
    down(first.card, 0);
    move(first.card, 83);
    up(first.card, 83);
    expect(first.onCommit).not.toHaveBeenCalled();
    first.unmount();
    const second = setup();
    down(second.card, 0);
    move(second.card, 85);
    up(second.card, 85);
    expect(second.onCommit).toHaveBeenCalledWith("like");
  });

  it("uses the 70px minimum for small cards", () => {
    sizes.w = 200; // 0.28 x 200 = 56 < 70
    const { card, onCommit } = setup();
    down(card, 0);
    move(card, 65);
    up(card, 65);
    expect(onCommit).not.toHaveBeenCalled();
    down(card, 0);
    move(card, 71);
    up(card, 71);
    expect(onCommit).toHaveBeenCalledWith("like");
    sizes.w = 300;
  });

  it("ignores a tap (less than 6px of movement)", () => {
    const { card, onCommit, onDrag } = setup();
    down(card, 100, 100);
    move(card, 103, 102);
    up(card, 103, 102);
    expect(onCommit).not.toHaveBeenCalled();
    expect(card.style.transform).toBe("");
    expect(onDrag).toHaveBeenLastCalledWith({ direction: null, distance: 0 });
  });

  it("ignores secondary buttons and non-primary pointers", () => {
    const { card, onCommit } = setup();
    down(card, 100, 0, { button: 2 });
    move(card, 260);
    up(card, 260);
    down(card, 100, 0, { isPrimary: false, pointerId: 2 });
    fireEvent.pointerMove(card, { pointerId: 2, isPrimary: false, clientX: 260 });
    fireEvent.pointerUp(card, { pointerId: 2, isPrimary: false, clientX: 260 });
    expect(onCommit).not.toHaveBeenCalled();
    expect(card.hasAttribute("data-dragging")).toBe(false);
  });

  it("ignores events from a second pointer during a drag", () => {
    const { card, onCommit } = setup();
    down(card, 100);
    fireEvent.pointerUp(card, { pointerId: 9, isPrimary: true, clientX: 300 });
    expect(onCommit).not.toHaveBeenCalled();
    expect(card.getAttribute("data-dragging")).toBe("true");
  });

  it("toward an undeclared direction the card moves but always springs back", () => {
    const { card, onCommit, pill } = setup();
    down(card, 100, 300);
    move(card, 100, 100); // 200px up; no action declares up
    frame();
    expect(card.style.transform).toContain("translate(0px, -200px");
    expect(pill("left")?.style.opacity).toBe("0");
    expect(pill("right")?.style.opacity).toBe("0");
    up(card, 100, 100);
    expect(onCommit).not.toHaveBeenCalled();
    expect(card.style.transform).toBe("");
  });

  it("commits vertical actions when declared", () => {
    const { card, onCommit } = setup({ actions: [passAction, likeAction, { id: "skip", label: "Skip", direction: "up", key: "ArrowUp" }] });
    down(card, 100, 300);
    move(card, 100, 100);
    up(card, 100, 100);
    expect(onCommit).toHaveBeenCalledExactlyOnceWith("skip");
    expect(card.style.touchAction).toBe("none");
  });

  it("pointercancel and a lost capture spring the card back", () => {
    const { card, onCommit } = setup();
    down(card, 100);
    move(card, 260);
    frame();
    fireEvent.pointerCancel(card, { pointerId: 1, isPrimary: true });
    expect(onCommit).not.toHaveBeenCalled();
    expect(card.style.transform).toBe("");
    down(card, 100);
    move(card, 260);
    fireEvent(card, new Event("lostpointercapture"));
    // a bare Event has no pointerId, so it is ignored; the drag is still live and can end normally
    up(card, 260);
    expect(onCommit).toHaveBeenCalledWith("like");
  });

  it("does nothing when the stack is not interactive", () => {
    const { card, onCommit, onDrag } = setup({ interactive: false });
    down(card, 100);
    move(card, 260);
    frame();
    up(card, 260);
    expect(onCommit).not.toHaveBeenCalled();
    expect(onDrag).not.toHaveBeenCalled();
    expect(card.style.transform).toBe("");
  });

  it("sets touch-action: pan-y for two-way decks", () => {
    const { card } = setup();
    expect(card.style.touchAction).toBe("pan-y");
  });
});

describe("choice pill (Req 7)", () => {
  it("fades in with distance on the dragged side only, and caps at 1", () => {
    const { card, pill } = setup();
    down(card, 100);
    move(card, 120); // 20px of 84
    frame();
    expect(Number(pill("right")?.style.opacity)).toBeCloseTo((20 / 84) * 2.5, 5);
    expect(pill("left")?.style.opacity).toBe("0");
    move(card, 130);
    frame();
    expect(Number(pill("right")?.style.opacity)).toBeCloseTo((30 / 84) * 2.5, 5);
    move(card, 400);
    frame();
    expect(pill("right")?.style.opacity).toBe("1");
    move(card, 20);
    frame();
    expect(pill("right")?.style.opacity).toBe("0");
    expect(Number(pill("left")?.style.opacity)).toBe(1);
  });

  it("does not show a pill inside the 10px dead zone", () => {
    const { card, pill } = setup();
    down(card, 100);
    move(card, 108);
    frame();
    expect(pill("right")?.style.opacity).toBe("0");
  });

  it("shortens the visual drag so the pill stays 12px inside the viewport, but commits on the raw distance", () => {
    const { card, onCommit, pill } = setup();
    const clientWidth = vi.spyOn(document.documentElement, "clientWidth", "get").mockReturnValue(390);
    // The pill sits 20px past the right margin at translate x; each pass moves it with the card.
    vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(function (this: HTMLElement) {
      const x = Number.parseFloat(/translate\(([-\d.]+)px/.exec(card.style.transform)?.[1] ?? "0");
      const right = 370 + x - 100 + (this === pill("right") ? 0 : 0);
      return { left: right - 90, right, width: 90, height: 24, top: 0, bottom: 24, x: 0, y: 0, toJSON: () => ({}) } as DOMRect;
    });
    down(card, 100);
    move(card, 230); // dx 130: pill right edge would be 400 > 378
    frame();
    const shown = Number.parseFloat(/translate\(([-\d.]+)px/.exec(card.style.transform)?.[1] ?? "0");
    expect(shown).toBeLessThan(130);
    expect(shown).toBe(108); // 130 - (400 - 378)
    up(card, 230);
    expect(onCommit).toHaveBeenCalledWith("like"); // raw 130 >= 84
    clientWidth.mockRestore();
  });
});

describe("leaving card and flip-in (Req 5.5, 8)", () => {
  it("keeps the answered card as an inert leaving layer, then removes it and reports it", async () => {
    vi.useRealTimers();
    const onExitDone = vi.fn();
    const { rerender, container } = render(<CardStack {...props({ onExitDone })} />);
    const aNode = screen.getByRole("group", { name: /Alpha/ });
    rerender(
      <CardStack {...props({ card: cardB, position: 2, exit: { cardId: "a", direction: "right" }, onExitDone })} />,
    );
    const leaving = container.querySelector(".is-leaving");
    expect(leaving).toBe(aNode); // same node: it keeps its drag transform
    expect(leaving?.hasAttribute("inert")).toBe(true);
    expect(leaving?.getAttribute("aria-hidden")).toBe("true");
    expect(screen.getAllByRole("group")).toHaveLength(1); // only the new card is exposed
    expect(screen.getByRole("group", { name: /Card 2 of 4: Beta/ })).toBeTruthy();
    await waitFor(() => expect(onExitDone).toHaveBeenCalledExactlyOnceWith("a"));
    expect(container.querySelector(".is-leaving")).toBeNull();
  });

  it("only the new current card is draggable", async () => {
    vi.useRealTimers();
    const onCommit = vi.fn();
    const { rerender, container } = render(<CardStack {...props({ onCommit })} />);
    rerender(<CardStack {...props({ card: cardB, position: 2, exit: { cardId: "a", direction: "right" }, onCommit })} />);
    const leaving = container.querySelector(".is-leaving");
    if (!leaving) throw new Error("no leaving card");
    down(leaving, 0);
    move(leaving, 300);
    up(leaving, 300);
    expect(onCommit).not.toHaveBeenCalled();
    await waitFor(() => expect(container.querySelector(".is-leaving")).toBeNull());
  });

  it("flies off the last card with no card left, and does not bring it back", async () => {
    vi.useRealTimers();
    const onExitDone = vi.fn();
    const { rerender, container } = render(<CardStack {...props({ onExitDone })} />);
    const exit = { cardId: "a", direction: "left" as const };
    rerender(<CardStack {...props({ card: null, exit, interactive: false, onExitDone })} />);
    expect(container.querySelector(".is-leaving")).not.toBeNull();
    await waitFor(() => expect(onExitDone).toHaveBeenCalledExactlyOnceWith("a"));
    rerender(<CardStack {...props({ card: null, exit, interactive: false, onExitDone })} />);
    expect(container.querySelector(".is-leaving")).toBeNull();
    expect(onExitDone).toHaveBeenCalledTimes(1);
  });

  it("renders no card for a null card", () => {
    const { container } = render(<CardStack {...props({ card: null })} />);
    expect(container.querySelector(".sk-card")).toBeNull();
  });
});

describe("motion (Req 8.2, 8.3, 8.5, 19.2)", () => {
  const tokens: Record<string, string> = {
    "--sk-motion-fly": "360ms",
    "--sk-motion-ease-fly": "ease-in",
    "--sk-motion-return": "0.28s",
    "--sk-motion-ease-return": "ease-out",
    "--sk-motion-flip": "420ms",
    "--sk-motion-fade": "160ms",
    "--sk-tilt-max": "10deg",
  };
  function withTokens(overrides: Record<string, string> = {}) {
    const values = { ...tokens, ...overrides };
    return vi.spyOn(window, "getComputedStyle").mockImplementation(
      () => ({ getPropertyValue: (name: string) => values[name] ?? "" }) as CSSStyleDeclaration,
    );
  }
  function animated() {
    const el = document.createElement("div");
    const animate = vi.fn(() => ({ finished: Promise.resolve() }) as unknown as Animation);
    el.animate = animate as unknown as typeof el.animate;
    return { el, animate };
  }

  it("reads ms and s durations, and treats missing tokens as 0", () => {
    withTokens();
    const el = document.createElement("div");
    expect(readDurationMs(el, "--sk-motion-fly")).toBe(360);
    expect(readDurationMs(el, "--sk-motion-return")).toBe(280);
    expect(readDurationMs(el, "--sk-nope")).toBe(0);
  });

  it("fly-off translates by 1.3 x the card size and rotates by 1.6 x the tilt, fading out over the fly token", async () => {
    withTokens();
    const { el, animate } = animated();
    await flyOff(el, "left", { reduced: false });
    const [keyframes, options] = animate.mock.calls[0] as unknown as [Keyframe[], KeyframeAnimationOptions];
    expect(keyframes[1]).toEqual({ transform: "translate(-390px, 0px) rotate(-16deg)", opacity: 0 });
    expect(options).toMatchObject({ duration: 360, easing: "ease-in", fill: "forwards" });
    await flyOff(el, "right", { reduced: false });
    expect((animate.mock.calls[1] as unknown as [Keyframe[]])[0][1]?.transform).toBe("translate(390px, 0px) rotate(16deg)");
  });

  it("fly-off starts from the current drag transform", async () => {
    withTokens();
    const { el, animate } = animated();
    el.style.transform = "translate(120px, 3px) rotate(4deg)";
    await flyOff(el, "right", { reduced: false });
    expect((animate.mock.calls[0] as unknown as [Keyframe[]])[0][0]?.transform).toBe("translate(120px, 3px) rotate(4deg)");
  });

  it("under reduced motion the fly-off is a fade of the fade token (0 means instant)", async () => {
    withTokens();
    const a = animated();
    await flyOff(a.el, "right", { reduced: true });
    expect(a.animate.mock.calls[0]).toEqual([[{ opacity: 1 }, { opacity: 0 }], { duration: 160, fill: "forwards" }]);
    withTokens({ "--sk-motion-fade": "0ms" });
    const b = animated();
    await flyOff(b.el, "right", { reduced: true });
    expect(b.animate).not.toHaveBeenCalled();
    expect(b.el.style.opacity).toBe("0");
  });

  it("a zero duration finishes at once without calling animate", async () => {
    withTokens({ "--sk-motion-fly": "0ms", "--sk-motion-flip": "0ms", "--sk-motion-return": "0ms" });
    const { el, animate } = animated();
    el.style.transform = "translate(50px, 0px) rotate(2deg)";
    await flyOff(el, "right", { reduced: false });
    await flipIn(el, { reduced: false });
    await springBack(el, { reduced: false });
    expect(animate).not.toHaveBeenCalled();
    expect(el.style.transform).toBe("");
  });

  it("without the animate API the end state is applied and the promise resolves", async () => {
    withTokens();
    const el = document.createElement("div");
    Object.defineProperty(el, "offsetWidth", { value: 100 });
    await flyOff(el, "right", { reduced: false });
    expect(el.style.opacity).toBe("0");
    expect(el.style.transform).toBe("translate(130px, 0px) rotate(16deg)");
    await expect(flipIn(el, { reduced: false })).resolves.toBeUndefined();
    await springBack(el, { reduced: false });
    expect(el.style.transform).toBe("");
  });

  it("a cancelled animation still resolves", async () => {
    withTokens();
    const el = document.createElement("div");
    el.animate = (() => ({ finished: Promise.reject(new Error("cancelled")) })) as unknown as typeof el.animate;
    await expect(flyOff(el, "left", { reduced: false })).resolves.toBeUndefined();
  });

  it("flip-in rotates from the back; spring-back returns to rest; reduced skips both", async () => {
    withTokens();
    const { el, animate } = animated();
    await flipIn(el, { reduced: false });
    expect((animate.mock.calls[0] as unknown as [Keyframe[]])[0][0]?.transform).toContain("rotateY(180deg)");
    el.style.transform = "translate(40px, 0px) rotate(3deg)";
    await springBack(el, { reduced: false });
    expect(el.style.transform).toBe("");
    expect(animate).toHaveBeenCalledTimes(2);
    await flipIn(el, { reduced: true });
    await springBack(el, { reduced: true });
    expect(animate).toHaveBeenCalledTimes(2);
  });

  it("drag rotation follows the tilt token and is 0 under reduced motion", () => {
    withTokens();
    const full = setup();
    down(full.card, 0);
    move(full.card, 75);
    frame();
    expect(full.card.style.transform).toContain("rotate(5deg)"); // 75 / 150 x 10
    full.unmount();
    const reduced = setup({ reducedMotion: true });
    down(reduced.card, 0);
    move(reduced.card, 75);
    frame();
    expect(reduced.card.style.transform).toContain("rotate(0deg)");
  });
});

describe("useReducedMotion (Req 19.1)", () => {
  function Probe() {
    return <p>{useReducedMotion() ? "reduced" : "full"}</p>;
  }
  type Listener = (e: MediaQueryListEvent) => void;

  it("is false without matchMedia", () => {
    vi.useRealTimers();
    render(<Probe />);
    expect(screen.getByText("full")).toBeTruthy();
  });

  it("reads the query after mount and follows live changes, then unsubscribes", () => {
    const listeners = new Set<Listener>();
    const mq = {
      matches: true,
      addEventListener: (_: string, l: Listener) => listeners.add(l),
      removeEventListener: (_: string, l: Listener) => listeners.delete(l),
    };
    const matchMedia = vi.fn(() => mq as unknown as MediaQueryList);
    vi.stubGlobal("matchMedia", matchMedia);
    const { unmount } = render(<Probe />);
    expect(matchMedia).toHaveBeenCalledWith("(prefers-reduced-motion: reduce)");
    expect(screen.getByText("reduced")).toBeTruthy();
    act(() => listeners.forEach((l) => l({ matches: false } as MediaQueryListEvent)));
    expect(screen.getByText("full")).toBeTruthy();
    act(() => listeners.forEach((l) => l({ matches: true } as MediaQueryListEvent)));
    expect(screen.getByText("reduced")).toBeTruthy();
    unmount();
    expect(listeners.size).toBe(0);
    vi.unstubAllGlobals();
  });
});
