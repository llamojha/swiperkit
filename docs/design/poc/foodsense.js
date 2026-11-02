/* FoodSense app config (PoC): objective answers, score, streak, review list.
   Words for kids: ONE pair everywhere, "Everyday food" (right) and "Sometimes food" (left).
   The stat row shows score, streak and cards left. It never previews the answer. */
(function () {
  var E = SwipeKit.esc, A = FoodArt;
  var EVERY = 'Everyday food', SOME = 'Sometimes food';
  var cards = [
    { id: 'broccoli', name: 'Broccoli', facts: ['Lots of fibre', 'Vitamins C and K'], answer: 'right', topic: 'Vegetables', why: 'Broccoli is full of fibre and vitamins, so it is a great everyday food.' },
    { id: 'fizzy', name: 'Fizzy drink', facts: ['Very sweet', 'No fibre'], answer: 'left', topic: 'Added sugar', why: 'A fizzy drink holds several spoonfuls of added sugar, so keep it for special days.' },
    { id: 'apple', name: 'Apple', facts: ['Crunchy', 'Natural sweetness'], answer: 'right', topic: 'Fruit', why: 'An apple has fibre and its sugar comes packed inside the fruit, which makes it a smart everyday snack.' },
    { id: 'fries', name: 'Deep-fried chips', facts: ['Fried in oil', 'Very salty'], answer: 'left', topic: 'Fried foods', why: 'Frying soaks the chips in oil and they are often salty, so they are a sometimes food.' },
    { id: 'lentils', name: 'Lentil soup', facts: ['Plant protein', 'Keeps you full'], answer: 'right', topic: 'Beans and protein', why: 'Lentils give you protein and fibre, which keeps your energy steady.' },
    { id: 'donut', name: 'Glazed donut', facts: ['Sugar glaze', 'Fried dough'], answer: 'left', topic: 'Added sugar', why: 'A donut is mostly sugar and fried dough, so it is a treat, not an everyday snack.' },
    { id: 'yogurt', name: 'Plain yogurt', facts: ['Calcium', 'No added sugar'], answer: 'right', topic: 'Dairy', why: 'Plain yogurt gives you calcium and protein without any added sugar.' },
    { id: 'spread', name: 'Chocolate spread', facts: ['Mostly sugar', 'Sweet and sticky'], answer: 'left', topic: 'Sweet spreads', why: 'Most chocolate spread is sugar and palm oil, so a thin layer now and then is plenty.' }
  ];
  var byId = {}; cards.forEach(function (c) { byId[c.id] = c; });
  function groupOf(side) { return side === 'right' ? EVERY : SOME; }
  function article(side) { return side === 'right' ? 'an ' : 'a '; }
  function tally(ans) {
    var score = 0, streak = 0, best = 0, misses = [];
    ans.forEach(function (a) {
      var c = byId[a.id], ok = a.side === c.answer;
      if (ok) { score++; streak++; best = Math.max(best, streak); } else { streak = 0; misses.push(c); }
    });
    return { score: score, streak: streak, best: best, misses: misses };
  }

  /* stat row: score, streak, cards left. Icon + number + a short visible label, always. Icons pulse when their number changes. */
  function stat(icon, value, label, words, pulse) {
    return '<li class="sk-stat fs-stat' + (pulse ? ' is-pulse' : '') + '" tabindex="0"><span class="sk-ico">' + A.icons[icon] + '</span><b class="sk-val" aria-hidden="true">' + value + '</b>' +
      '<span class="sk-lab" aria-hidden="true">' + label + '</span><span class="sk-sr-only">' + words + '</span></li>';
  }
  function renderStats(ans, res) {
    var t = tally(ans), left = cards.length - ans.length, ok = res && res.kind === 'good', had = res && !ok && ans.length > 1 && tally(ans.slice(0, -1)).streak > 0;
    return stat('score', t.score, 'Score', 'Score: ' + t.score + ' foods sorted right', ok) +
      stat('streak', t.streak, 'Streak', 'Streak: ' + t.streak + ' right in a row', ok || had) +
      stat('cards', left, 'Left', 'Cards left: ' + left, !!res);
  }

  SwipeKit.initTheme();
  SwipeKit.mount(document.getElementById('app'), {
    id: 'foodsense', title: 'FoodSense', statsLabel: 'Your game so far',
    cards: cards, restartLabel: 'Play again', brandMark: A.mark,
    actions: { left: { label: SOME }, right: { label: EVERY } },
    texts: {
      'prompt': EVERY + ' or ' + SOME + '?',
      'tagline': 'Sort each food. Get it right to grow your streak.',
      'left.sub': 'not every day',
      'right.sub': 'most days',
      'result.high': 'Food whiz!',
      'result.mid': 'Nice sorting!',
      'result.low': 'Good start. Let us look at the tricky ones.',
      'review.title': 'Review these'
    },
    cardLabel: function (c) { return c.name; },
    renderCard: function (c) {
      return '<div class="fs-card"><div class="fs-art">' + A.art(c.id, true) + '</div><div class="fs-cap"><h2 class="fs-name">' + E(c.name) + '</h2><p class="fs-facts">' + c.facts.map(E).join(' \u00b7 ') + '</p></div></div>';
    },
    renderStats: renderStats,
    /* no preview(): the stat row must not hint at the answer */
    evaluate: function (c, side, ans) {
      var ok = side === c.answer, t = tally(ans), grp = groupOf(c.answer);
      return { kind: ok ? 'good' : 'bad', icon: ok ? 'check' : 'cross', subject: c.name, title: ok ? 'Correct' : 'Not quite',
        text: 'It is ' + article(c.answer) + '<b>' + grp + '</b>.', why: E(c.why),
        announce: c.name + ': ' + (ok ? 'correct' : 'not quite') + '. ' + c.name + ' is ' + article(c.answer) + grp + '. Score ' + t.score + '. Streak ' + t.streak + ' in a row. Press the Why button to hear why.' };
    },
    renderResults: function (ans, T) {
      var t = tally(ans), n = cards.length;
      var msg = t.score >= 7 ? T('result.high') : t.score >= 5 ? T('result.mid') : T('result.low');
      return '<div class="fs-result"><p class="fs-eyebrow">Your score</p>' +
        '<h2 class="fs-score">' + t.score + '<span> / ' + n + '</span></h2><p class="fs-msg">' + msg + '</p>' +
        '<p class="fs-line">Foods sorted into the right group. Longest streak: ' + t.best + ' in a row.</p>' +
        (t.misses.length ? '<h3 class="fs-review-h">' + T('review.title') + '</h3><ul class="fs-review">' + t.misses.map(function (c) {
          return '<li>' + A.art(c.id, false) + '<strong>' + E(c.name) + ' is ' + article(c.answer) + groupOf(c.answer) + '</strong><p>' + E(c.why) + '</p></li>';
        }).join('') + '</ul>' : '<p class="fs-line">Nothing to review. Perfect round!</p>') +
        '</div>';
    },
    resultAnnounce: function (ans) { var t = tally(ans); return 'Results. You sorted ' + t.score + ' of ' + cards.length + ' foods right.'; },
    copy: {
      loading: { icon: 'loading', title: 'Setting the table\u2026', body: 'Your foods are on their way.' },
      empty: { icon: 'empty', title: 'No foods here yet', body: 'This deck has no cards. Pick another game to play.' },
      error: { icon: 'error', title: 'Oops, the cards got scrambled', body: 'We could not load the foods. Check your internet and try again.' },
      resume: function (i, n) { return { icon: 'resume', title: 'Welcome back', body: 'You sorted ' + i + ' of ' + n + ' foods. Keep going or start a fresh round?' }; }
    }
  });
})();
