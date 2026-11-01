/* Haunted copy map: THEME CONFIG, not code. Same shape as the app defaults (cfg.texts).
   Only wording changes. Action labels (Everyday food, Sometimes food, Love it, Not for me)
   and what each action does are never overridden here. The real build ships this as part of
   the theme config next to the colour tokens. */
SwipeKit.copyMaps.haunted = {
  foodsense: {
    'prompt': 'A spooky snack. Everyday food or Sometimes food?',
    'tagline': 'Sort each snack. Get it right to grow your streak.',
    'left.sub': 'a crypt treat',
    'right.sub': 'monster fuel',
    'result.high': 'Spooky snacks, sorted!',
    'result.mid': 'Spooky snacks, nearly there!',
    'result.low': 'The spooky snacks tricked you. Let us look at the sneaky ones.',
    'review.title': 'Haunted by these'
  },
  traveltaste: {
    'prompt': 'Would you haunt it?',
    'tagline': 'Each trait starts at 50%. Love a place to raise its traits.',
    'left.sub': 'let it haunt someone else',
    'right.sub': 'sign me up',
    'result.eyebrow': 'Phantom traveller',
    'result.places': 'Haunts you may enjoy',
    'result.share': 'My phantom travel style'
  }
};
