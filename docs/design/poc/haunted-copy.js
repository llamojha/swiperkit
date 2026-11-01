/* Haunted copy map: THEME CONFIG, not code. Same shape as the app defaults (cfg.texts).
   Only wording changes. Action labels (Everyday food, Sometimes food, Love it, Not for me)
   and what each action does are never overridden here. The real build ships this as part of
   the theme config next to the colour tokens. */
SwipeKit.copyMaps.haunted = {
  foodsense: {
    'prompt': 'A spooky snack. Everyday food or Sometimes food?',
    'tagline': 'Drag the snack, or use the buttons or arrow keys.',
    'left.sub': 'a crypt treat',
    'right.sub': 'monster fuel',
    'result.high': 'Spooky snacks, sorted!',
    'result.mid': 'Spooky snacks, nearly there!',
    'result.low': 'The spooky snacks tricked you. Let us look at the sneaky ones.',
    'review.title': 'Haunted by these'
  },
  traveltaste: {
    'prompt': 'Would you haunt it?',
    'tagline': 'Drag right to love it, left to pass. Traits start at neutral.',
    'left.sub': 'let it haunt someone else',
    'right.sub': 'sign me up',
    'result.eyebrow': 'Phantom traveller',
    'result.places': 'Haunts you may enjoy',
    'result.share': 'My phantom travel style'
  }
};
