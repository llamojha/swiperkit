/* FoodSense app config (PoC): objective answers, score, streak, review list.
   Words for kids: ONE pair everywhere, "Everyday food" (right) and "Sometimes food" (left). */
(function () {
  var E = SwipeKit.esc;
  var EVERY = 'Everyday food', SOME = 'Sometimes food';
  var cards = [
    { id: 'broccoli', name: 'Broccoli', emoji: '🥦', facts: ['Lots of fibre', 'Vitamins C and K'], answer: 'right', topic: 'Vegetables', why: 'Broccoli is full of fibre and vitamins, so it is a great everyday food.' },
    { id: 'fizzy', name: 'Fizzy drink', emoji: '🥤', facts: ['Very sweet', 'No fibre'], answer: 'left', topic: 'Added sugar', why: 'A fizzy drink holds several spoonfuls of added sugar, so keep it for special days.' },
    { id: 'apple', name: 'Apple', emoji: '🍎', facts: ['Crunchy', 'Natural sweetness'], answer: 'right', topic: 'Fruit', why: 'An apple has fibre and its sugar comes packed inside the fruit, which makes it a smart everyday snack.' },
    { id: 'fries', name: 'Deep-fried chips', emoji: '🍟', facts: ['Fried in oil', 'Very salty'], answer: 'left', topic: 'Fried foods', why: 'Frying soaks the chips in oil and they are often salty, so they are a sometimes food.' },
    { id: 'lentils', name: 'Lentil soup', emoji: '🍲', facts: ['Plant protein', 'Keeps you full'], answer: 'right', topic: 'Beans and protein', why: 'Lentils give you protein and fibre, which keeps your energy steady.' },
    { id: 'donut', name: 'Glazed donut', emoji: '🍩', facts: ['Sugar glaze', 'Fried dough'], answer: 'left', topic: 'Added sugar', why: 'A donut is mostly sugar and fried dough, so it is a treat, not an everyday snack.' },
    { id: 'yogurt', name: 'Plain yogurt', emoji: '🥣', facts: ['Calcium', 'No added sugar'], answer: 'right', topic: 'Dairy', why: 'Plain yogurt gives you calcium and protein without any added sugar.' },
    { id: 'spread', name: 'Chocolate spread', emoji: '🍫', facts: ['Mostly sugar', 'Sweet and sticky'], answer: 'left', topic: 'Sweet spreads', why: 'Most chocolate spread is sugar and palm oil, so a thin layer now and then is plenty.' }
  ];
  var byId = {}; cards.forEach(function (c) { byId[c.id] = c; });
  function groupOf(side) { return side === 'right' ? EVERY : SOME; }
  function tally(ans) {
    var score = 0, streak = 0, best = 0, misses = [], topics = {};
    ans.forEach(function (a) {
      var c = byId[a.id], ok = a.side === c.answer;
      topics[c.topic] = topics[c.topic] === false ? false : ok;
      if (ok) { score++; streak++; best = Math.max(best, streak); } else { streak = 0; misses.push(c); }
    });
    return { score: score, streak: streak, best: best, misses: misses, topics: topics };
  }
  SwipeKit.initTheme();
  SwipeKit.mount(document.getElementById('app'), {
    id: 'foodsense', title: 'FoodSense',
    cards: cards, restartLabel: 'Play again', feedbackMode: 'banner',
    actions: { left: { label: SOME, icon: '🍩' }, right: { label: EVERY, icon: '🥦' } },
    texts: {
      'tagline': 'Sort each food: is it an Everyday food or a Sometimes food?',
      'howto': '<b>How to play:</b> drag the food to <b>' + EVERY + '</b> (right) or <b>' + SOME + '</b> (left). The buttons and the <kbd>←</kbd> <kbd>→</kbd> keys work too. <b>Score</b> counts foods sorted right. <b>Streak</b> counts right answers in a row.',
      'left.sub': 'not every day',
      'right.sub': 'most days',
      'result.high': 'Food whiz!',
      'result.mid': 'Nice sorting!',
      'result.low': 'Good start. Let us look at the tricky ones.',
      'review.title': 'Review these'
    },
    cardLabel: function (c) { return c.name; },
    renderCard: function (c) {
      return '<div class="fs-card"><div class="fs-tile" aria-hidden="true">' + c.emoji + '</div><h2 class="fs-name">' + E(c.name) + '</h2><ul class="fs-facts">' + c.facts.map(function (f) { return '<li>' + E(f) + '</li>'; }).join('') + '</ul></div>';
    },
    evaluate: function (c, side, ans) {
      var ok = side === c.answer, t = tally(ans), grp = groupOf(c.answer);
      return { kind: ok ? 'good' : 'bad', title: ok ? '✔ Correct!' : '✖ Not quite',
        text: E(c.name) + ' is ' + (c.answer === 'right' ? 'an ' : 'a ') + '<b>' + grp + '</b>.', why: E(c.why),
        announce: c.name + ': ' + (ok ? 'correct' : 'not quite') + '. ' + c.name + ' is ' + (c.answer === 'right' ? 'an ' : 'a ') + grp + '. Score ' + t.score + '. Streak ' + t.streak + ' in a row. Press the Why button to hear why.' };
    },
    renderInfo: function (ans) {
      var t = tally(ans);
      return '⭐ <b>' + t.score + '</b> right · 🔥 <b>' + t.streak + '</b> in a row';
    },
    renderResults: function (ans, T) {
      var t = tally(ans), n = cards.length, pct = Math.round(t.score / n * 100);
      var msg = t.score >= 7 ? T('result.high') : t.score >= 5 ? T('result.mid') : T('result.low');
      var strong = Object.keys(t.topics).filter(function (k) { return t.topics[k]; });
      return '<div class="fs-result"><h2 class="sk-title" style="font-size:var(--sk-text-xl)">' + msg + '</h2>' +
        '<div class="fs-ring" style="--pct:' + pct + '" role="img" aria-label="You sorted ' + t.score + ' of ' + n + ' foods right"><div class="fs-ring-in"><span>' + t.score + ' / ' + n + '<small>foods sorted right</small></span></div></div>' +
        '<p>Your score is how many foods you put in the right group: ' + EVERY + ' or ' + SOME + '. Your longest streak was <b>' + t.best + '</b> right in a row.</p>' +
        (strong.length ? '<h3>You know these well</h3><ul class="fs-stickers">' + strong.map(function (s) { return '<li>✔ ' + E(s) + '</li>'; }).join('') + '</ul>' : '') +
        (t.misses.length ? '<h3>' + T('review.title') + '</h3><ul class="fs-review">' + t.misses.map(function (c) { return '<li><span class="fs-em" aria-hidden="true">' + c.emoji + '</span><strong>' + E(c.name) + ' is ' + (c.answer === 'right' ? 'an ' : 'a ') + groupOf(c.answer) + '</strong><p>' + E(c.why) + '</p></li>'; }).join('') + '</ul>' : '<h3>Nothing to review. Perfect round!</h3>') +
        '</div>';
    },
    resultAnnounce: function (ans) { var t = tally(ans); return 'Results. You sorted ' + t.score + ' of ' + cards.length + ' foods right.'; },
    copy: {
      loading: { emoji: '🍽️', title: 'Setting the table…', body: 'Your foods are on their way.' },
      empty: { emoji: '🥄', title: 'No foods here yet', body: 'This deck has no cards. Pick another game to play.' },
      error: { emoji: '🍳', title: 'Oops, the cards got scrambled', body: 'We could not load the foods. Check your internet and try again.' },
      resume: function (i, n) { return { emoji: '👋', title: 'Welcome back!', body: 'You sorted ' + i + ' of ' + n + ' foods. Keep going or start a fresh round?' }; }
    }
  });
})();
