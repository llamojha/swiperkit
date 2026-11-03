# Landing page review (`site/`)

Reviewer: Designer. Target: https://swiperkit-llamojhas-projects.vercel.app/ (production), sources `site/index.html`, `site/site.css`, `site/404.html`. Tested with Playwright at 390x844, 320x568 and 1280x800. Screenshots (not committed) are in `$KIROCREW_SCRATCH/site-review/`: `home-390.png`, `home-320.png`, `home-1280.png`, `focus-390.png`, `404-390.png`.

## Verdict: approve with changes

The page is clean, readable and consistent with the neutral base tokens. No blocker. The changes below are polish, all in `site/` (App Builder).

## What passes

| Check | Result |
|---|---|
| Sideways scroll | None. `scrollWidth` equals `clientWidth` at 390, 320 and 1280. |
| Cut text | None. At 320 the Which Bin? blurb wraps to 4 lines inside the card (254px column). |
| Tap targets | Each "Open ..." link is 179-182 x 47px (>= 44). |
| Text contrast (computed from CSS) | Body `#1c1c1c` on `#fbfaf7` 16.33. Card blurb `#5a5a5a` on `#fff` 6.90. Note `#555` on `#fbfaf7` 7.14. Mode pill text 17.04. Button label `#fff` on `#1f4fd1` 6.78. 404 link `#1f4fd1` on `#fbfaf7` 6.50. All above 4.5. |
| Focus ring | 2px solid `#1d4ed8`, offset 3px, visible on Tab; contrast 6.42 on page, 6.70 on card (>= 3). |
| Emoji | None in the rendered text. |
| Third-party requests | None. Only the production origin is requested; no images, fonts or scripts. |
| Links | `/foodsense/`, `/traveltaste/`, `/which-bin/` return 200 with the right titles. `/nope` returns 404 with the custom page. |
| Hierarchy | h1 40px, lede 20px, card h2 20px, body 16px, pill and note 14px. Clear order, one column, cards 16px radius with one soft shadow, matching `docs/design/` (flat, hairlines, one accent). |

## Findings (all for the App Builder; I did not edit `site/`)

1. **404 link is a small, unstyled target.** `site/404.html`, `main > a`. Current: inline text link, 18px tall, accent colour, underlined. Proposed: give it the same class as the home buttons (`class="open"`, `.open` already gives 47px height) or add `display: inline-block; padding: 12px 0; min-height: 44px` to `main > a`.
2. **No identity per app.** `site/site.css`, `.card`. Current: three identical white cards; the only difference is the title. The apps are three distinct products (rounded terracotta FoodSense, Haunted-capable TravelTaste, green Which Bin?). Proposed: a 4px left or top border on each card in that app's accent (`--card-accent`, set inline per `li`), or a small flat SVG mark per app as in the app nav rows. Keep the accent decorative (the text stays ink) so contrast is unchanged. Optional.
3. **No Haunted variant.** The page has no theme switch; the apps do. Not a defect, since the Haunted toggle lives in the apps, but a dark visit then lands on a bright page. Proposed (optional): add `@media (prefers-color-scheme: dark)` overriding `--sk-color-bg`, `--sk-color-text`, `--sk-color-surface`, `--sk-color-on-surface`, `--sk-color-surface-muted`, `--sk-color-muted`, `--sk-color-track` with values from `packages/ui/src/tokens/` and re-check contrast. Skip if out of scope for 7.2.
4. **"Mode: classification / preference" is jargon for a first-time visitor.** `site/index.html`, `.mode` spans. Proposed: "Sort into groups" and "Find your style" (or keep the word Mode and add the plain gloss). Wording is the App Builder's call.
5. **Card edge relies on the shadow.** `site/site.css`, `.card` border `--sk-color-track` `#e4e1da` is 1.31 against `#fff` and 1.25 against the page. The card is not a control, so WCAG 1.4.11 does not apply, and the edge reads fine in the screenshots. If you want a firmer edge on low-quality displays, use `#c9c5bb` (about 1.8). Optional, low priority.
6. **Large screens leave the list narrow.** `main` is 40rem on 1280 wide, which is fine for three cards. No change required; noted only so nobody widens it into a long line length.
7. **Hover state is only an underline.** `site/site.css`, `.open:hover`. Proposed: also darken the background to `#1a43b3` (contrast with white about 8.3) so hover is visible without relying on text-decoration alone. Optional.

## My own paths

`docs/design/` and the tokens needed no change: the site copies the token names from `packages/ui/src/tokens/base.css` and the values match.
