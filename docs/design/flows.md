# SwiperKit flows and screen states

Wireframes for both apps at phone width (320–390px). All of these exist in the [prototype](poc/README.md). Open `foodsense.html?state=loading` (also `error`, `empty`, `resume`) to see the state screens.

Shared rules for every screen:

- Plain labels only. The two actions are named by the app: **Sometimes food / Everyday food** and **Not for me / Love it**.
- Every action has a button, an arrow key (← →) and a drag. The keys are printed under the buttons.
- A hidden `aria-live="polite"` region speaks every result. The visible banner is for sighted users; it is not a second live region, so nothing is read twice.
- Focus ring on every control (3px, theme focus colour, 3px offset). Targets are at least 44×44px.
- With `prefers-reduced-motion`, cards fade out instead of flying, there is no tilt and no snap-back animation, and mist and flicker stop.
- Phone first: at 390x844 the card and both buttons are visible without scrolling. The how-to text shows only before the first answer; the **How to play** toggle reopens it.
- Resume: progress is saved on this device after every card.

## Flow

```
FoodSense                                   TravelTaste
Card 1 ─ answer ─▶ banner (Why?) + Card 2 live  Card 1 ─ love / pass ─▶ trait note ─▶ Card 2
  ... 8 cards ...                             ... 8 cards ...
  ▶ Results (score, review) ─ Play again      ▶ Results (type, traits, places, share card) ─ Start again

Any time: leave the page, come back ─▶ "Welcome back" ─ Keep going / Start over
Deck cannot load ─▶ Error ─ Try again       Deck has no cards ─▶ Empty ─ Back to all demos
```

---

## 1. FoodSense

### 1.1 First screen and card

One header row, one meta row, then the how-to strip (before the first answer only), the card and the two buttons.

```
┌──────────────────────────────┐
│ ← Demos FoodSense [🎃 Haunted: off]│
│ Card 1 of 8          [How to play] │
│ ⭐ 0 right · 🔥 0 in a row     │
│ ▭▭▭▭▭▭▭▭▭▭▭▭▭▭▭▭▭▭▭▭▭▭▭▭▭ │
│ ┌ Sort each food: Everyday food ┐│
│ └ or Sometimes food? Drag … ┘  │
│ ╔══════════════════════════╗   │
│ ║        ( 🥦 )            ║   │
│ ║        Broccoli          ║   │
│ ║ [Lots of fibre][Vitamins]║   │
│ ╚══════════════════════════╝   │
│ [🍩 Sometimes food] [🥦 Everyday food]│
│ [← not every day]   [→ most days]    │
└──────────────────────────────┘
```

Keyboard: Tab order is back link, Haunted switch, How to play, Sometimes food, Everyday food. ← and → answer from anywhere on the page.
Screen reader: the card is a group named "Card 1 of 8: Broccoli". Progress bar reads "0 of 8 cards finished".

### 1.2 Drag feedback

```
        ╔════════════════╗  tilts up to 18°
 [EVERYDAY]║  ( 🥦 )       ║   label grows in with distance dragged
        ╚════════════════╝  (Sometimes food label appears top right when dragging left)
```

Release past about a quarter of the card width to answer. Release earlier and the card springs back. The buttons give the same effect: the label flashes, then the card flies off.
Screen reader: dragging is not announced step by step; the result is.

### 1.3 Answer feedback (banner, non-blocking)

The card flies away, a short banner appears between the card and the buttons, and the next card is live at once. **Why?** opens the one-line explanation. Nothing waits for it.

```
│ ⭐ 1 right · 🔥 1 in a row      │
│ (next card is already here)    │
│ ┌────────────────────────────┐ │
│ │ [✔ Correct!] Broccoli is an│ │
│ │ Everyday food.     [Why?]  │ │
│ └────────────────────────────┘ │
   Why? open:
│ │ Broccoli is full of fibre  │ │
│ │ and vitamins, so it is a   │ │
│ │ great everyday food.       │ │
```

Wrong answer: badge reads "✖ Not quite" with the right group named. Colour is never the only cue. A new answer replaces the banner and closes Why?.
Keyboard: Why? is a button reached with Tab (aria-expanded). The arrow keys keep answering.
Screen reader (live): "Broccoli: correct. Broccoli is an Everyday food. Score 1. Streak 1 in a row. Press the Why button to hear why. Next: Fizzy drink." The explanations also fill "Review these" on the results screen.

### 1.4 Progress

Text "Card 3 of 8" plus a thin bar. The bar counts finished cards. The info line reads "2 right · 1 in a row", and How to play says what score and streak mean.

### 1.5 Results

```
│ Nice sorting!                  │
│        ╭───────╮               │
│        │ 6 / 8 │  ring = share │
│        │ foods │               │
│        ╰───────╯               │
│ Your score is how many foods   │
│ you put in the right group.    │
│ Longest streak: 4 right in a row│
│ You know these well            │
│ (✔ Vegetables) (✔ Dairy)       │
│ Review these                   │
│ ┌ 🥤 Fizzy drink is a Sometimes food ┐│
│ │ A fizzy drink holds several… ││
│ └──────────────────────────────┘│
│ [ Play again ]  [ All demos ]  │
```

Perfect round: the review list is replaced by "Nothing to review. Perfect round!"
Keyboard: focus lands on the results block; Tab then reaches Play again and All demos.
Screen reader: "Results. You sorted 6 of 8 foods right." The ring has the text label "You sorted 6 of 8 foods right".

### 1.6 States

```
Loading                 Empty                     Error                       Resume
┌─────────────┐   ┌──────────────────┐   ┌─────────────────────┐   ┌──────────────────┐
│ ░░░░░░░░░░░ │   │ 🥄                │   │ 🍳                   │   │ 👋 Welcome back! │
│ (shimmer)   │   │ No foods here yet │   │ Oops, the cards got  │   │ You sorted 3 of 8│
│ 🍽️ Setting  │   │ This deck has no  │   │ scrambled            │   │ foods.           │
│ the table…  │   │ cards. Pick       │   │ We could not load the│   │ [Keep going]     │
└─────────────┘   │ another game.     │   │ foods. Check your    │   │ [Start over]     │
                  │ [Back to all demos]│  │ internet and try again│  └──────────────────┘
                  └──────────────────┘   │ [Try again]           │
                                         └─────────────────────┘
```

Loading is announced politely (`role="status"`); the shimmer is still under reduced motion. Error uses `role="alert"` and moves focus to its heading. Empty and Resume also take focus to the heading, then Tab reaches the buttons. No raw error text is ever shown.

---

## 2. TravelTaste

### 2.1 First screen and card

```
┌──────────────────────────────┐
│ ← Demos TravelTaste [🎃 Haunted: off]│
│ Card 1 of 8          [How to play] │
│ 50% is neutral · ▲ up ▼ down  │
│ ▭▭▭▭▭▭▭▭▭▭▭▭▭▭▭▭▭▭▭▭▭▭▭▭▭ │
│ Adventure not seen yet  Culture not seen yet │
│ Food      not seen yet  Nature  not seen yet │
│ Nightlife not seen yet  Relaxation not seen yet │
│ ┌ Eight places … Drag a place ┐│
│ ┌──────────────────────────┐   │
│ │  ░░░░ art ░░░░  (ALPS)▭ │   │
│ │       ⛰️          stamp  │   │
│ ├──────────────────────────┤   │
│ │ ALPS · 3 DAYS             │  │
│ │ Hiking between mountain   │  │
│ │ huts                      │  │
│ └──────────────────────────┘   │
│ [✕ Not for me ←] [♥ Love it →] │
└──────────────────────────────┘
```

The stamp is an inline SVG: a perforated postage stamp with a round postmark that prints the place's region on its arc. It is decorative (`aria-hidden`) and sits in the art panel, never over text.
Keyboard and screen reader as in 1.1. The card group is named "Card 1 of 8: Hiking between mountain huts". The how-to strip also says every bar starts at 50%, which is neutral.

### 2.2 Drag feedback

Same behaviour as FoodSense with a gentler feel: tilt up to 6°, no overshoot. Labels read **Love it** (top left) and **Not for me** (top right).

### 2.3 Trait nudge

No pause. After each swipe the next card arrives at once. A one-line note under the card says what changed and the touched bars show ▲ or ▼ next to the value.

```
│ Adventure 81% ▲   Culture 25%   │
│ Nature 100% ▲     Relaxation 100% ▲│
│ [♥ Loved it] Your Relaxation and │
│ Nature bars went up.             │
```

Pass: "[✕ Passed] Your Adventure and Nature bars went down a little."
Maths (engine formula): every trait starts at 50%. `score = clamp01(0.5 + 0.5 × profile / exposure)`, where Love it adds `+1 × weight`, Not for me adds `-0.5 × weight`, and exposure is the total weight of the answered cards with that trait. A trait with no answered card shows "not seen yet" and a dashed bar at the neutral mark. Each bar has a tick at 50%.
Screen reader (live): "Hiking between mountain huts: loved. Adventure and Nature went up. Next: A night market, one stall at a time." Values are text first, so the bar is optional for a screen reader.

### 2.4 Progress

"Card 4 of 8" and a thin bar. The meter explains itself: "50% is neutral", and How to play explains that Love it raises and Not for me lowers.

### 2.5 Results

Mobile order: type, traits, places, share card. At 720px and wider the traits and places sit side by side.

```
│ YOUR TRAVEL STYLE                │
│ The Wanderer                     │
│ You lean most towards nature and │
│ adventure. Your type is named    │
│ after your strongest trait.      │
│ Your traits                      │
│ Each score starts at 50%, which  │
│ is neutral. Loved places push it │
│ up, passed places push it down.  │
│ Nature     89% ▮▮▮▮▮▮▮▮▮▯       │
│ You look for quiet landscapes…   │
│ …sorted high to low…             │
│ Places you may enjoy             │
│ Match is the average of your     │
│ scores for the traits a place is │
│ known for, strongest traits first│
│ 1 Iceland         86% match      │
│ …                                │
│ Share your card (preview)        │
│ ┌ MY TRAVEL STYLE ┐              │
│ │ The Wanderer    │ 4:5 card     │
│ │ one-line trait  │              │
│ │ Nature 89%  Adventure 88%      │
│ │ Culture 79%     │              │
│ │ TRY NEXT Iceland · 86% match   │
│ └─ 🧭 TravelTaste ┘              │
│ [ Start again ]  [ All demos ]   │
```

Recommendation match = `sum(weight × score) / sum(weight)` over the place's trait weights, shown as a percentage.
If no trait rose above neutral the type reads "The Open Mind" and the text asks the user to try again.
Keyboard: focus lands on the results block. Screen reader: "Results. Your travel style is The Wanderer." Headings: h2 for the type, h3 for each section. The share card is one image with a text description of the type, top three traits and the recommendation. It is a preview only: no image export.

### 2.6 States

```
Loading                      Empty                        Error                          Resume
🧭 Packing your              🗺️ No destinations yet       🛰️ We lost the signal         🧳 Pick up where you left off
destinations…                This deck has no places      The destinations could not    You have been through 3 of 8
(shimmer)                    to swipe. Choose another     be loaded. Check your         places. Continue your journey
                             experience.                  connection and try again.     or start again?
                             [Back to all demos]          [Try again]                   [Keep going] [Start over]
```

Keyboard and screen-reader behaviour as in 1.6.

---

## 3. Haunted theme on any screen

Same screens, same action labels and same action meaning. Colours, glow and decoration change, plus a few copy swaps from the theme's copy map (`poc/haunted-copy.js`): the subtitle, the button sublabels ("a crypt treat", "monster fuel", "sign me up"), the results headline ("Spooky snacks, sorted!", "Phantom traveller") and one section title. Decoration is in pseudo-elements placed behind the page, so it cannot cover text or controls, and a screen reader hears nothing extra, apart from the 👻 after the app title. The switch is a toggle button with `aria-pressed`; switching updates the copy in place.
