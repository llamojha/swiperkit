import type { ResultsSlotProps } from "@swiperkit/ui";

/**
 * The copy function with app-owned keys. swiper-ui types its keys as its own list, but resolves any key from
 * `config.copy` (including `variants.<id>.<key>`), so the `result.*` keys of this app read through the same function.
 */
export type Say = (key: string, vars?: Record<string, string | number>) => string;

export const sayFrom = (copy: ResultsSlotProps["copy"]): Say => copy as unknown as Say;
