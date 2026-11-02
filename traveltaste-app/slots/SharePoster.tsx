import type { TraitScore } from "@swiperkit/core";
import { Mark } from "../art/icons";
import { Scene } from "../art/kit";
import { FALLBACK_SCENE, POSTER_SCENE, sceneFor, type TraitId } from "../art/scenes";
import type { Say } from "./say";

export type SharePosterProps = {
  /** Archetype or blend name. */
  type: string;
  /** The archetype's traits; the first one picks the scene. Empty for the fallback type. */
  leadTraits: readonly string[];
  /** All traits, already sorted for display, strongest first. */
  traits: readonly TraitScore[];
  /** The top recommended place, if any. */
  place: { title: string; percent: number } | null;
  say: Say;
};

const hasPoster = (id: string): id is TraitId => Object.hasOwn(POSTER_SCENE, id);

/**
 * A flat 4:5 poster. It is one image for assistive technology (`role="img"` with a full name) and everything
 * inside is hidden from it. Nothing is exported, drawn on a canvas or fetched.
 */
export default function SharePoster({ type, leadTraits, traits, place, say }: SharePosterProps) {
  const lead = leadTraits[0];
  const sceneKey = lead !== undefined && hasPoster(lead) ? POSTER_SCENE[lead] : FALLBACK_SCENE;
  const top = traits.slice(0, 3);
  const [t1, t2, t3] = top;
  const name = say("result.posterName", {
    type,
    t1: t1?.label ?? "",
    p1: t1?.percent ?? 0,
    t2: t2?.label ?? "",
    p2: t2?.percent ?? 0,
    t3: t3?.label ?? "",
    p3: t3?.percent ?? 0,
    place: place?.title ?? "",
    match: place?.percent ?? 0,
  });
  return (
    <div className="tt-poster" role="img" aria-label={name}>
      <div className="tt-poster-art" aria-hidden="true">
        <Scene spec={sceneFor(sceneKey)} />
      </div>
      <div className="tt-poster-body" aria-hidden="true">
        <small>{say("result.share")}</small>
        <p className="tt-poster-type">{type}</p>
        <p className="tt-poster-traits">{top.map((t, i) => (
            <span key={t.label}>
              {i > 0 ? " · " : null}
              <span className="tt-nowrap">{`${t.label} ${t.percent}%`}</span>
            </span>
          ))}</p>
        {place !== null ? <p className="tt-poster-try">{say("result.try", { place: place.title })}</p> : null}
        <p className="tt-poster-foot">
          <span className="tt-poster-brand">
            <Mark />
            {say("result.brand")}
          </span>
        </p>
      </div>
    </div>
  );
}
