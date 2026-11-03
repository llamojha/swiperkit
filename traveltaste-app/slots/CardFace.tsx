import type { CardFaceProps } from "@swiperkit/ui";
import { Scene } from "../art/kit";
import { sceneFor } from "../art/scenes";

const text = (value: unknown): string => (typeof value === "string" ? value : "");

/** A flat scene on top, then the kicker in small caps, the serif title and the line. The scene is decorative. */
export default function CardFace({ card }: CardFaceProps) {
  const kicker = text(card.meta["kicker"]);
  return (
    <div className="tt-card">
      <div className="tt-art">
        <Scene spec={sceneFor(text(card.meta["art"]))} />
      </div>
      <div className="tt-cap">
        {kicker !== "" ? <p className="tt-kicker">{kicker}</p> : null}
        <h2 className="tt-title">{card.title}</h2>
        {card.description ? (
          <p className="tt-line">
            {card.description.split(" · ").map((piece, i) => (
              <span key={piece}>
                {i > 0 ? " · " : null}
                <span className="tt-nowrap">{piece}</span>
              </span>
            ))}
          </p>
        ) : null}
      </div>
    </div>
  );
}
