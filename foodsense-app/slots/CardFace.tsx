import type { CardFaceProps } from "@swiperkit/ui";
import { FOOD_ART } from "../art";

/** A round flat picture on top, the food name large, the facts line muted below. The picture is decorative. */
export default function CardFace({ card }: CardFaceProps) {
  const key = card.meta["art"];
  const Art = typeof key === "string" ? FOOD_ART[key] : undefined;
  return (
    <div className="fs-card">
      <div className="fs-art" aria-hidden="true">
        {Art ? <Art /> : null}
      </div>
      <div>
        <h2 className="fs-name">{card.title}</h2>
        {card.description ? <p className="fs-facts">{card.description}</p> : null}
      </div>
    </div>
  );
}
