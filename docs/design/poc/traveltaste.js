/* TravelTaste app config (PoC): no right answer, traits move, profile + places.
   Trait maths follows the engine formula (ADR 0002, stage 5):
     profile[t]  += +1 * w   for Love it,  -0.5 * w  for Not for me   (w = the card's weight for t)
     exposure[t]  = sum of w over the cards answered so far
     score[t]     = clamp01(0.5 + 0.5 * profile[t] / exposure[t])      (50% = neutral; unseen traits stay unseen)
   Place match = sum(w * score) / sum(w) over the place's trait weights. */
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
    { id: 'huts', title: 'Hiking between mountain huts', kicker: 'Alps · 3 days', region: 'Alps', line: 'A bunk each night, soup at sunset, a ridge at sunrise.', emoji: '⛰️', art: ['#3b6e8f', '#9bc4d9'], w: { adventure: 3, nature: 2 } },
    { id: 'market', title: 'A night market, one stall at a time', kicker: 'Street food · after dark', region: 'Asia', line: 'Smoke, noodles and strangers sharing a bench.', emoji: '🍜', art: ['#b5532a', '#f0a45c'], w: { food: 3, nightlife: 2, culture: 1, adventure: 1 } },
    { id: 'villa', title: 'A quiet villa above the beach', kicker: 'Coast · 5 days', region: 'Coast', line: 'No plans, a hammock and the sound of waves.', emoji: '🏖️', art: ['#2f8f8a', '#f2d49b'], w: { relaxation: 3, nature: 1 } },
    { id: 'museum', title: 'A day lost in an old-town museum', kicker: 'City · rainy day', region: 'Old town', line: 'Painted ceilings, a long lunch, a bookshop on the way home.', emoji: '🏛️', art: ['#7a5c8f', '#d8c3a5'], w: { culture: 3, food: 1 } },
    { id: 'camper', title: 'A camper van on empty northern roads', kicker: 'Road trip · 10 days', region: 'North', line: 'Cold mornings, wide skies, the next town is 200 km away.', emoji: '🚐', art: ['#34506b', '#8fb0a1'], w: { adventure: 2, nature: 3, relaxation: 1 } },
    { id: 'rooftop', title: 'Rooftop bars and late city streets', kicker: 'City break · weekend', region: 'City', line: 'Live music, neon and an unplanned breakfast at 3 am.', emoji: '🍸', art: ['#51306e', '#e0689a'], w: { nightlife: 3, culture: 1, food: 1 } },
    { id: 'spa', title: 'Thermal pools and a slow spa day', kicker: 'Mountains · steam and snow', region: 'Mountains', line: 'Warm water, cold air, a book you finally finish.', emoji: '♨️', art: ['#5a8f8b', '#c9e3df'], w: { relaxation: 3, nature: 1 } },
    { id: 'cooking', title: 'A cooking class in a hill village', kicker: 'Countryside · 1 day', region: 'Countryside', line: 'Knead, chop, taste, then eat what you made with the family.', emoji: '🍳', art: ['#a8742a', '#e8c77a'], w: { food: 3, culture: 2, relaxation: 1 } }
  ];
  var places = [
    { n: 'Madeira', why: 'Cliff trails, warm evenings and quiet coves.', w: { nature: 3, adventure: 2, relaxation: 2 } },
    { n: 'Lisbon', why: 'Tiled streets, grilled fish and fado after midnight.', w: { food: 3, culture: 3, nightlife: 2 } },
    { n: 'Kyoto', why: 'Old temples, tea houses and a food market worth a morning.', w: { culture: 3, food: 2, nature: 1 } },
    { n: 'Iceland', why: 'Glaciers, geothermal pools and long empty roads.', w: { nature: 3, adventure: 3, relaxation: 1 } },
    { n: 'Ubud, Bali', why: 'Rice terraces, cooking classes and slow mornings.', w: { relaxation: 3, food: 2, nature: 2 } },
    { n: 'Berlin', why: 'Late clubs, big museums and cheap street food.', w: { nightlife: 3, culture: 2, food: 1 } }
  ];
  var types = { adventure: 'The Trailblazer', culture: 'The Storyteller', food: 'The Taste Hunter', nature: 'The Wanderer', nightlife: 'The Night Owl', relaxation: 'The Slow Traveller' };
  var byId = {}; cards.forEach(function (c) { byId[c.id] = c; });

  /* ---- engine formula ---- */
  function clamp01(x) { return Math.max(0, Math.min(1, x)); }
  function scores(ans) {
    var profile = {}, exposure = {}, s = {};
    traits.forEach(function (t) { profile[t.k] = 0; exposure[t.k] = 0; });
    ans.forEach(function (a) {
      var w = byId[a.id].w;
      for (var k in w) { exposure[k] += w[k]; profile[k] += (a.side === 'right' ? 1 : -0.5) * w[k]; }
    });
    traits.forEach(function (t) { s[t.k] = exposure[t.k] === 0 ? null : clamp01(0.5 + 0.5 * profile[t.k] / exposure[t.k]); });
    return s;
  }
  function pct(v) { return Math.round(v * 100); }
  function match(pl, s) {
    var num = 0, den = 0;
    for (var k in pl.w) { num += pl.w[k] * (s[k] == null ? 0.5 : s[k]); den += pl.w[k]; }
    return num / den;
  }
  function nameOf(k) { return traits.filter(function (t) { return t.k === k; })[0].name; }
  function ranked(s) { return traits.slice().sort(function (a, b) { return (s[b.k] == null ? 0.5 : s[b.k]) - (s[a.k] == null ? 0.5 : s[a.k]); }); }
  function topPlaces(s) { return places.map(function (pl) { return { pl: pl, m: match(pl, s) }; }).sort(function (a, b) { return b.m - a.m; }); }

  /* ---- postage stamp + postmark (inline SVG, decorative) ---- */
  function stamp(region, id) {
    var r = E(region.toUpperCase());
    return '<svg class="tt-stamp" viewBox="0 0 124 100" aria-hidden="true" focusable="false">' +
      '<rect x="64" y="6" width="54" height="68" rx="2" fill="rgb(255 255 255 / 0.2)" stroke="#fff" stroke-width="2.5" stroke-dasharray="4 3"/>' +
      '<rect x="71" y="13" width="40" height="54" fill="none" stroke="#fff" stroke-width="1.2" opacity="0.8"/>' +
      '<path d="M76 56 l9-12 7 8 6-6 9 10z" fill="#fff" opacity="0.8"/><circle cx="98" cy="27" r="5" fill="#fff" opacity="0.8"/>' +
      '<g transform="rotate(-14 44 62)" fill="none" stroke="#fff" stroke-width="2">' +
      '<circle cx="44" cy="62" r="31" fill="rgb(0 0 0 / 0.35)"/><circle cx="44" cy="62" r="22" stroke-width="1.2"/>' +
      '<path id="pm-' + id + '" d="M20.5 62 a23.5 23.5 0 0 1 47 0" stroke="none"/>' +
      '<text font-size="8.5" font-weight="700" letter-spacing="1.2" fill="#fff" stroke="none" text-anchor="middle"><textPath href="#pm-' + id + '" startOffset="50%">' + r + '</textPath></text>' +
      '<line x1="28" y1="62" x2="60" y2="62" stroke-width="1.2"/>' +
      '<text x="44" y="76" font-size="7" font-weight="700" letter-spacing="1.2" fill="#fff" stroke="none" text-anchor="middle">POST</text></g>' +
      '<path d="M84 84 q6 -6 12 0 t12 0 t12 0 M80 92 q6 -6 12 0 t12 0 t12 0" fill="none" stroke="#fff" stroke-width="2" opacity="0.85"/></svg>';
  }

  /* ---- live trait meter: 6 compact cells, bar with a tick at 50% (neutral) ---- */
  function meter(ans, res) {
    var s = scores(ans), up = (res && res.up) || [], down = (res && res.down) || [];
    return '<ul class="tt-meter" aria-label="Your traits so far. 50 percent is neutral.">' + traits.map(function (t) {
      var v = s[t.k], seen = v != null, cls = up.indexOf(t.k) > -1 ? 'is-up' : down.indexOf(t.k) > -1 ? 'is-down' : '';
      var arrow = cls === 'is-up' ? ' ▲' : cls === 'is-down' ? ' ▼' : '';
      return '<li class="' + cls + (seen ? '' : ' is-unseen') + '"><div class="row"><span>' + t.name + '</span><b>' + (seen ? pct(v) + '%' + arrow : 'not seen yet') + '</b></div>' +
        '<div class="tt-bar" aria-hidden="true"><i style="--v:' + (seen ? pct(v) : 50) + '"></i></div></li>';
    }).join('') + '</ul>';
  }

  SwipeKit.initTheme();
  SwipeKit.mount(document.getElementById('app'), {
    id: 'traveltaste', title: 'TravelTaste',
    cards: cards, restartLabel: 'Start again', feedbackMode: 'note',
    actions: { left: { label: 'Not for me', icon: '✕' }, right: { label: 'Love it', icon: '♥' } },
    texts: {
      'tagline': 'Eight places, no wrong answers. Find out what kind of traveller you are.',
      'howto': 'Drag a place to <b>Love it</b> (right) or <b>Not for me</b> (left). The buttons and the <kbd>←</kbd> <kbd>→</kbd> keys work too. Every trait bar starts at <b>50%, which is neutral</b>. Love it raises the traits a place has, Not for me lowers them.',
      'left.sub': 'skip it',
      'right.sub': 'more like this',
      'result.eyebrow': 'Your travel style',
      'result.places': 'Places you may enjoy',
      'result.share': 'My travel style'
    },
    cardLabel: function (c) { return c.title; },
    renderCard: function (c, i) {
      return '<div class="tt-card"><div class="tt-art" style="--art-a:' + c.art[0] + ';--art-b:' + c.art[1] + '" aria-hidden="true"><span class="tt-emoji">' + c.emoji + '</span>' + stamp(c.region, c.id) + '</div>' +
        '<div class="tt-body"><p class="tt-kicker">' + E(c.kicker) + '</p><h2 class="tt-title">' + E(c.title) + '</h2><p class="tt-line">' + E(c.line) + '</p></div></div>';
    },
    evaluate: function (c, side) {
      var ks = Object.keys(c.w), names = ks.map(nameOf).join(' and ');
      if (side === 'right') return { kind: 'neutral', title: '♥ Loved it', text: 'Your <b>' + names + '</b> bars went up.', up: ks, down: [], announce: c.title + ': loved. ' + names + ' went up.' };
      return { kind: 'neutral', title: '✕ Passed', text: 'Your <b>' + names + '</b> bars went down a little.', up: [], down: ks, announce: c.title + ': not for me. ' + names + ' went down a little.' };
    },
    renderInfo: function () { return '50% is neutral · ▲ up ▼ down'; },
    renderMeter: meter,
    renderResults: function (ans, T) {
      var s = scores(ans), top = ranked(s), best = s[top[0].k], open = best == null || best <= 0.5;
      var type = open ? 'The Open Mind' : types[top[0].k], pl = topPlaces(s).slice(0, 3);
      var one = pl[0];
      return '<div class="tt-result"><header><p class="tt-eyebrow">' + T('result.eyebrow') + '</p><h2 class="tt-type" tabindex="-1">' + type + '</h2>' +
        '<p>' + (open ? 'No trait rose above neutral, so none stood out. Try again and love a few places.' : 'You lean most towards <b>' + top[0].name.toLowerCase() + '</b> and <b>' + top[1].name.toLowerCase() + '</b>. Your type is named after your strongest trait.') + '</p></header>' +
        '<div class="tt-cols"><section aria-labelledby="h-tr"><h3 id="h-tr">Your traits</h3><p class="tt-note">Each score starts at 50%, which is neutral. Places you loved push it up, places you passed push it down. 100% means you loved every place with that trait.</p><ul class="tt-traits">' +
        top.map(function (t) { var v = s[t.k] == null ? 0.5 : s[t.k]; return '<li><div class="row"><b>' + t.name + '</b><span>' + pct(v) + '%</span></div><div class="tt-bar" aria-hidden="true"><i style="--v:' + pct(v) + '"></i></div><span class="what">' + t.what + '</span></li>'; }).join('') + '</ul></section>' +
        '<section aria-labelledby="h-pl"><h3 id="h-pl">' + T('result.places') + '</h3><p class="tt-note">Match is the average of your scores for the traits a place is known for. The traits it is known for most count the most.</p><ol class="tt-places">' +
        pl.map(function (x) { return '<li><b>' + E(x.pl.n) + '</b><span>' + pct(x.m) + '% match</span><p>' + E(x.pl.why) + '</p></li>'; }).join('') + '</ol></section></div>' +
        '<section aria-labelledby="h-sh"><h3 id="h-sh">Share your card</h3><p class="tt-note">A preview of the picture you could share. Saving it as an image is not part of this prototype.</p>' +
        '<div class="tt-share" role="img" aria-label="Share card preview: ' + type + '. Top traits: ' + top.slice(0, 3).map(function (t) { return t.name + ' ' + pct(s[t.k] == null ? 0.5 : s[t.k]) + ' percent'; }).join(', ') + '. Try next: ' + one.pl.n + ', ' + pct(one.m) + ' percent match.">' +
        '<div class="tt-share-head"><small>' + T('result.share').toUpperCase() + '</small><p class="big">' + type + '</p><p class="tt-share-sub">' + (open ? 'Ready to love a few places.' : top[0].what) + '</p></div>' +
        '<ul class="tt-share-traits">' + top.slice(0, 3).map(function (t) { var v = pct(s[t.k] == null ? 0.5 : s[t.k]); return '<li><div class="row"><span>' + t.name + '</span><b>' + v + '%</b></div><div class="tt-bar"><i style="--v:' + v + '"></i></div></li>'; }).join('') + '</ul>' +
        '<div class="tt-share-rec"><small>TRY NEXT</small><p><b>' + E(one.pl.n) + '</b> · ' + pct(one.m) + '% match</p></div>' +
        '<small class="tt-share-brand">🧭 TravelTaste</small></div></section></div>';
    },
    resultAnnounce: function (ans) { var s = scores(ans); return 'Results. Your travel style is ' + types[ranked(s)[0].k] + '.'; },
    copy: {
      loading: { emoji: '🧭', title: 'Packing your destinations…', body: 'One moment while we lay out the map.' },
      empty: { emoji: '🗺️', title: 'No destinations yet', body: 'This deck has no places to swipe. Choose another experience.' },
      error: { emoji: '🛰️', title: 'We lost the signal', body: 'The destinations could not be loaded. Check your connection and try again.' },
      resume: function (i, n) { return { emoji: '🧳', title: 'Pick up where you left off', body: 'You have been through ' + i + ' of ' + n + ' places. Continue your journey or start again?' }; }
    }
  });
})();
