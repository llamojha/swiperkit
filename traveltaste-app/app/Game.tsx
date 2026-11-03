"use client";
import { SwipeSession, ThemeVariantToggle } from "@swiperkit/ui";
import { useCallback, useEffect, useState } from "react";
import deck from "../deck.json";
import registry from "../registry";
import { slots } from "../slots";
import config from "../swiper.config";

/** Visible data credit under the game. It links to ATTRIBUTION.md, which names the sources, licences and changes. */
const DATA_CREDIT = "Places from Wikidata (CC0) and Wikivoyage (CC BY-SA)";
const ATTRIBUTION_URL = "https://github.com/llamojha/swiperkit/blob/main/traveltaste-app/ATTRIBUTION.md";

type VariantRef = { id: string; label: string };
const themeRef: { id: string; variants?: readonly VariantRef[] } = config.theme;
const variantDef = themeRef.variants?.[0];

/**
 * The remembered theme variant: `?theme=<id>` wins and is remembered, else the stored choice.
 * Read after mount so the static page and the first client render match.
 */
function useThemeVariant(id: string | undefined, storageKey: string): [string | undefined, (on: boolean) => void] {
  const [variant, setVariant] = useState<string | undefined>(undefined);

  useEffect(() => {
    if (id === undefined) return;
    try {
      const requested = new URLSearchParams(window.location.search).get("theme");
      if (requested !== null) {
        if (requested === id) {
          setVariant(id);
          window.localStorage.setItem(storageKey, id);
        }
        return;
      }
      if (window.localStorage.getItem(storageKey) === id) setVariant(id);
    } catch {
      // Storage can be blocked; the toggle still works for this visit.
    }
  }, [id, storageKey]);

  const set = useCallback(
    (on: boolean) => {
      setVariant(on ? id : undefined);
      try {
        if (on && id !== undefined) window.localStorage.setItem(storageKey, id);
        else window.localStorage.removeItem(storageKey);
      } catch {
        // Ignore blocked storage.
      }
    },
    [id, storageKey],
  );

  return [variant, set];
}

/**
 * Test seam: `?seed=<uint32>` fixes the adaptive order; invalid values are ignored. The seed never changes the
 * first markup (the session starts in its loading state), so reading the URL in the initialiser cannot mismatch.
 */
function readSeed(): number | undefined {
  if (typeof window === "undefined") return undefined;
  try {
    const raw = new URLSearchParams(window.location.search).get("seed");
    if (raw === null || !/^\d{1,10}$/.test(raw)) return undefined;
    const n = Number(raw);
    return n <= 0xffffffff ? n : undefined;
  } catch {
    return undefined;
  }
}

export default function Game() {
  const [seed] = useState(readSeed);
  const [variant, setVariant] = useThemeVariant(variantDef?.id, `${config.app.id}:theme`);

  const toggle =
    variantDef !== undefined ? (
      <ThemeVariantToggle label={`${variantDef.label} theme`} pressed={variant === variantDef.id} onPressedChange={setVariant} />
    ) : null;

  return (
    <div data-app={config.app.id} data-theme-variant={variant} style={{ background: "var(--sk-color-bg)" }}>
      <SwipeSession
        config={config}
        deck={deck}
        registry={registry}
        variant={variant}
        seed={seed}
        slots={slots}
        cardSubject={(c) => String(c.meta["short"] ?? c.title)}
        footer={
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "var(--sk-space-4)" }}>
            <small>
              <a href={ATTRIBUTION_URL} target="_blank" rel="noopener noreferrer">
                {DATA_CREDIT}
              </a>
            </small>
            {toggle}
          </div>
        }
      />
    </div>
  );
}
