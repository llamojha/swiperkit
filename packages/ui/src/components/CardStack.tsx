"use client";
import { useEffect, useRef, useState, type ComponentType, type ReactElement } from "react";
import type { Action, ActionId, Card as CardData, CardId, Direction } from "../contract-stub";
import { flipIn, flyOff } from "../gesture/motion";
import { usePointerDrag, type DragEnd } from "../gesture/usePointerDrag";
import type { DragFrame } from "../gesture/math";
import { Card, type CardFaceProps } from "./Card";

export type CardStackProps = {
  card: CardData | null;
  position: number;
  total: number;
  /** Actions available on this card. */
  actions: readonly Action[];
  /** Phase answering and screen playing. */
  interactive: boolean;
  /** Set when a card was just answered. */
  exit: { cardId: CardId; direction: Direction } | null;
  reducedMotion: boolean;
  face?: ComponentType<CardFaceProps> | undefined;
  back?: ComponentType<Record<string, never>> | undefined;
  cardLabel: (p: { position: number; total: number; title: string }) => string;
  onDrag: (d: { direction: Direction | null; distance: number }) => void;
  onCommit: (actionId: ActionId) => void;
  onExitDone?: ((cardId: CardId) => void) | undefined;
};

type Shown = { card: CardData; position: number; total: number; actions: readonly Action[] };
type Leaving = Shown & { direction: Direction };

/**
 * One interactive card plus, briefly, one inert card flying away (Req 5.5, 8).
 * The leaving card is the same DOM node as the card that was current (same key in one keyed
 * list), so it keeps its drag transform and flies on from where the pointer let go.
 */
export function CardStack(props: CardStackProps) {
  const { card, position, total, actions, interactive, exit, reducedMotion, face, back, cardLabel } = props;
  const [el, setEl] = useState<HTMLDivElement | null>(null);
  const [pill, setPill] = useState<{ direction: Direction; opacity: number } | null>(null);
  const [leaving, setLeaving] = useState<Leaving | null>(null);
  const root = useRef<HTMLDivElement>(null);
  const shown = useRef<Shown | null>(null);
  const finished = useRef<CardId | null>(null);
  const latest = useRef(props);
  latest.current = props;

  // Derive the leaving layer from the `exit` prop during render, so the answered card never
  // disappears for a frame. `finished` stops a card that already flew away from coming back.
  const last = shown.current;
  if (
    exit !== null &&
    last !== null &&
    last.card.id === exit.cardId &&
    leaving?.card.id !== exit.cardId &&
    finished.current !== exit.cardId
  ) {
    setLeaving({ ...last, direction: exit.direction });
  }

  useEffect(() => {
    if (card) shown.current = { card, position, total, actions };
    if (exit === null) finished.current = null;
  });

  usePointerDrag(el, {
    enabled: interactive && card !== null,
    directions: new Set(actions.map((a) => a.direction)),
    reducedMotion,
    onFrame: (f: DragFrame) => {
      setPill(f.direction === null ? null : { direction: f.direction, opacity: f.pillOpacity });
      latest.current.onDrag({ direction: f.direction, distance: f.distance });
    },
    onEnd: (end: DragEnd) => {
      setPill(null);
      latest.current.onDrag({ direction: null, distance: 0 });
      if (end.kind !== "commit") return;
      const action = latest.current.actions.find((a) => a.direction === end.direction);
      if (action) latest.current.onCommit(action.id);
    },
  });

  // The new current card flips in from its back.
  useEffect(() => {
    if (el) void flipIn(el, { reduced: latest.current.reducedMotion });
  }, [el]);

  // The leaving card flies off, then is removed. Nothing waits on transitionend.
  useEffect(() => {
    if (!leaving) return;
    const node = root.current?.querySelector<HTMLElement>(".sk-card.is-leaving") ?? null;
    const id = leaving.card.id;
    const done = () => {
      finished.current = id;
      setLeaving((cur) => (cur?.card.id === id ? null : cur));
      latest.current.onExitDone?.(id);
    };
    if (!node) {
      done();
      return;
    }
    void flyOff(node, leaving.direction, { reduced: latest.current.reducedMotion }).then(done);
  }, [leaving]);

  const children: ReactElement[] = [];
  if (leaving) {
    children.push(
      <Card
        key={leaving.card.id}
        card={leaving.card}
        position={leaving.position}
        total={leaving.total}
        label={cardLabel({ position: leaving.position, total: leaving.total, title: leaving.card.title })}
        actions={leaving.actions}
        pill={{ direction: leaving.direction, opacity: 1 }}
        face={face}
        back={back}
        leaving
      />,
    );
  }
  if (card) {
    children.push(
      <Card
        key={card.id}
        ref={setEl}
        card={card}
        position={position}
        total={total}
        label={cardLabel({ position, total, title: card.title })}
        actions={actions}
        pill={pill}
        face={face}
        back={back}
      />,
    );
  }
  return (
    <div className="sk-stage" ref={root}>
      {children}
    </div>
  );
}
