import "./setup-dom";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { SwipeSession, type SwipeSessionProps } from "../src/session/SwipeSession";
import { classificationDeckInput, classificationInput } from "./fixtures";
import { createMemoryStore } from "./stub-core";

// Footer extension point (Req 22.2 and the footer-slot requirement): app-owned controls inside the session.

beforeEach(() => {
  vi.spyOn(console, "error").mockImplementation(() => undefined);
  vi.spyOn(HTMLElement.prototype, "offsetWidth", "get").mockImplementation(() => 300);
  vi.spyOn(HTMLElement.prototype, "offsetHeight", "get").mockImplementation(() => 375);
});
afterEach(() => vi.restoreAllMocks());

const FOOTER = <button type="button">Footer control</button>;

function mount(over: Partial<SwipeSessionProps> = {}) {
  const props: SwipeSessionProps = {
    config: classificationInput("inline"),
    deck: classificationDeckInput(4),
    storage: "none",
    seed: 1,
    ...over,
  };
  return render(<SwipeSession {...props} />);
}

const footerEl = () => document.querySelector(".sk-footer");
const press = (key: string) => fireEvent.keyDown(document.body, { key });

describe("footer prop", () => {
  it("renders nothing when unset, on the playing screen", async () => {
    mount();
    await screen.findByRole("group", { name: /Card 1 of 4/ });
    expect(footerEl()).toBeNull();
  });

  it.each([undefined, null, false] as const)("renders nothing for %s", async (value) => {
    mount({ footer: value });
    await screen.findByRole("group", { name: /Card 1 of 4/ });
    expect(footerEl()).toBeNull();
  });

  it("renders as the last row of .sk-session on the loading screen", () => {
    mount({ deck: () => new Promise(() => undefined), footer: FOOTER });
    expect(screen.getByRole("status").textContent).toContain("Loading");
    const root = document.querySelector(".sk-session");
    expect(footerEl()?.textContent).toBe("Footer control");
    expect(footerEl()?.parentElement).toBe(root);
    expect(root?.lastElementChild === footerEl() || root?.lastElementChild?.matches("[aria-live]")).toBe(true);
  });

  it("renders on the error screen", async () => {
    mount({ deck: { id: "alpha-deck", cards: "nope" }, footer: FOOTER });
    await screen.findByRole("alert");
    expect(footerEl()?.textContent).toBe("Footer control");
  });

  it("renders on the empty screen", async () => {
    mount({ deck: classificationDeckInput(0), footer: FOOTER });
    await screen.findByRole("status");
    expect(footerEl()?.textContent).toBe("Footer control");
  });

  it("renders on the resume screen", async () => {
    const store = createMemoryStore();
    const first = mount({ storage: store });
    await screen.findByRole("group", { name: /Card 1 of 4/ });
    press("ArrowLeft");
    await screen.findByRole("group", { name: /Card 2 of 4/ });
    await waitFor(() => expect(store.data.size).toBeGreaterThan(0));
    first.unmount();

    mount({ storage: store, footer: FOOTER });
    await screen.findByRole("heading", { name: "Welcome back" });
    expect(footerEl()?.textContent).toBe("Footer control");
  });

  it("renders on the playing screen, below the action row, and on the results screen", async () => {
    mount({ deck: classificationDeckInput(1), footer: FOOTER });
    await screen.findByRole("group", { name: /Card 1 of 1/ });
    const footer = footerEl();
    const actions = document.querySelector(".sk-actions");
    expect(footer).not.toBeNull();
    expect(actions).not.toBeNull();
    // the footer follows the whole body, so it sits after the action row in document order
    expect(actions!.compareDocumentPosition(footer!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();

    press("ArrowLeft");
    await screen.findByRole("heading", { name: "Results" });
    expect(footerEl()?.textContent).toBe("Footer control");
  });

  it("keeps the actions before the footer in tab order and adds no tabindex", async () => {
    mount({ footer: FOOTER });
    await screen.findByRole("group", { name: /Card 1 of 4/ });
    const footer = footerEl()!;
    const tabbables = [...document.querySelectorAll<HTMLElement>("button, a[href], [tabindex]")].filter(
      (el) => !(el as HTMLButtonElement).disabled,
    );
    const lastAction = [...document.querySelectorAll(".sk-action")].at(-1)!;
    const control = footer.querySelector("button")!;
    expect(tabbables.indexOf(control)).toBeGreaterThan(tabbables.indexOf(lastAction as HTMLElement));
    expect(tabbables.at(-1)).toBe(control);
    expect(footer.querySelector("[tabindex]")).toBeNull();
    expect(footer.getAttribute("tabindex")).toBeNull();
  });
});
