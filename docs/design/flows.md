# SwiperKit flows and screen states

Wireframes for both apps at phone width (320–390px). All of these exist in the [prototype](poc/README.md). Open `foodsense.html?state=loading` (also `error`, `empty`, `resume`) to see the state screens. Pictures are drawn in the prototype as flat SVG; here they are marked as `[art]`.

Shared rules for every screen:

- Same grammar in both apps: nav row, thin progress line, stat row, short prompt, one faint line, card, one feedback line, two quiet text buttons.
- Plain labels only. The two actions are named by the app: **Sometimes food / Everyday food** and **Not for me / Love it**.
- Every action has a button, an arrow key (← →) and a drag. The key caps are printed on the buttons.
- **Choice label on tilt.** While dragging, a small pill with the action name appears on the card, pinned to its inner edge (the edge facing the screen centre), and fades in with distance. The drag is clamped so the label always stays fully inside the viewport. Release past about a quarter of the card width to answer. Release earlier and the card springs back.
- A hidden `aria-live="polite"` region speaks every result. The visible feedback line is for sighted users and is not a second live region, so nothing is read twice.
- Focus ring on every control (2px, theme focus colour, 3px offset). Targets are at least 44×44px. Stat icons are focusable and their screen-reader sentence is read on focus.
- With `prefers-reduced-motion`: no tilt, no card flip, no spring, no pulse, no gauge transition. The card fades out and the next one appears.
- Never an icon alone: every stat shows its icon, its current value and a short label under it, always (no hover needed).
- Phone first: at 390×844 the stat row, card and both buttons are visible without scrolling. The faint line is one sentence explaining the stat row before the first answer; afterwards it reads "3 / 8"; while dragging in TravelTaste it is the live effect line.
- Resume: progress is saved on this device after every card.
- No emojis. All imagery is inline SVG.

## Flow

```
FoodSense                                      TravelTaste
Card 1 ─ answer ─-> feedback line (Why?)        Card 1 ─ love / pass ─-> feedback line
        + Card 2 flips in                              + gauges fill or drain + Card 2 flips in
  ... 8 cards ...                                ... 8 cards ...
  -> Results (score, review) ─ Play again         -> Results (type, gauges, places, poster) ─ Start again

Any time: leave the page, come back ─-> "Welcome back" ─ Keep going / Start over
Deck cannot load ─-> Error ─ Try again          Deck has no cards ─-> Empty ─ Back to all demos
```

---

## 1. FoodSense

### 1.1 First screen and card

```
┌──────────────────────────────────┐
│ < Demos   (mark) FoodSense  ghost Haunted off │
│ ──────────────────────────────── │  2px progress line
│    star 0      flame 0      cards 8   │  stat row: icon + value
│    SCORE       STREAK       LEFT      │  ... and its label, always visible
│   Everyday food or Sometimes food?│  prompt
│ Sort each food. Get it right to   │  one faint sentence (becomes "2 / 8")
│ grow your streak.                 │
│    ┌──────────────────────────┐   │
│    │        ( [art] )         │   │  round wash, flat food
│    │        Broccoli          │   │
│    │ Lots of fibre · Vitamins │   │
│    └──────────────────────────┘   │
│                                   │  feedback slot (empty, reserved)
│ [<-] Sometimes food  Everyday food [->] │  quiet text buttons
│      not every day      most days │
└──────────────────────────────────┘
```

The stat row shows each icon with its number and a small-caps label (Score, Streak, Left), always on screen, and **never previews the answer**. The screen-reader text reads "Score: 3 foods sorted right".
Keyboard: Tab order is back link, Haunted switch, the three stat icons, Sometimes food, Everyday food. ← and → answer from anywhere on the page.
Screen reader: the card is a group named "Card 1 of 8: Broccoli". The progress bar reads "0 of 8 cards finished".

### 1.2 Drag feedback

```
          ┌─────────────────┐  pivots from its bottom edge, up to 12°
          │ [EVERYDAY FOOD] │  pill on the inner edge, facing screen centre
          │     ( [art] )   │
          └─────────────────┘
```

Dragging left shows **Sometimes food** in the top right of the card (its inner edge). If the card slides toward the screen edge the visual drag is clamped so the label never leaves the viewport. The stat row does not change while dragging.

### 1.3 Answer feedback (one line, non-blocking)

The card flies away, one line appears under the card, and the next card flips in at once. **Why?** opens the one-line explanation over the lower edge of the card. Nothing waits for it. The line starts with the answered card's name, because the next card is already live, and fades out when the user starts dragging that next card.

```
│    (next card is already here)    │
│ (x) Broccoli: Not quite. It is an Everyday food.  Why? │
   Why? open:
│ ┌───────────────────────────────┐ │
│ │ Broccoli is full of fibre and │ │
│ │ vitamins, so it is a great    │ │
│ │ everyday food.                │ │
│ └───────────────────────────────┘ │
```

Right answer: a check icon and "Correct." in the right colour. Wrong answer: a cross icon and "Not quite." in the wrong colour, with the right group named. Colour is never the only cue. The affected stat icons pulse once. A new answer replaces the line and closes Why?.
Keyboard: Why? is a button reached with Tab (`aria-expanded`). The arrow keys keep answering.
Screen reader (live): "Broccoli: correct. Broccoli is an Everyday food. Score 1. Streak 1 in a row. Press the Why button to hear why. Next: Fizzy drink." The explanations also fill "Review these" on the results screen.

### 1.4 Progress

A 2px line under the nav and the faint line under the prompt ("3 / 8"). Cards left is also an icon in the stat row.

### 1.5 Results

```
│          YOUR SCORE               │
│            6 / 8                  │  big number, accent colour
│         Nice sorting!             │
│ Foods sorted into the right group.│
│ Longest streak: 3 in a row.       │
│         REVIEW THESE              │
│ [art] Fizzy drink is a Sometimes food │
│       A fizzy drink holds several…│
│ ──────────────────────────────    │
│ [art] Glazed donut is a Sometimes food │
│       A donut is mostly sugar…    │
│     ( Play again )   All demos    │
```

Perfect round: the list is replaced by "Nothing to review. Perfect round!"
Keyboard: focus lands on the results block; Tab then reaches Play again and All demos.
Screen reader: "Results. You sorted 6 of 8 foods right."

### 1.6 States

```
Loading                 Empty                     Error                       Resume
┌─────────────┐   ┌──────────────────┐   ┌─────────────────────┐   ┌──────────────────┐
│ ▓▓▓▓▓▓▓▓▓▓▓ │   │ (dashed card)    │   │ (circle with !)     │   │ (circular arrow) │
│ (flat block │   │ No foods here yet│   │ Oops, the cards got │   │ Welcome back     │
│  that fades)│   │ This deck has no │   │ scrambled           │   │ You sorted 3 of 8│
│ Setting the │   │ cards. Pick      │   │ We could not load   │   │ foods.           │
│ table…      │   │ another game.    │   │ the foods. Check…   │   │ ( Keep going )   │
└─────────────┘   │ ( Back to demos )│   │ ( Try again )       │   │   Start over     │
                  └──────────────────┘   └─────────────────────┘   └──────────────────┘
```

The loading block breathes (opacity only, no gradient shimmer) and is still under reduced motion. Loading is announced politely (`role="status"`). Error uses `role="alert"`. Empty, Error and Resume move focus to the heading. No raw error text is shown. In Haunted the icon above each state is the ghost.

---

## 2. TravelTaste

### 2.1 First screen and card

```
┌──────────────────────────────────┐
│ < Demos   (mark) TravelTaste  ghost Haunted off │
│ ──────────────────────────────── │
│  peak   temple   bowl   leaf   moon   sun │  six trait gauges
│            Would you go?          │
│ Drag right to love it, left to pass. Traits start at neutral. │
│    ┌──────────────────────────┐   │
│    │       [flat scene]       │   │  full-width illustration
│    │ ALPS · 3 DAYS            │   │
│    │ Hiking between mountain  │   │
│    │ huts                     │   │
│    └──────────────────────────┘   │
│ [<-] Not for me        Love it [->] │
│      skip it      more like this  │
└──────────────────────────────────┘
```

Gauge icons are flat silhouettes. An empty icon means the trait is "not seen yet". Hover or focus shows "Nature · 79%", and the screen-reader text reads "Nature: 79 percent. 50 percent is neutral."
Keyboard and screen reader as in 1.1. The card group is named "Card 1 of 8: Hiking between mountain huts".

### 2.2 Drag feedback and stat-row preview

```
          ↑        ↑ ↑          arrows above the traits this card will move
  62%  50%  --  71%  50%  --          value under each icon, always
 Advent Cult Food NATURE Night RELAX  name under each, affected ones underlined
   Love it: Relaxation and Nature go up    live line, replaces the faint line
          ┌────────────────┐
          │ [LOVE IT]      │  pill on the inner edge (top left), tilting right (6° max)
          │  [flat scene]  │
          └────────────────┘
```

As soon as the card moves a few pixels, each trait the card carries gets a coloured arrow: up on the Love it side, down on the Not for me side. Size follows weight (small, larger, or doubled for weight 3), the trait name is underlined in the arrow's colour, and the other traits dim. The line above the card says it in words, strongest trait first: "Love it: Relaxation and Nature go up", or "Not for me: Relaxation and Nature go down", and the same sentence is announced once per side. Arrows, underline and line all clear on release or spring-back. Tilt up to 6°, no overshoot. Labels read **Love it** (top left of the card when dragging right) and **Not for me** (top right of the card when dragging left). The drag distance is clamped so the label stays fully in the viewport.

### 2.3 Trait change

No pause. After each swipe the next card flips in at once. The touched gauges fill (Love it) or drain a little (Not for me) and pulse once, and each shows its change above the icon (`+12` or `−6`, fading out in about 1.7s; static for reduced motion, then removed). One feedback line says what changed. It starts with the short name of the card just answered, because the next card is already live; it fades out when the user starts dragging that next card.

```
│ ^ Quiet villa: Relaxation and Nature went up.  │
│ v Mountain huts: Adventure and Nature went down a little. │
```

Maths (engine formula, ADR 0002): every trait starts at 50%. `score = clamp01(0.5 + 0.5 × profile / (exposure + prior))`, where Love it adds `+1 × weight`, Not for me adds `-0.5 × weight`, and exposure is the total weight of the answered cards with that trait. `prior` is a neutral pseudo-exposure set in TravelTaste's config (`traits.prior`, default 1; `0` gives the raw formula). The PoC writes card weights as 1 to 3 and the maths uses weight ÷ 3, so a weight-3 card is a full-weight signal: one Love gives 75%, never 100%, and even loving all eight cards tops out at 86%. A trait with no answered card stays empty and reads "not seen yet". Deltas, results, the share card and the place match all use these scores.
Screen reader (live): "Hiking between mountain huts: loved. Adventure and Nature went up. Next: A night market, one stall at a time."

### 2.4 Progress

The 2px line and "4 / 8" under the prompt. The faint line before the first swipe explains the neutral start.

### 2.5 Results

Order: type, gauges, places, poster. Left-aligned and editorial.

```
│ YOUR TRAVEL STYLE                │
│ The Trailblazer                  │  large serif title
│ You lean most towards adventure  │
│ and food. You like challenge…    │
│ YOUR TRAITS                      │
│ Each starts at 50%, which is neutral. │
│  [peak]    [bowl]    [temple]    │
│  100%       91%       89%        │
│  ADVENTURE  FOOD      CULTURE    │
│  [leaf]    [moon]    [sun]       │
│  79%        55%       44%        │
│ PLACES YOU MAY ENJOY             │
│ 1 Kyoto                88% match │
│   Old temples, tea houses…       │
│ 2 Iceland  …   3 Lisbon …        │
│ SHARE CARD                       │
│ ┌ [flat scene]  ┐ 4:5 poster     │
│ │ MY TRAVEL STYLE                │
│ │ The Trailblazer                │
│ │ Adventure 100 · Food 91 · …    │
│ │ Try Kyoto      (mark) TravelTaste │
│ └────────────────┘               │
│ ( Start again )   All demos      │
```

Place match = `sum(weight × score) / sum(weight)` over the place's trait weights. If no trait rose above neutral the type reads "The Open Mind" and the text asks the user to try again.
Keyboard: focus lands on the results block. Screen reader: "Results. Your travel style is The Trailblazer." The poster is one image with a text description of the type, top three traits and the place. It is a preview only: no image export.

### 2.6 States

```
Loading                 Empty                        Error                          Resume
(flat block, fades)     (dashed card)                (circle with !)                (circular arrow)
Packing your            No destinations yet          We lost the signal             Pick up where you left off
destinations…           This deck has no places      The destinations could not    You have been through 3 of 8
                        to swipe. Choose another     be loaded. Check your         places. Continue your journey
                        experience.                  connection and try again.     or start again?
                        ( Back to all demos )        ( Try again )                 ( Keep going )   Start over
```

Keyboard and screen-reader behaviour as in 1.6.

---

## 3. Haunted theme on any screen

Same screens, same grammar, same action labels and meaning. The palette swaps to near-black purple with one orange accent, and every illustration is remapped to purples plus orange. One quiet motif: a small ghost silhouette on the card back (seen during the flip), on the state screens and in the theme switch. A few copy swaps come from the copy map (`poc/haunted-copy.js`): the prompt, the faint line, the button sublabels ("a crypt treat", "monster fuel", "let it haunt someone else", "sign me up"), the results headline ("Spooky snacks, sorted!", "Phantom traveller") and one section title. There is no mist, cobweb, flicker or glow. The switch is a toggle button with `aria-pressed` and the accessible name "Haunted theme"; switching updates the copy in place.
