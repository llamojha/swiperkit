"use client";
import type { ComponentType, Ref } from "react";
import type { Action, Card as CardData, Direction } from "../contract-stub";
import { Icon } from "./Icon";

export type CardFaceProps = { card: CardData; position: number; total: number };

export type CardProps = {
  card: CardData;
  position: number;
  total: number;
  /** Accessible name, from the `card.label` copy. */
  label: string;
  /** Actions available on this card: they decide which choice pills and which `touch-action`. */
  actions: readonly Action[];
  /** The pill being dragged toward; every other pill stays at opacity 0. */
  pill: { direction: Direction; opacity: number } | null;
  face?: ComponentType<CardFaceProps> | undefined;
  back?: ComponentType<Record<string, never>> | undefined;
  /** A card that is flying away: inert, hidden from assistive technology, ignores pointers. */
  leaving?: boolean | undefined;
  ref?: Ref<HTMLDivElement> | undefined;
};

function DefaultFace({ card }: { card: CardData }) {
  return (
    <div className="sk-card-default">
      {card.image ? (
        <img className="sk-card-img" src={card.image.src} alt={card.image.alt} draggable={false} />
      ) : card.glyph ? (
        <span className="sk-glyph" aria-hidden="true">
          {card.glyph}
        </span>
      ) : null}
      <p className="sk-card-title">{card.title}</p>
      {card.description ? <p className="sk-card-desc">{card.description}</p> : null}
    </div>
  );
}

/** One card: a named group with a front face, a back face for the flip-in and the choice pills. */
export function Card({ card, position, total, label, actions, pill, face: Face, back: Back, leaving, ref }: CardProps) {
  const vertical = actions.some((a) => a.direction === "up" || a.direction === "down");
  const leavingProps = leaving ? ({ inert: true, "aria-hidden": true } as const) : {};
  return (
    <div
      ref={ref}
      className={leaving ? "sk-card is-leaving" : "sk-card"}
      role="group"
      aria-roledescription="card"
      aria-label={label}
      tabIndex={-1}
      data-card-id={card.id}
      style={{ touchAction: vertical ? "none" : "pan-y" }}
      {...leavingProps}
    >
      <div className="sk-face sk-front">
        {Face ? <Face card={card} position={position} total={total} /> : <DefaultFace card={card} />}
        {actions.map((a) => (
          <span
            key={a.id}
            className={`sk-pill sk-pill--${a.direction}`}
            data-pill={a.direction}
            aria-hidden="true"
            style={{ opacity: pill !== null && pill.direction === a.direction ? pill.opacity : 0 }}
          >
            {a.label}
          </span>
        ))}
      </div>
      <div className="sk-face sk-back" aria-hidden="true">
        <span className="sk-back-mark">{Back ? <Back /> : null}</span>
        <span className="sk-back-ghost">
          <Icon name="ghost" />
        </span>
      </div>
    </div>
  );
}
