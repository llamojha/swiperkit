# SwiperKit flows and screen states

Wireframes for both apps at phone width (320–390px). All of these exist in the [prototype](poc/README.md). Open `foodsense.html?state=loading` (also `error`, `empty`, `resume`) to see the state screens.

Shared rules for every screen:

- Plain labels only. The two actions are named by the app: **Occasional / Healthy** and **Not for me / Love it**.
- Every action has a button, an arrow key (← →) and a drag. The keys are printed under the buttons.
- A hidden `aria-live="polite"` region speaks every result. The visible feedback panel is for sighted users; it is not a second live region, so nothing is read twice.
- Focus ring on every control (3px, theme focus colour, 3px offset). Targets are at least 44×44px.
- With `prefers-reduced-motion`, cards fade out instead of flying, there is no tilt and no snap-back animation, and mist and flicker stop.
- Resume: progress is saved on this device after every card.

## Flow

```
FoodSense                                   TravelTaste
Card 1 ─ answer ─▶ explanation ─ Next ─▶    Card 1 ─ love / pass ─▶ trait note ─▶ Card 2
  ... 8 cards ...                             ... 8 cards ...
  ▶ Results (score, review) ─ Play again      ▶ Results (type, traits, places, share card) ─ Start again

Any time: leave the page, come back ─▶ "Welcome back" ─ Keep going / Start over
Deck cannot load ─▶ Error ─ Try again       Deck has no cards ─▶ Empty ─ Back to all demos
```

---

## 1. FoodSense

### 1.1 First screen and card

The first screen is the first card, with a short "How to play" strip. The strip disappears after the first answer.

```
┌──────────────────────────────┐
│ ← All demos   [🎃 Haunted: off] │
│ FoodSense                      │
│ Sort each food: everyday or    │
│ sometimes?                     │
│ Card 1 of 8  ▭▭▭▭▭▭▭▭▭▭       │
│ ⭐ Score 0 (1 point per right) │
│ 🔥 Streak 0 (right in a row)   │
│ ┌ How to play: drag the food ┐ │
│ │ to Healthy (right) or      │ │
│ │ Occasional (left)…         │ │
│ └────────────────────────────┘ │
│ ╔══════════════════════════╗   │
│ ║        ( 🥦 )            ║   │
│ ║        Broccoli          ║   │
│ ║ [Lots of fibre][Vitamins]║   │
│ ╚══════════════════════════╝   │
│ [🍩 Occasional ←] [🥦 Healthy →]│
│ Keyboard: ← Occasional  → Healthy│
└──────────────────────────────┘
```

Keyboard: Tab order is back link, Haunted switch, Occasional, Healthy. ← and → answer from anywhere on the page.
Screen reader: the card is a group named "Card 1 of 8: Broccoli". Progress bar reads "0 of 8 cards finished".

### 1.2 Drag feedback

```
        ╔════════════════╗  tilts up to 18°
 [HEALTHY]║  ( 🥦 )       ║   label grows in with distance dragged
        ╚════════════════╝  (Occasional label appears top right when dragging left)
```

Release past about a quarter of the card width to answer. Release earlier and the card springs back. The buttons give the same effect: the label flashes, then the card flies off.
Screen reader: dragging is not announced step by step; the result is.

### 1.3 Answer feedback (explanation)

The card flies away and a panel explains. The game waits here so a child can read.

```
│ ⭐ Score 1   🔥 Streak 1        │
│ ┌────────────────────────────┐ │
│ │ [✔ Correct!]               │ │
│ │ Broccoli is full of fibre  │ │
│ │ and vitamins, so it is a   │ │
│ │ great everyday food.       │ │
│ │ [ Next card → ]            │ │
│ └────────────────────────────┘ │
```

Wrong answer: badge reads "✖ Not quite" (brick colour) with the same explanation. Colour is never the only cue.
Keyboard: focus moves to **Next card**. Enter or Space presses it; → also advances. The card actions are off until then.
Screen reader (live): "Broccoli: correct. Broccoli is full of fibre and vitamins… Score 1. Streak 1."
After Next, focus moves to the new card (group "Card 2 of 8: Fizzy drink") and it is read.

### 1.4 Progress

Text "Card 3 of 8" plus a bar. The bar counts finished cards. Score and streak each carry a short explanation in brackets.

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
│ ┌ 🥤 Fizzy drink is Occasional ┐│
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
│ ← All demos   [🎃 Haunted: off] │
│ TravelTaste                    │
│ Eight places, no wrong answers.│
│ Card 1 of 8  ▭▭▭▭▭▭▭▭          │
│ Adventure 0%   Culture 0%      │
│ Food 0%        Nature 0%       │
│ Nightlife 0%   Relaxation 0%   │
│ Each bar grows when you love a │
│ place that has that trait.     │
│ ┌ Drag a place to Love it (right)│
│ │ or Not for me (left)…        │
│ ┌──────────────────────────┐   │
│ │  ░░░░ art ░░░░    ┌┄┐stamp│  │
│ │       ⛰️                  │  │
│ ├──────────────────────────┤   │
│ │ ALPS · 3 DAYS             │  │
│ │ Hiking between mountain   │  │
│ │ huts                      │  │
│ │ A bunk each night, soup…  │  │
│ └──────────────────────────┘   │
│ [✕ Not for me ←] [♥ Love it →] │
│ Keyboard: ← Not for me → Love it│
└──────────────────────────────┘
```

Keyboard and screen reader as in 1.1. The card group is named "Card 1 of 8: Hiking between mountain huts". Art is decorative (`aria-hidden`); the title and line carry the meaning.

### 2.2 Drag feedback

Same behaviour as FoodSense with a gentler feel: tilt up to 6°, no overshoot. Labels read **Love it** (top left) and **Not for me** (top right).

### 2.3 Trait nudge

No pause. After each swipe the next card arrives at once. A one-line note under the meter says what changed and the touched bars highlight.

```
│ Adventure 100% ▮▮▮▮▮  Culture 0% │
│ ...                              │
│ [♥ Loved it] Your Adventure and  │
│ Nature bars went up.             │
```

Pass: "[✕ Passed] Nothing added. We will look for what you do like."
Screen reader (live): "Hiking between mountain huts: loved. Adventure and Nature went up. Next: A night market, one stall at a time." Trait bars are text first ("Adventure 37%"), so the bar graphic is optional for a screen reader.

### 2.4 Progress

"Card 4 of 8" and a bar. The meter above explains itself: "Each bar grows when you love a place that has that trait. A full bar means you loved every place with it."

### 2.5 Results

Mobile order: type, traits, places, share card. At 720px and wider the traits and places sit side by side.

```
│ YOUR TRAVEL STYLE                │
│ The Trailblazer                  │
│ You lean most towards adventure  │
│ and nature. Your type is named   │
│ after your strongest trait.      │
│ Your traits                      │
│ Each percentage shows how much of│
│ that trait you loved in these    │
│ eight places. 100% means all.    │
│ Adventure  100% ▮▮▮▮▮▮▮▮▮▮      │
│ You like challenge, effort and…  │
│ …                                │
│ Places you may enjoy             │
│ Match is the average of your     │
│ scores for what each place is    │
│ known for.                       │
│ 1 Kyoto           87% match      │
│   Old temples, tea houses…       │
│ …                                │
│ Share your card                  │
│ ┌ MY TRAVEL STYLE ┐              │
│ │ The Trailblazer │ 4:5 card     │
│ │ Adventure 100%  │              │
│ │ Food 88%  Nature 88%           │
│ └─ 🧭 TravelTaste ┘              │
│ [ Start again ]  [ All demos ]   │
```

If every card was passed: type reads "The Open Mind" and the text asks the user to try again.
Keyboard: focus lands on the results block. Screen reader: "Results. Your travel style is The Trailblazer." Headings: h2 for the type, h3 for each section. The share card is one image with a text description of the type and top three traits. Saving it as an image is out of scope for the PoC.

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

Same screens and same labels. Only colours, glow and decoration change. Decoration is in pseudo-elements, so a screen reader hears nothing extra, apart from the 👻 added after the app title, which is also a pseudo-element. The switch is a toggle button with `aria-pressed`.
