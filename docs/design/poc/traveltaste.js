/* TravelTaste app config (PoC): no right answer, traits move, profile + places.
   Trait maths follows the engine formula (ADR 0002, stage 5):
     profile[t]  += +1 * w   for Love it,  -0.5 * w  for Not for me   (w = the card's weight for t)
     exposure[t]  = sum of w over the cards answered so far
     score[t]     = clamp01(0.5 + 0.5 * profile[t] / exposure[t])      (50% = neutral; unseen traits stay unseen)
   Place match = sum(w * score) / sum(w) over the place's trait weights.
   The stat row is six trait gauges. While a card is dragged, a dot above each trait the card will move shows
   (dot size = weight). Release or button press then fills or drains those gauges with a short pulse. */
(function () {
  var E = SwipeKit.esc, A = TravelArt;
  var traits = [
    { k: 'adventure', name: 'Adventure', what: 'You like challenge, effort and the outdoors.' },
    { k: 'culture', name: 'Culture', what: 'You like history, museums and local stories.' },
    { k: 'food', name: 'Food', what: 'You travel to eat, taste and cook.' },
    { k: 'nature', name: 'Nature', what: 'You look for quiet landscapes and fresh air.' },
    { k: 'nightlife', name: 'Nightlife', what: 'You enjoy bars, music and late evenings.' },
    { k: 'relaxation', name: 'Relaxation', what: 'You want slow days and real rest.' }
  ];
  var cards = [
    { id: 'huts', title: 'Hiking between mountain huts', kicker: 'Alps \u00b7 3 days', line: 'A bunk each night, soup at sunset, a ridge at sunrise.', w: { adventure: 3, nature: 2 } },
    { id: 'market', title: 'A night market, one stall at a time', kicker: 'Street food \u00b7 after dark', line: 'Smoke, noodles and strangers sharing a bench.', w: { food: 3, nightlife: 2, culture: 1, adventure: 1 } },
    { id: 'villa', title: 'A quiet villa above the beach', kicker: 'Coast \u00b7 5 days', line: 'No plans, a hammock and the sound of waves.', w: { relaxation: 3, nature: 1 } },
    { id: 'museum', title: 'A day lost in an old-town museum', kicker: 'City \u00b7 rainy day', line: 'Painted ceilings, a long lunch, a bookshop on the way home.', w: { culture: 3, food: 1 } },
    { id: 'camper', title: 'A camper van on empty northern roads', kicker: 'Road trip \u00b7 10 days', line: 'Cold mornings, wide skies, the next town is 200 km away.', w: { adventure: 2, nature: 3, relaxation: 1 } },
    { id: 'rooftop', title: 'Rooftop bars and late city streets', kicker: 'City break \u00b7 weekend', line: 'Live music, neon and an unplanned breakfast at 3 am.', w: { nightlife: 3, culture: 1, food: 1 } },
    { id: 'spa', title: 'Thermal pools and a slow spa day', kicker: 'Mountains \u00b7 steam and snow', line: 'Warm water, cold air, a book you finally finish.', w: { relaxation: 3, nature: 1 } },
    { id: 'cooking', title: 'A cooking class in a hill village', kicker: 'Countryside \u00b7 1 day', line: 'Knead, chop, taste, then eat what you made with the family.', w: { food: 3, culture: 2, relaxation: 1 } }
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
  var sceneOf = { adventure: 'huts', culture: 'museum', food: 'market', nature: 'camper', nightlife: 'rooftop', relaxation: 'villa' };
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
  function list(names) { return names.length < 2 ? names.join('') : names.slice(0, -1).join(', ') + ' and ' + names[names.length - 1]; }

  /* ---- stat row: six gauges. Words live in the sr-only text and in the tip (hover, focus). ---- */
  function words(t, v) { return v == null ? t.name + ': not seen yet' : t.name + ': ' + pct(v) + ' percent. 50 percent is neutral.'; }
  function tip(t, v) { return v == null ? t.name + ' \u00b7 not seen yet' : t.name + ' \u00b7 ' + pct(v) + '%'; }
  function renderStats(ans) {
    var s = scores(ans);
    return traits.map(function (t) {
      var v = s[t.k];
      return '<li class="sk-stat tt-stat' + (v == null ? ' is-unseen' : '') + '" tabindex="0" data-k="' + t.k + '"><span class="sk-dot"></span><span class="sk-ico">' + A.gauge(t.k, v == null ? 0 : pct(v)) + '</span>' +
        '<span class="sk-sr-only" data-words>' + words(t, v) + '</span><span class="sk-tip" aria-hidden="true" data-tip>' + tip(t, v) + '</span></li>';
    }).join('');
  }
  function pulse(li) { li.classList.remove('is-pulse'); void li.offsetWidth; li.classList.add('is-pulse'); }
  function updateStats(el, ans, res) {
    var s = scores(ans), hit = (res.up || []).concat(res.down || []);
    el.querySelectorAll('[data-k]').forEach(function (li) {
      var k = li.getAttribute('data-k'), t = traits.filter(function (x) { return x.k === k; })[0], v = s[k];
      li.classList.toggle('is-unseen', v == null);
      li.querySelector('.tt-gauge').style.setProperty('--v', v == null ? 0 : pct(v));
      li.querySelector('[data-words]').textContent = words(t, v);
      li.querySelector('[data-tip]').textContent = tip(t, v);
      if (hit.indexOf(k) > -1) pulse(li);
    });
  }
  /* while dragging: a dot above every trait this card will move, sized by its weight */
  function preview(card, dir, el) {
    el.querySelectorAll('[data-k]').forEach(function (li) {
      var w = card.w[li.getAttribute('data-k')];
      if (w) li.style.setProperty('--d', (4 + w * 2) + 'px');
      li.classList.toggle('is-pre', !!(dir && w));
    });
  }

  SwipeKit.initTheme();
  SwipeKit.mount(document.getElementById('app'), {
    id: 'traveltaste', title: 'TravelTaste', statsLabel: 'Your travel traits. 50 percent is neutral.',
    cards: cards, restartLabel: 'Start again', brandMark: A.mark,
    actions: { left: { label: 'Not for me' }, right: { label: 'Love it' } },
    texts: {
      'prompt': 'Would you go?',
      'tagline': 'Drag right to love it, left to pass. Traits start at neutral.',
      'left.sub': 'skip it',
      'right.sub': 'more like this',
      'result.eyebrow': 'Your travel style',
      'result.places': 'Places you may enjoy',
      'result.share': 'My travel style'
    },
    cardLabel: function (c) { return c.title; },
    renderCard: function (c) {
      return '<div class="tt-card"><div class="tt-art">' + A.scene(c.id) + '</div>' +
        '<div class="tt-cap"><p class="tt-kicker">' + E(c.kicker) + '</p><h2 class="tt-title">' + E(c.title) + '</h2><p class="tt-line">' + E(c.line) + '</p></div></div>';
    },
    renderStats: renderStats, updateStats: updateStats, preview: preview,
    evaluate: function (c, side) {
      var ks = Object.keys(c.w), names = list(ks.map(nameOf));
      if (side === 'right') return { kind: 'neutral', icon: 'up', title: 'Loved it', text: 'Your ' + names + ' went up.', up: ks, down: [], announce: c.title + ': loved. ' + names + ' went up.' };
      return { kind: 'neutral', icon: 'down', title: 'Passed', text: 'Your ' + names + ' went down a little.', up: [], down: ks, announce: c.title + ': not for me. ' + names + ' went down a little.' };
    },
    renderResults: function (ans, T) {
      var s = scores(ans), top = ranked(s), best = s[top[0].k], open = best == null || best <= 0.5;
      var type = open ? 'The Open Mind' : types[top[0].k], pl = topPlaces(s).slice(0, 3), one = pl[0];
      var scene = A.scene(sceneOf[top[0].k]);
      function v(t) { return s[t.k] == null ? 0.5 : s[t.k]; }
      return '<div class="tt-result"><header><p class="tt-eyebrow">' + T('result.eyebrow') + '</p><h2 class="tt-type">' + type + '</h2>' +
        '<p class="tt-lead">' + (open ? 'No trait rose above neutral, so none stood out. Try again and love a few places.' : 'You lean most towards ' + top[0].name.toLowerCase() + ' and ' + top[1].name.toLowerCase() + '. ' + top[0].what) + '</p></header>' +
        '<section aria-labelledby="h-tr"><h3 id="h-tr">Your traits</h3><p class="tt-note">Each starts at 50%, which is neutral. Loved places raise it, passed places lower it.</p><ul class="tt-gauges">' +
        top.map(function (t) { return '<li>' + A.gauge(t.k, pct(v(t))) + '<b>' + pct(v(t)) + '%</b><span>' + t.name + '</span></li>'; }).join('') + '</ul></section>' +
        '<section aria-labelledby="h-pl"><h3 id="h-pl">' + T('result.places') + '</h3><p class="tt-note">Match is the average of your scores for the traits a place is known for.</p><ol class="tt-places">' +
        pl.map(function (x) { return '<li><b>' + E(x.pl.n) + '</b><em>' + pct(x.m) + '% match</em><p>' + E(x.pl.why) + '</p></li>'; }).join('') + '</ol></section>' +
        '<section aria-labelledby="h-sh"><h3 id="h-sh">Share card</h3><p class="tt-note">A preview of the picture you could share. Saving it as an image is not part of this prototype.</p>' +
        '<div class="tt-poster" role="img" aria-label="Share card preview: ' + type + '. Top traits: ' + top.slice(0, 3).map(function (t) { return t.name + ' ' + pct(v(t)) + ' percent'; }).join(', ') + '. Try next: ' + one.pl.n + ', ' + pct(one.m) + ' percent match.">' +
        scene + '<div class="tt-poster-body"><small>' + T('result.share') + '</small><p class="tt-poster-type">' + type + '</p>' +
        '<p class="tt-poster-traits">' + top.slice(0, 3).map(function (t) { return t.name + ' ' + pct(v(t)); }).join(' \u00b7 ') + '</p>' +
        '<div class="tt-poster-foot"><span>Try ' + E(one.pl.n) + '</span><span class="tt-poster-brand">' + A.mark + 'TravelTaste</span></div></div></div></section></div>';
    },
    resultAnnounce: function (ans) { var s = scores(ans); return 'Results. Your travel style is ' + types[ranked(s)[0].k] + '.'; },
    copy: {
      loading: { icon: 'loading', title: 'Packing your destinations\u2026', body: 'One moment while we lay out the map.' },
      empty: { icon: 'empty', title: 'No destinations yet', body: 'This deck has no places to swipe. Choose another experience.' },
      error: { icon: 'error', title: 'We lost the signal', body: 'The destinations could not be loaded. Check your connection and try again.' },
      resume: function (i, n) { return { icon: 'resume', title: 'Pick up where you left off', body: 'You have been through ' + i + ' of ' + n + ' places. Continue your journey or start again?' }; }
    }
  });
})();
