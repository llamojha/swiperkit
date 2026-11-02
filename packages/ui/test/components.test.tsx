import "./setup-dom";
import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { ActionBar } from "../src/components/ActionBar";
import { Card } from "../src/components/Card";
import { Feedback } from "../src/components/Feedback";
import { keyLabel } from "../src/components/KeyCap";
import { Progress } from "../src/components/Progress";
import { Prompt } from "../src/components/Prompt";
import { StatRow } from "../src/components/StatRow";
import { StateScreen } from "../src/components/StateScreen";
import { ThemeVariantToggle } from "../src/components/ThemeVariantToggle";
import { resolveCopy } from "../src/copy/copy";
import { DELTA_HOLD_MS } from "../src/views/deltas";
import type { FeedbackView } from "../src/views/feedback";
import { buildStats, decorateStats } from "../src/views/stats";
import { classificationConfig, leftAction, makeCard, rightAction } from "./fixtures";

const copy = resolveCopy({});

describe("Card", () => {
  const card = makeCard("c1", { title: "Number 1", description: "A plain one", glyph: "1" });
  const base = { card, position: 1, total: 4, label: "Card 1 of 4: Number 1", actions: [leftAction, rightAction], pill: null };

  it("is a named group described as a card", () => {
    render(<Card {...base} />);
    const group = screen.getByRole("group", { name: "Card 1 of 4: Number 1" });
    expect(group.getAttribute("aria-roledescription")).toBe("card");
    expect(group.tabIndex).toBe(-1);
  });

  it("renders the title and description, and hides the glyph from assistive technology", () => {
    render(<Card {...base} />);
    expect(screen.getByText("Number 1").textContent).toBe("Number 1");
    expect(screen.getByText("A plain one")).toBeTruthy();
    expect(screen.getByText("1").closest("[aria-hidden='true']")).not.toBeNull();
  });

  it("uses image.alt, and an empty alt for a decorative image", () => {
    const { rerender, container } = render(<Card {...base} card={{ ...card, image: { src: "/a.png", alt: "A cat" } }} />);
    expect(screen.getByRole("img", { name: "A cat" })).toBeTruthy();
    rerender(<Card {...base} card={{ ...card, image: { src: "/a.png", alt: "" } }} />);
    expect(container.querySelector("img")?.getAttribute("alt")).toBe("");
  });

  it("renders the cardFace slot with card, position and total, inside the card group", () => {
    const Face = vi.fn(({ card: c, position, total }: { card: { title: string }; position: number; total: number }) => (
      <p>{`slot ${c.title} ${position}/${total}`}</p>
    ));
    render(<Card {...base} face={Face} />);
    expect(within(screen.getByRole("group")).getByText("slot Number 1 1/4")).toBeTruthy();
    expect(screen.queryByText("A plain one")).toBeNull();
  });

  it("hides the back face and the choice pills from assistive technology", () => {
    const { container } = render(<Card {...base} back={() => <i data-testid="mark" />} />);
    expect(container.querySelector(".sk-back")?.getAttribute("aria-hidden")).toBe("true");
    expect(container.querySelector("[data-testid='mark']")).not.toBeNull();
    const pills = [...container.querySelectorAll<HTMLElement>(".sk-pill")];
    expect(pills.map((p) => p.getAttribute("aria-hidden"))).toEqual(["true", "true"]);
  });

  it("shows only the dragged pill, at the given opacity, on the inner edge", () => {
    const { container } = render(<Card {...base} pill={{ direction: "right", opacity: 0.6 }} />);
    const right = container.querySelector<HTMLElement>("[data-pill='right']");
    const left = container.querySelector<HTMLElement>("[data-pill='left']");
    expect(right?.style.opacity).toBe("0.6");
    expect(left?.style.opacity).toBe("0");
    expect(right?.className).toContain("sk-pill--right");
  });

  it("sets touch-action by the declared directions", () => {
    const { rerender } = render(<Card {...base} />);
    expect(screen.getByRole("group").style.touchAction).toBe("pan-y");
    rerender(<Card {...base} actions={[leftAction, rightAction, { id: "u", label: "Up", direction: "up", key: "ArrowUp" }]} />);
    expect(screen.getByRole("group").style.touchAction).toBe("none");
  });

  it("a leaving card is inert and hidden from assistive technology", () => {
    const { container } = render(<Card {...base} leaving />);
    const el = container.querySelector(".sk-card");
    expect(el?.hasAttribute("inert")).toBe(true);
    expect(el?.getAttribute("aria-hidden")).toBe("true");
    expect(screen.queryByRole("group")).toBeNull();
  });
});

describe("ActionBar", () => {
  const actions = [rightAction, leftAction, { id: "u", label: "Maybe", direction: "up" as const, key: "u", hint: "ask later" }];

  it("renders one button per action, named by its label, with its key shortcut, in direction order", () => {
    render(<ActionBar actions={actions} available={["odd", "even", "u"]} disabled={false} sublabel={() => null} onAction={() => {}} />);
    const buttons = screen.getAllByRole("button");
    expect(buttons.map((b) => b.getAttribute("aria-label"))).toEqual(["Odd", "Maybe", "Even"]);
    for (const a of actions) {
      const b = screen.getByRole("button", { name: a.label });
      expect(b.getAttribute("aria-keyshortcuts")).toBe(a.key);
      expect(b.tagName).toBe("BUTTON");
      expect(b.getAttribute("type")).toBe("button");
    }
  });

  it("prints key caps hidden from assistive technology", () => {
    const { container } = render(<ActionBar actions={actions} available={["odd", "even", "u"]} disabled={false} sublabel={() => null} onAction={() => {}} />);
    const caps = [...container.querySelectorAll("kbd")];
    expect(caps.map((k) => k.textContent)).toEqual(["\u2190", "U", "\u2192"]);
    expect(caps.every((k) => k.getAttribute("aria-hidden") === "true")).toBe(true);
  });

  it("formats key caps: arrows, single characters upper-cased, other keys by name", () => {
    expect([keyLabel("ArrowUp"), keyLabel("a"), keyLabel(" "), keyLabel("Home")]).toEqual(["\u2191", "A", "Space", "Home"]);
  });

  it("links the sublabel with aria-describedby without changing the name", () => {
    render(<ActionBar actions={actions} available={["odd", "even", "u"]} disabled={false} sublabel={(a) => (a.id === "odd" ? "not every day" : null)} onAction={() => {}} />);
    const odd = screen.getByRole("button", { name: "Odd" });
    const id = odd.getAttribute("aria-describedby");
    expect(id).toBeTruthy();
    expect(document.getElementById(id ?? "")?.textContent).toBe("not every day");
    expect(screen.getByRole("button", { name: "Even" }).getAttribute("aria-describedby")).toBeNull();
  });

  it("disables unavailable actions, and every action when disabled", () => {
    const { rerender } = render(<ActionBar actions={actions} available={["odd"]} disabled={false} sublabel={() => null} onAction={() => {}} />);
    expect((screen.getByRole("button", { name: "Odd" }) as HTMLButtonElement).disabled).toBe(false);
    expect((screen.getByRole("button", { name: "Even" }) as HTMLButtonElement).disabled).toBe(true);
    rerender(<ActionBar actions={actions} available={["odd", "even", "u"]} disabled sublabel={() => null} onAction={() => {}} />);
    expect(screen.getAllByRole("button").every((b) => (b as HTMLButtonElement).disabled)).toBe(true);
  });

  it("calls onAction with the action id", () => {
    const onAction = vi.fn();
    render(<ActionBar actions={actions} available={["odd", "even", "u"]} disabled={false} sublabel={() => null} onAction={onAction} />);
    fireEvent.click(screen.getByRole("button", { name: "Even" }));
    expect(onAction).toHaveBeenCalledWith("even");
  });
});

describe("StatRow", () => {
  const stats = decorateStats(
    buildStats({
      specs: [{ kind: "points" }, { kind: "trait", trait: "calm" }, { kind: "trait", trait: "bold" }],
      counters: { points: 3, streak: 0, bestStreak: 0 },
      progress: { answered: 0, total: 4 },
      traitScores: [
        { trait: "calm", label: "Calm", raw: 1, exposure: 1, seen: true, score: 0.75, percent: 75 },
        { trait: "bold", label: "Bold", raw: 0, exposure: 0, seen: false, score: 0.5, percent: 50 },
      ],
      copy,
    }),
    {},
  );

  it("is a named list whose stats are focusable and expose one sentence each", () => {
    render(<StatRow stats={stats} label="Your progress" reducedMotion={false} />);
    const list = screen.getByRole("list", { name: "Your progress" });
    const items = within(list).getAllByRole("listitem");
    expect(items.map((i) => i.textContent?.includes("Score: 3"))).toEqual([true, false, false]);
    expect(items.every((i) => i.tabIndex === 0)).toBe(true);
    expect(screen.getByText("Calm: 75 percent. 50 percent is neutral.")).toBeTruthy();
    expect(screen.getByText("Bold: not seen yet.")).toBeTruthy();
  });

  it("hides the visible icon, value and label, which stay on screen", () => {
    const { container } = render(<StatRow stats={stats} label="Your progress" reducedMotion={false} />);
    for (const visual of container.querySelectorAll(".sk-stat-visual")) expect(visual.getAttribute("aria-hidden")).toBe("true");
    const vals = [...container.querySelectorAll(".sk-val")].map((e) => e.textContent);
    const labs = [...container.querySelectorAll(".sk-lab")].map((e) => e.textContent);
    expect(vals).toEqual(["3", "75%", "--"]);
    expect(labs).toEqual(["Score", "Calm", "Bold"]);
  });

  it("gives every column an icon: a dot for counters, a gauge for traits, or the slot", () => {
    const { container, rerender } = render(<StatRow stats={stats} label="L" reducedMotion={false} />);
    expect(container.querySelectorAll(".sk-dot").length).toBe(1);
    expect(container.querySelectorAll(".sk-gauge").length).toBe(2);
    expect(container.querySelector<HTMLElement>(".sk-gauge-fill")?.style.height).toBe("75%");
    rerender(<StatRow stats={stats} label="L" reducedMotion={false} icon={({ stat }) => <b data-icon={stat.id} />} />);
    expect(container.querySelectorAll("[data-icon]").length).toBe(3);
  });

  it("marks previewed stats with arrows by strength, dims the rest and keeps direction in the markup", () => {
    const marked = decorateStats(stats, {
      preview: new Map([
        ["calm", { direction: "up" as const, strength: 3 as const }],
      ]),
    });
    const { container } = render(<StatRow stats={marked} label="L" reducedMotion={false} />);
    expect(container.querySelector(".sk-stats")?.className).toContain("has-pre");
    const calm = container.querySelector("[data-stat='calm']");
    expect(calm?.className).toContain("is-up");
    expect(calm?.querySelectorAll(".sk-arrow").length).toBe(2);
    expect(container.querySelector("[data-stat='bold']")?.className).toContain("is-dim");
    expect(container.querySelector("[data-stat='calm'] .sk-pre")?.getAttribute("aria-hidden")).toBeNull();
  });

  it("shows a delta and pulses the icon only without reduced motion", () => {
    const changed = decorateStats(stats, { deltas: new Map([["calm", { value: -6, key: 1 }]]), pulseKeys: { calm: 1 } });
    const { container, rerender } = render(<StatRow stats={changed} label="L" reducedMotion={false} />);
    expect(container.querySelector("[data-stat='calm'] .sk-delta")?.textContent).toBe("\u22126");
    expect(container.querySelector("[data-stat='calm'] .sk-ico")?.className).toContain("is-pulse");
    rerender(<StatRow stats={changed} label="L" reducedMotion />);
    expect(container.querySelector("[data-stat='calm'] .sk-ico")?.className).not.toContain("is-pulse");
  });

  it("under reduced motion the delta shows without fading, then is removed after the hold time", () => {
    vi.useFakeTimers();
    try {
      const changed = decorateStats(stats, { deltas: new Map([["calm", { value: 12, key: 1 }]]) });
      const { container } = render(<StatRow stats={changed} label="L" reducedMotion />);
      expect(container.querySelector(".sk-stats")?.getAttribute("data-reduced")).toBe("true");
      expect(container.querySelector(".sk-delta")?.textContent).toBe("+12");
      act(() => void vi.advanceTimersByTime(DELTA_HOLD_MS - 1));
      expect(container.querySelector(".sk-delta")).not.toBeNull();
      act(() => void vi.advanceTimersByTime(1));
      expect(container.querySelector(".sk-delta")).toBeNull();
    } finally {
      vi.useRealTimers();
    }
  });

  it("wraps long rows below 360px via a marker on lists with more than four stats", () => {
    const many = Array.from({ length: 5 }, (_, i) => ({ ...stats[0]!, id: `s${i}` }));
    const { container } = render(<StatRow stats={many} label="L" reducedMotion={false} />);
    expect(container.querySelector(".sk-stats")?.getAttribute("data-many")).toBe("true");
  });
});

describe("Feedback", () => {
  const view: FeedbackView = { tone: "bad", icon: "cross", subject: "Number 1", title: "Not quite.", text: "It is Odd.", why: "1 is odd.", key: 1 };

  it("reserves a slot even when empty", () => {
    const { container } = render(<Feedback feedback={null} fading={false} whyLabel="Why?" next={null} />);
    expect(container.querySelector(".sk-feedback")).not.toBeNull();
    expect(screen.queryByRole("button")).toBeNull();
  });

  it("shows subject, words and an icon that is hidden from assistive technology; it is not a live region", () => {
    const { container } = render(<Feedback feedback={view} fading={false} whyLabel="Why?" next={null} />);
    expect(container.textContent).toContain("Number 1");
    expect(container.textContent).toContain("Not quite.");
    expect(container.textContent).toContain("It is Odd.");
    expect(container.querySelector("svg")?.getAttribute("aria-hidden")).toBe("true");
    expect(container.querySelector("[aria-live]")).toBeNull();
  });

  it("toggles the explanation with aria-expanded and aria-controls", () => {
    render(<Feedback feedback={view} fading={false} whyLabel="Why?" next={null} />);
    const why = screen.getByRole("button", { name: "Why?" });
    expect(why.getAttribute("aria-expanded")).toBe("false");
    const panel = document.getElementById(why.getAttribute("aria-controls") ?? "");
    expect(panel?.hidden).toBe(true);
    fireEvent.click(why);
    expect(why.getAttribute("aria-expanded")).toBe("true");
    expect(panel?.hidden).toBe(false);
    expect(panel?.textContent).toBe("1 is odd.");
    fireEvent.click(why);
    expect(why.getAttribute("aria-expanded")).toBe("false");
  });

  it("closes Why? with Escape and returns focus to its button", () => {
    render(<Feedback feedback={view} fading={false} whyLabel="Why?" next={null} />);
    const why = screen.getByRole("button", { name: "Why?" });
    fireEvent.click(why);
    fireEvent.keyDown(document, { key: "Escape" });
    expect(why.getAttribute("aria-expanded")).toBe("false");
    expect(document.activeElement).toBe(why);
  });

  it("closes Why? when a newer answer replaces the line", () => {
    const { rerender } = render(<Feedback feedback={view} fading={false} whyLabel="Why?" next={null} />);
    fireEvent.click(screen.getByRole("button", { name: "Why?" }));
    rerender(<Feedback feedback={{ ...view, key: 2, text: "It is Even." }} fading={false} whyLabel="Why?" next={null} />);
    expect(screen.getByRole("button", { name: "Why?" }).getAttribute("aria-expanded")).toBe("false");
  });

  it("has no Why? button without an explanation", () => {
    render(<Feedback feedback={{ ...view, why: null }} fading={false} whyLabel="Why?" next={null} />);
    expect(screen.queryByRole("button", { name: "Why?" })).toBeNull();
  });

  it("fades with a class", () => {
    const { container } = render(<Feedback feedback={view} fading whyLabel="Why?" next={null} />);
    expect(container.querySelector(".sk-feedback")?.className).toContain("is-fading");
  });

  it("pause timing: shows a Next button, focuses it and calls onNext", () => {
    const onNext = vi.fn();
    render(<Feedback feedback={view} fading={false} whyLabel="Why?" next={{ label: "Next", onNext }} />);
    const next = screen.getByRole("button", { name: "Next" });
    expect(document.activeElement).toBe(next);
    fireEvent.click(next);
    expect(onNext).toHaveBeenCalledTimes(1);
  });
});

describe("Progress and Prompt", () => {
  it("exposes progressbar semantics and never shows answered above total", () => {
    const { rerender } = render(<Progress answered={3} total={8} label="Cards finished" valueText="3 of 8 cards finished" />);
    const bar = screen.getByRole("progressbar", { name: "Cards finished" });
    expect(bar.getAttribute("aria-valuemin")).toBe("0");
    expect(bar.getAttribute("aria-valuemax")).toBe("8");
    expect(bar.getAttribute("aria-valuenow")).toBe("3");
    expect(bar.getAttribute("aria-valuetext")).toBe("3 of 8 cards finished");
    rerender(<Progress answered={11} total={8} label="Cards finished" valueText="x" />);
    expect(screen.getByRole("progressbar").getAttribute("aria-valuenow")).toBe("8");
    rerender(<Progress answered={0} total={0} label="Cards finished" valueText="x" />);
    expect(screen.getByRole("progressbar").getAttribute("aria-valuenow")).toBe("0");
  });

  it("hides an empty prompt and marks the live preview line", () => {
    const { container, rerender } = render(<Prompt prompt="" hint="1 / 4" live={false} />);
    expect(container.querySelector(".sk-prompt")).toBeNull();
    expect(container.querySelector(".sk-hint")?.textContent).toBe("1 / 4");
    rerender(<Prompt prompt="Pick one" hint="Love it: Calm goes up" live />);
    expect(container.querySelector(".sk-prompt")?.textContent).toBe("Pick one");
    expect(container.querySelector(".sk-hint")?.className).toContain("is-live");
    expect(container.querySelector("[aria-live]")).toBeNull();
  });
});

describe("StateScreen", () => {
  it("loading is a status that does not take focus and shows a hidden placeholder", () => {
    const { container } = render(<StateScreen kind="loading" title="Loading" body="Getting the cards ready." />);
    expect(screen.getByRole("status")).toBeTruthy();
    expect(document.activeElement).toBe(document.body);
    expect(container.querySelector(".sk-skeleton")?.getAttribute("aria-hidden")).toBe("true");
  });

  it("error is an alert and its heading is focused", () => {
    render(
      <StateScreen kind="error" title="Something went wrong" body="Please try again.">
        <button type="button">Try again</button>
      </StateScreen>,
    );
    expect(screen.getByRole("alert")).toBeTruthy();
    const heading = screen.getByRole("heading", { name: "Something went wrong" });
    expect(document.activeElement).toBe(heading);
    expect(screen.getByRole("button", { name: "Try again" })).toBeTruthy();
  });

  it.each(["empty", "resume"] as const)("%s is a status with a focused heading", (kind) => {
    render(<StateScreen kind={kind} title="Title" body="Body" />);
    expect(screen.getByRole("status")).toBeTruthy();
    expect(document.activeElement).toBe(screen.getByRole("heading", { name: "Title" }));
  });

  it("hides the decorative icon, and uses the stateIcon slot when given", () => {
    const { container } = render(<StateScreen kind="empty" title="T" body="B" icon={({ kind }) => <i data-kind={kind} />} />);
    expect(container.querySelector(".sk-state-icon")?.getAttribute("aria-hidden")).toBe("true");
    expect(container.querySelector("[data-kind='empty']")).not.toBeNull();
    expect(container.querySelector(".sk-state-ghost")?.getAttribute("aria-hidden")).toBe("true");
  });
});

describe("ThemeVariantToggle", () => {
  it("is a button named by its label, with aria-pressed, and reports the new state", () => {
    const onChange = vi.fn();
    const { rerender } = render(<ThemeVariantToggle label="Haunted" pressed={false} onPressedChange={onChange} />);
    const btn = screen.getByRole("button", { name: "Haunted" });
    expect(btn.getAttribute("aria-pressed")).toBe("false");
    fireEvent.click(btn);
    expect(onChange).toHaveBeenLastCalledWith(true);
    rerender(<ThemeVariantToggle label="Haunted" pressed onPressedChange={onChange} />);
    expect(screen.getByRole("button", { name: "Haunted" }).getAttribute("aria-pressed")).toBe("true");
    fireEvent.click(screen.getByRole("button", { name: "Haunted" }));
    expect(onChange).toHaveBeenLastCalledWith(false);
  });
});

describe("fixtures stay domain-free", () => {
  it("uses the classification config", () => {
    expect(classificationConfig().actions).toHaveLength(2);
  });
});
