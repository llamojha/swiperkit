# Slots

Slots are optional React components that replace one default part of `<SwipeSession>`. Most apps need none: the default card face and results screen are a finished product. Add a slot only when the data needs a picture or layout the default cannot show.

| Slot | Replaces | Use it when |
|---|---|---|
| `cardFace` | The front of a card | Cards need an illustration or a custom layout |
| `cardBack` | The back of a card, seen during the flip | The app has its own mark |
| `statIcon` | The icon of one stat | A stat needs its own icon |
| `stateIcon` | The icon on loading, empty, error and resume screens | The app has its own state art |
| `results` | The whole results screen | The result is not a score summary or breakdown |

Pass slots from `app/Game.tsx`: `<SwipeSession slots={{ cardFace: MyFace }} ... />`. A slot reads props only; it holds no game rule. Art must be original flat SVG or CSS shapes that read colours from `--sk-art-*` tokens, so the Haunted variant recolours it. Put each slot in its own file in this folder.
