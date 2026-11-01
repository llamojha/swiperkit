/* TravelTaste app config (PoC): no right answer, traits add up, profile + places. */
(function () {
  var E = SwipeKit.esc;
  var traits = [
    { k: 'adventure', name: 'Adventure', what: 'You like challenge, effort and the outdoors.' },
    { k: 'culture', name: 'Culture', what: 'You like history, museums and local stories.' },
    { k: 'food', name: 'Food', what: 'You travel to eat, taste and cook.' },
    { k: 'nature', name: 'Nature', what: 'You look for quiet landscapes and fresh air.' },
    { k: 'nightlife', name: 'Nightlife', what: 'You enjoy bars, music and late evenings.' },
    { k: 'relaxation', name: 'Relaxation', what: 'You want slow days and real rest.' }
  ];
  var cards = [
    { id: 'huts', title: 'Hiking between mountain huts', kicker: 'Alps · 3 days', line: 'A bunk each night, soup at sunset, a ridge at sunrise.', emoji: '⛰️', art: ['#3b6e8f', '#9bc4d9'], w: { adventure: 3, nature: 3 } },
    { id: 'market', title: 'A night market, one stall at a time', kicker: 'Street food · after dark', line: 'Smoke, noodles and strangers sharing a bench.', emoji: '🍜', art: ['#b5532a', '#f0a45c'], w: { food: 3, nightlife: 2, culture: 1 } },
    { id: 'villa', title: 'A quiet villa above the beach', kicker: 'Coast · 5 days', line: 'No plans, a hammock and the sound of waves.', emoji: '🏖️', art: ['#2f8f8a', '#f2d49b'], w: { relaxation: 3, nature: 1 } },
    { id: 'museum', title: 'A day lost in an old-town museum', kicker: 'City · rainy day', line: 'Painted ceilings, a long lunch, a bookshop on the way home.', emoji: '🏛️', art: ['#7a5c8f', '#d8c3a5'], w: { culture: 3, food: 1 } },
    { id: 'camper', title: 'A camper van on empty northern roads', kicker: 'Road trip · 10 days', line: 'Cold mornings, wide skies, the next town is 200 km away.', emoji: '🚐', art: ['#34506b', '#8fb0a1'], w: { adventure: 2, nature: 3 } },
    { id: 'rooftop', title: 'Rooftop bars and late city streets', kicker: 'City break · weekend', line: 'Live music, neon and an unplanned breakfast at 3 am.', emoji: '🍸', art: ['#51306e', '#e0689a'], w: { nightlife: 3, culture: 1, food: 1 } },
    { id: 'spa', title: 'Thermal pools and a slow spa day', kicker: 'Mountains · steam and snow', line: 'Warm water, cold air, a book you finally finish.', emoji: '♨️', art: ['#5a8f8b', '#c9e3df'], w: { relaxation: 3, nature: 1 } },
    { id: 'cooking', title: 'A cooking class in a hill village', kicker: 'Countryside · 1 day', line: 'Knead, chop, taste, then eat what you made with the family.', emoji: '🍳', art: ['#a8742a', '#e8c77a'], w: { food: 3, culture: 2, relaxation: 1 } }
  ];
  var places = [
    { n: 'Madeira', why: 'Cliff trails, warm evenings and quiet coves.', t: ['nature', 'adventure', 'relaxation'] },
    { n: 'Lisbon', why: 'Tiled streets, grilled fish and fado after midnight.', t: ['food', 'culture', 'nightlife'] },
    { n: 'Kyoto', why: 'Old temples, tea houses and a food market worth a morning.', t: ['culture', 'food', 'nature'] },
    { n: 'Iceland', why: 'Glaciers, geothermal pools and long empty roads.', t: ['nature', 'adventure', 'relaxation'] },
    { n: 'Ubud, Bali', why: 'Rice terraces, cooking classes and slow mornings.', t: ['relaxation', 'food', 'nature'] },
    { n: 'Berlin', why: 'Late clubs, big museums and cheap street food.', t: ['nightlife', 'culture', 'food'] }
  ];
  var types = { adventure: 'The Trailblazer', culture: 'The Storyteller', food: 'The Taste Hunter', nature: 'The Wanderer', nightlife: 'The Night Owl', relaxation: 'The Slow Traveller' };
  var byId = {}; cards.forEach(function (c) { byId[c.id] = c; });
  var max = {}; traits.forEach(function (t) { max[t.k] = 0; }); cards.forEach(function (c) { for (var k in c.w) max[k] += c.w[k]; });
  function profile(ans) {
    var got = {}; traits.forEach(function (t) { got[t.k] = 0; });
    ans.forEach(function (a) { if (a.side === 'right') { var w = byId[a.id].w; for (var k in w) got[k] += w[k]; } });
    var p = {}; traits.forEach(function (t) { p[t.k] = Math.round(got[t.k] / max[t.k] * 100); }); return p;
  }
  function nameOf(k) { return traits.filter(function (t) { return t.k === k; })[0].name; }
  function ranked(p) { return traits.slice().sort(function (a, b) { return p[b.k] - p[a.k]; }); }
  function meter(p, up) {
    return '<ul class="tt-meter" aria-label="Your traits so far">' + traits.map(function (t) {
      return '<li class="' + (up && up.indexOf(t.k) > -1 ? 'is-up' : '') + '"><div class="row"><span>' + t.name + '</span><b>' + p[t.k] + '%</b></div><div class="tt-bar" aria-hidden="true"><i style="--v:' + p[t.k] + '"></i></div></li>';
    }).join('') + '</ul><p style="margin:6px 0 0;color:var(--sk-color-muted);font-size:var(--sk-text-sm)">Each bar grows when you love a place that has that trait. A full bar means you loved every place with it.</p>';
  }
  SwipeKit.mount(document.getElementById('app'), {
    id: 'traveltaste', title: 'TravelTaste', tagline: 'Eight places, no wrong answers. Find out what kind of traveller you are.',
    cards: cards, mode: 'flow', restartLabel: 'Start again',
    actions: { left: { label: 'Not for me', icon: '✕' }, right: { label: 'Love it', icon: '♥' } },
    hint: 'Drag a place to <b>Love it</b> (right) or <b>Not for me</b> (left). Buttons and the arrow keys work too.',
    cardLabel: function (c) { return c.title; },
    renderCard: function (c) {
      return '<div class="tt-card"><div class="tt-art" style="--art-a:' + c.art[0] + ';--art-b:' + c.art[1] + '" aria-hidden="true"><span>' + c.emoji + '</span></div>' +
        '<div class="tt-body"><p class="tt-kicker">' + E(c.kicker) + '</p><h2 class="tt-title">' + E(c.title) + '</h2><p class="tt-line">' + E(c.line) + '</p></div></div>';
    },
    evaluate: function (c, side, ans) {
      var ks = Object.keys(c.w), names = ks.map(nameOf).join(' and ');
      if (side === 'right') return { kind: 'neutral', title: '♥ Loved it', text: 'Your <b>' + names + '</b> bars went up.', up: ks, announce: c.title + ': loved. ' + names + ' went up.' };
      return { kind: 'neutral', title: '✕ Passed', text: 'Nothing added. We will look for what you do like.', up: [], announce: c.title + ': not for me. No traits changed.' };
    },
    renderStats: function (ans, res) { return meter(profile(ans), res && res.up); },
    renderResults: function (ans) {
      var p = profile(ans), top = ranked(p), type = types[top[0].k];
      var match = places.map(function (pl) { var s = pl.t.reduce(function (a, k) { return a + p[k]; }, 0) / pl.t.length; return { pl: pl, m: Math.round(s) }; }).sort(function (a, b) { return b.m - a.m; }).slice(0, 3);
      var empty = top[0] && p[top[0].k] === 0;
      return '<div class="tt-result"><header><p class="tt-eyebrow">Your travel style</p><h2 class="tt-type" tabindex="-1">' + (empty ? 'The Open Mind' : type) + '</h2>' +
        '<p>' + (empty ? 'You passed on every place, so no trait stood out. Try again and love a few.' : 'You lean most towards <b>' + top[0].name.toLowerCase() + '</b> and <b>' + top[1].name.toLowerCase() + '</b>. Your type is named after your strongest trait.') + '</p></header>' +
        '<div class="tt-cols"><section aria-labelledby="h-tr"><h3 id="h-tr">Your traits</h3><p style="margin:0 0 12px;color:var(--sk-color-muted)">Each percentage shows how much of that trait you loved in these eight places. 100% means all of it.</p><ul class="tt-traits">' +
        top.map(function (t) { return '<li><div class="row"><b>' + t.name + '</b><span>' + p[t.k] + '%</span></div><div class="tt-bar" aria-hidden="true"><i style="--v:' + p[t.k] + '"></i></div><span class="what">' + t.what + '</span></li>'; }).join('') + '</ul></section>' +
        '<section aria-labelledby="h-pl"><h3 id="h-pl">Places you may enjoy</h3><p style="margin:0 0 12px;color:var(--sk-color-muted)">Match is the average of your scores for what each place is known for.</p><ol class="tt-places" style="padding:0">' +
        match.map(function (x) { return '<li><b>' + E(x.pl.n) + '</b><span>' + x.m + '% match</span><p>' + E(x.pl.why) + '</p></li>'; }).join('') + '</ol></section></div>' +
        '<section aria-labelledby="h-sh"><h3 id="h-sh">Share your card</h3><p style="margin:0 0 12px;color:var(--sk-color-muted)">A preview of the picture you could share. Saving as an image is not part of this prototype.</p>' +
        '<div class="tt-share" role="img" aria-label="Share card preview: ' + (empty ? 'The Open Mind' : type) + ', top traits ' + top.slice(0, 3).map(function (t) { return t.name + ' ' + p[t.k] + ' percent'; }).join(', ') + '"><div><small>MY TRAVEL STYLE</small><p class="big">' + (empty ? 'The Open Mind' : type) + '</p></div>' +
        '<ul>' + top.slice(0, 3).map(function (t) { return '<li><div class="row" style="display:flex;justify-content:space-between"><span>' + t.name + '</span><b>' + p[t.k] + '%</b></div><div class="tt-bar" style="background:var(--sk-color-chip)"><i style="--v:' + p[t.k] + '"></i></div></li>'; }).join('') + '</ul><small>🧭 TravelTaste · find yours</small></div></section></div>';
    },
    resultAnnounce: function (ans) { var p = profile(ans); return 'Results. Your travel style is ' + types[ranked(p)[0].k] + '.'; },
    copy: {
      loading: { emoji: '🧭', title: 'Packing your destinations…', body: 'One moment while we lay out the map.' },
      empty: { emoji: '🗺️', title: 'No destinations yet', body: 'This deck has no places to swipe. Choose another experience.' },
      error: { emoji: '🛰️', title: 'We lost the signal', body: 'The destinations could not be loaded. Check your connection and try again.' },
      resume: function (i, n) { return { emoji: '🧳', title: 'Pick up where you left off', body: 'You have been through ' + i + ' of ' + n + ' places. Continue your journey or start again?' }; }
    }
  });
  SwipeKit.initTheme();
})();
