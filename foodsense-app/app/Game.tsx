"use client";
import { SwipeSession, ThemeVariantToggle } from "@swiperkit/ui";
import { useCallback, useEffect, useState } from "react";
import deck from "../deck.json";
import registry from "../registry";
import config from "../swiper.config";

/** Data credit shown under the game. Replace it with the dataset name and licence (see ATTRIBUTION.md). */
const DATA_CREDIT = "Placeholder example data. No real source.";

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

export default function Game() {
  const [variant, setVariant] = useThemeVariant(variantDef?.id, `${config.app.id}:theme`);

  return (
    <div data-app={config.app.id} data-theme-variant={variant} style={{ background: "var(--sk-color-bg)" }}>
      <SwipeSession config={config} deck={deck} registry={registry} variant={variant} />
      <footer
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: "var(--sk-space-4)",
          maxWidth: "var(--sk-app-width)",
          margin: "0 auto",
          padding: "var(--sk-space-2) var(--sk-app-pad-x)",
          fontFamily: "var(--sk-font)",
          fontSize: "var(--sk-text-xs)",
          color: "var(--sk-color-muted)",
        }}
      >
        <small>{DATA_CREDIT}</small>
        {variantDef !== undefined ? (
          <ThemeVariantToggle
            label={variantDef.label}
            pressed={variant === variantDef.id}
            onPressedChange={setVariant}
          />
        ) : null}
      </footer>
    </div>
  );
}
