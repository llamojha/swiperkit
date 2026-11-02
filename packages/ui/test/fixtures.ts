// Domain-free configs and decks (alpha, beta, ...). Typed against the contract mirror.
import type { Action, AppConfig, Card, ClassificationConfig, Deck, FeedbackTiming, PreferenceConfig } from "../src/contract-stub";

export function makeCard(id: string, over: Partial<Card> = {}): Card {
  return {
    id,
    title: `Card ${id}`,
    tags: [],
    traits: {},
    meta: {},
    source: { dataset: "fixture", id },
    ...over,
  };
}

export const leftAction: Action = { id: "odd", label: "Odd", direction: "left", key: "ArrowLeft" };
export const rightAction: Action = { id: "even", label: "Even", direction: "right", key: "ArrowRight" };

export function classificationConfig(timing: FeedbackTiming = "inline"): ClassificationConfig {
  return {
    mode: "classification",
    app: { id: "alpha", name: "Alpha", instruction: "Sort each card. Get it right to grow your streak." },
    actions: [leftAction, rightAction],
    feedback: { timing },
    theme: { id: "alpha", variants: [{ id: "haunted", label: "Haunted" }] },
    effects: {
      onCorrect: [{ score: 1 }, { streak: "increment" }, { tally: "category" }],
      onWrong: [{ streak: "reset" }, { review: true }, { tally: "category" }],
    },
  };
}

export function classificationDeck(count = 4): Deck {
  return {
    id: "alpha-deck",
    cards: Array.from({ length: count }, (_, i) =>
      makeCard(`c${i + 1}`, {
        title: `Number ${i + 1}`,
        category: i % 2 === 0 ? "low" : "high",
        expected: (i + 1) % 2 === 0 ? "even" : "odd",
        explanation: `${i + 1} is ${(i + 1) % 2 === 0 ? "even" : "odd"}.`,
      }),
    ),
  };
}

export const passAction: Action = { id: "pass", label: "Not for me", direction: "left", key: "ArrowLeft" };
export const likeAction: Action = { id: "like", label: "Love it", direction: "right", key: "ArrowRight" };

export function preferenceConfig(timing: FeedbackTiming = "inline"): PreferenceConfig {
  return {
    mode: "preference",
    app: { id: "beta", name: "Beta", instruction: "Each trait starts at 50%. Love a card to raise its traits." },
    actions: [passAction, likeAction],
    feedback: { timing },
    theme: { id: "beta" },
    traits: {
      prior: 1,
      items: [
        { id: "calm", label: "Calm" },
        { id: "bold", label: "Bold" },
        { id: "curious", label: "Curious" },
      ],
    },
    effects: { like: [{ traits: 1 }], pass: [{ traits: -0.5 }] },
  };
}

export function preferenceDeck(): Deck {
  return {
    id: "beta-deck",
    cards: [
      makeCard("p1", { title: "Quiet one", traits: { calm: 1, bold: 0.5 } }),
      makeCard("p2", { title: "Loud one", traits: { bold: 0.3 } }),
      makeCard("p3", { title: "Odd one", traits: { curious: 0.8, calm: 0.2 } }),
      makeCard("p4", { title: "Plain one" }),
    ],
  };
}

export function anyConfig(): AppConfig[] {
  return [classificationConfig(), preferenceConfig()];
}
