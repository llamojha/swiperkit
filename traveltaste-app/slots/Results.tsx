import type { ResultSection } from "@swiperkit/core";
import type { ResultsSlotProps } from "@swiperkit/ui";
import { TRAIT_IDS, TraitIcon } from "../art/icons";
import SharePoster from "./SharePoster";
import { sayFrom } from "./say";

type Of<K extends ResultSection["kind"]> = Extract<ResultSection, { kind: K }>;

const isTraitId = (id: string): id is (typeof TRAIT_IDS)[number] => (TRAIT_IDS as readonly string[]).includes(id);

/**
 * The results screen. The type, the scores and the matches come from the engine's result; this file only
 * sorts the six traits for display, looks up each place's `why` line, and lays the page out.
 * swiper-ui renders the "Results" heading above this slot and focuses it; the CSS hides it visually and the
 * eyebrow below is the visible label.
 */
export default function Results({ result, config, deck, copy }: ResultsSlotProps) {
  const say = sayFrom(copy);
  const profile = result.sections.find((s): s is Of<"trait-profile"> => s.kind === "trait-profile");
  const recommend = result.sections.find((s): s is Of<"recommend"> => s.kind === "recommend");
  if (profile === undefined) return null;

  // Display order only: highest score first, ties keep the declared order (Array.sort is stable).
  const traits = [...profile.traits].sort((a, b) => b.score - a.score);
  const { archetype } = profile;
  const [top, second] = traits;

  const descriptionOf = (id: string): string => config.traits?.items.find((t) => t.id === id)?.description ?? "";
  const lead =
    archetype.kind === "fallback" || top === undefined || second === undefined
      ? say("result.fallback")
      : `${say("result.lead", { top: top.label, second: second.label })} ${descriptionOf(top.trait)}`;

  const whyOf = (id: string): string => (deck.catalog ?? []).find((item) => item.id === id)?.description ?? "";
  const places = recommend?.items ?? [];
  const first = places[0];

  return (
    <div className="tt-result">
      <header>
        <p className="tt-eyebrow">{say("result.eyebrow")}</p>
        <h3 className="tt-type">{archetype.name}</h3>
        <p className="tt-lead">{lead}</p>
      </header>

      <section aria-labelledby="tt-traits-title">
        <h3 id="tt-traits-title">{say("result.traits")}</h3>
        <p className="tt-note">{say("result.traitsNote")}</p>
        <ul className="tt-gauges">
          {traits.map((t) => (
            <li key={t.trait} data-trait={t.trait} data-seen={t.seen ? "true" : "false"}>
              <span className="tt-gauge">{isTraitId(t.trait) ? <TraitIcon trait={t.trait} value={t.seen ? t.score : undefined} /> : null}</span>
              <b>{t.seen ? `${t.percent}%` : say("result.unseen")}</b>
              <span>{t.label}</span>
            </li>
          ))}
        </ul>
        <p className="tt-note tt-note--after">{say("result.weightsNote")}</p>
      </section>

      {places.length > 0 ? (
        <section aria-labelledby="tt-places-title">
          <h3 id="tt-places-title">{say("result.places")}</h3>
          <ol className="tt-places">
            {places.map((p) => (
              <li key={p.id}>
                <b>{p.title}</b>
                <em>{say("result.match", { percent: p.percent })}</em>
                <p>{whyOf(p.id)}</p>
              </li>
            ))}
          </ol>
          <p className="tt-note tt-note--after">{say("result.matchNote")}</p>
        </section>
      ) : null}

      <section aria-labelledby="tt-share-title">
        <h3 id="tt-share-title">{say("result.shareTitle")}</h3>
        <p className="tt-note">{say("result.shareNote")}</p>
        <SharePoster
          type={archetype.name}
          leadTraits={archetype.traits}
          traits={traits}
          place={first === undefined ? null : { title: first.title, percent: first.percent }}
          say={say}
        />
      </section>
    </div>
  );
}
