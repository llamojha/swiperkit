/* SwiperKit design PoC: ONE swipe skeleton used by both apps.
   It knows nothing about food or travel. An app passes cards, two actions, a stat row,
   a card renderer, an evaluate() step and a results renderer.
   Copy that can change per theme lives in cfg.texts; the theme layer overrides it
   through SwipeKit.copyMaps (see haunted-copy.js). Action meaning never changes.
   Imagery: no emoji anywhere. Generic UI glyphs below are inline SVG; app art comes from the app. */
(function (g) {
  'use strict';
  var doc = document, root = doc.documentElement;
  var params = new URLSearchParams(location.search);
  var themeListeners = [];

  function esc(s) { return String(s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function reduced() { return g.matchMedia('(prefers-reduced-motion: reduce)').matches; }
  function tok(name) { return getComputedStyle(doc.body).getPropertyValue(name).trim(); }
  function ms(v) { return parseFloat(v) * (/ms$/.test(v) ? 1 : 1000); }
  function store(key, val) { try { if (val === undefined) return localStorage.getItem(key); if (val === null) localStorage.removeItem(key); else localStorage.setItem(key, val); } catch (e) { return null; } }

  /* ---------- generic UI glyphs (24x24, drawn with currentColor) ---------- */
  var S = ' fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"';
  var GLYPH = {
    back: '<path d="M15 5 L8 12 L15 19"' + S + '/>',
    check: '<path d="M5 12.5 L10 17.5 L19 7"' + S + '/>',
    cross: '<path d="M6 6 L18 18 M18 6 L6 18"' + S + '/>',
    up: '<path d="M12 5 L20 17 H4Z" fill="currentColor"/>',
    down: '<path d="M12 19 L4 7 H20Z" fill="currentColor"/>',
    ghost: '<path fill="currentColor" fill-rule="evenodd" d="M12 2.5C7.4 2.5 4.5 6 4.5 10.5V21.5L7.5 19L10 21.5L12 19.5L14 21.5L16.5 19L19.5 21.5V10.5C19.5 6 16.6 2.5 12 2.5ZM9.3 10a1.4 1.4 0 1 0 .01 0ZM14.7 10a1.4 1.4 0 1 0 .01 0Z"/>',
    loading: '<circle cx="5" cy="12" r="2.4" fill="currentColor"/><circle cx="12" cy="12" r="2.4" fill="currentColor"/><circle cx="19" cy="12" r="2.4" fill="currentColor"/>',
    empty: '<rect x="5" y="3" width="14" height="18" rx="3" fill="none" stroke="currentColor" stroke-width="2" stroke-dasharray="3 3"/>',
    error: '<circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" stroke-width="2"/><path d="M12 7V13" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/><circle cx="12" cy="16.6" r="1.4" fill="currentColor"/>',
    resume: '<path d="M5.2 12a7 7 0 1 0 2.1-5"' + S.replace('2.4', '2') + '/><path d="M4.2 3.8V8.6H9"' + S.replace('2.4', '2') + '/>'
  };
  function icon(name, cls) {
    return '<svg class="sk-i ' + (cls || '') + '" viewBox="0 0 24 24" aria-hidden="true" focusable="false">' + GLYPH[name] + '</svg>';
  }

  function updateLinks() {
    var v = root.getAttribute('data-theme') === 'haunted' ? 'haunted' : 'normal';
    doc.querySelectorAll('a[data-keep-theme]').forEach(function (a) {
      var u = new URL(a.getAttribute('href'), location.href);
      if (v === 'haunted') u.searchParams.set('theme', 'haunted'); else u.searchParams.delete('theme');
      a.setAttribute('href', u.pathname.split('/').pop() + u.search);
    });
  }

  /* ---------- theme toggle (Normal / Haunted), shared by every page ---------- */
  function initTheme() {
    var t = params.get('theme') || store('sk-poc-theme') || 'normal';
    function apply(v) {
      if (v === 'haunted') root.setAttribute('data-theme', 'haunted'); else root.removeAttribute('data-theme');
      store('sk-poc-theme', v);
      doc.querySelectorAll('[data-theme-toggle]').forEach(function (b) {
        b.setAttribute('aria-pressed', v === 'haunted' ? 'true' : 'false'); b.setAttribute('aria-label', 'Haunted theme');
        b.innerHTML = icon('ghost', 'sk-i--sm') + '<span>Haunted ' + (v === 'haunted' ? 'on' : 'off') + '</span>';
      });
      updateLinks();
      themeListeners.forEach(function (f) { f(v); });
    }
    doc.querySelectorAll('[data-theme-toggle]').forEach(function (b) {
      b.addEventListener('click', function () { apply(root.getAttribute('data-theme') === 'haunted' ? 'normal' : 'haunted'); });
    });
    apply(t);
  }

  /* ---------- the deck ---------- */
  function mount(el, cfg) {
    var cards = cfg.cards, n = cards.length;
    var key = 'sk-poc-' + cfg.id;
    var answers = [], index = 0, phase = 'init';
    var L = cfg.actions.left, R = cfg.actions.right;

    /* copy lookup: theme copy map first, then the app default */
    function T(k) {
      var maps = g.SwipeKit.copyMaps || {}, h = root.getAttribute('data-theme') === 'haunted' && maps.haunted && maps.haunted[cfg.id];
      return h && h[k] != null ? h[k] : cfg.texts[k];
    }

    el.innerHTML =
      '<div class="sk-sr-only" aria-live="polite" aria-atomic="true" data-live></div>' +
      '<section class="sk-main" data-main aria-label="' + esc(cfg.title) + '"></section>';
    var main = el.querySelector('[data-main]'), live = el.querySelector('[data-live]');
    function say(t) { live.textContent = ''; setTimeout(function () { live.textContent = t; }, 30); }
    function save() { store(key, JSON.stringify({ answers: answers })); }
    function q(sel) { return main.querySelector(sel); }

    /* state screens: loading, empty, error, resume */
    function stateScreen(kind, c, extra) {
      phase = kind;
      var role = kind === 'error' ? 'alert' : 'status';
      main.innerHTML = (kind === 'loading' ? '<div class="sk-skeleton" aria-hidden="true"></div>' : '') +
        '<div class="sk-state" role="' + role + '">' + icon(c.icon, 'sk-i--state sk-st-ic') + icon('ghost', 'sk-i--state sk-st-ghost') +
        '<h2 tabindex="-1">' + esc(c.title) + '</h2><p>' + esc(c.body) + '</p>' + (extra || '') + '</div>';
      updateLinks(); var h = main.querySelector('h2'); if (kind !== 'loading') h.focus();
    }

    function start() {
      var s = params.get('state');
      if (s === 'loading') return stateScreen('loading', cfg.copy.loading);
      if (s === 'error') return stateScreen('error', cfg.copy.error, '<button class="sk-btn sk-btn--primary" data-retry>Try again</button>');
      if (s === 'empty' || !n) return stateScreen('empty', cfg.copy.empty, '<a class="sk-btn sk-btn--primary" href="index.html" data-keep-theme>Back to all demos</a>');
      var saved = null; try { saved = JSON.parse(store(key) || 'null'); } catch (e) { saved = null; }
      if (s === 'resume') saved = { answers: cards.slice(0, 3).map(function (c) { return { id: c.id, side: 'right' }; }) };
      if (saved && saved.answers && saved.answers.length > 0 && saved.answers.length < n) {
        answers = saved.answers; index = answers.length;
        return stateScreen('resume', cfg.copy.resume(index, n), '<div class="sk-result-actions"><button class="sk-btn sk-btn--primary" data-continue>Keep going</button><button class="sk-btn sk-btn--plain" data-restart>Start over</button></div>');
      }
      if (saved && saved.answers && saved.answers.length >= n) { answers = saved.answers; index = n; return results(true); }
      deck();
    }

    function actionBtn(side, a) {
      var kb = '<kbd aria-hidden="true">' + (side === 'left' ? '\u2190' : '\u2192') + '</kbd>', lb = '<span>' + esc(a.label) + '</span>';
      return '<button type="button" class="sk-btn sk-btn--act sk-btn--' + side + '" data-side="' + side + '" aria-label="' + esc(a.label) + '" aria-keyshortcuts="' + (side === 'left' ? 'ArrowLeft' : 'ArrowRight') + '">' +
        '<span class="sk-btn-top">' + (side === 'left' ? kb + lb : lb + kb) + '</span><span class="sk-btn-sub" aria-hidden="true" data-copy="' + side + '.sub"></span></button>';
    }

    function deck() {
      phase = 'deck';
      main.innerHTML =
        '<div class="sk-progress" role="progressbar" aria-label="Cards finished" aria-valuemin="0" aria-valuemax="' + n + '" aria-valuenow="0"><i></i></div>' +
        '<ul class="sk-stats" data-stats aria-label="' + esc(cfg.statsLabel) + '"></ul>' +
        '<p class="sk-prompt" data-copy="prompt"></p>' +
        '<p class="sk-hint" data-hint></p>' +
        '<div class="sk-stage" data-stage></div>' +
        '<div class="sk-feedback" data-feedback></div>' +
        '<div class="sk-actions">' + actionBtn('left', L) + actionBtn('right', R) + '</div>';
      applyCopy();
      showCard();
    }

    function applyCopy() {
      main.querySelectorAll('[data-copy]').forEach(function (e) { var v = T(e.getAttribute('data-copy')); if (v != null) e.innerHTML = v; });
      setHint();
    }
    /* one faint line: the how-to before the first swipe, then a quiet "n / 8" in the same spot */
    function setHint() {
      var h = q('[data-hint]'); if (!h) return;
      if (answers.length === 0) h.innerHTML = T('tagline'); else h.textContent = Math.min(index + 1, n) + ' / ' + n;
    }

    function updateMeta(res) {
      var done = Math.min(answers.length, n), bar = q('.sk-progress');
      bar.setAttribute('aria-valuenow', done); bar.setAttribute('aria-valuetext', done + ' of ' + n + ' cards finished');
      bar.firstChild.style.width = (done / n * 100) + '%';
      setHint();
      var st = q('[data-stats]');
      if (res && cfg.updateStats) cfg.updateStats(st, answers, res); else st.innerHTML = cfg.renderStats(answers, res || null);
    }

    function showFeedback(res) {
      var fb = q('[data-feedback]'), kind = res.kind || 'neutral';
      fb.className = 'sk-feedback sk-fb--' + kind;
      /* the line describes the card that was just answered, so it starts with that card's short name ("Quiet villa: ...") */
      fb.innerHTML = '<div class="sk-fb-row">' + icon(res.icon || (kind === 'bad' ? 'cross' : 'check'), 'sk-fb-ic') + '<span class="sk-fb-text">' +
        (res.subject ? '<b class="sk-fb-subject">' + esc(res.subject) + '</b> ' : '') + (res.title ? '<b class="sk-fb-title">' + esc(res.title) + '</b> ' : '') + res.text + '</span>' +
        (res.why ? '<button type="button" class="sk-why" data-why aria-expanded="false" aria-controls="sk-why-p">Why?</button>' : '') + '</div>' +
        (res.why ? '<p class="sk-why-text" id="sk-why-p" hidden>' + res.why + '</p>' : '');
      fb.style.animation = 'none'; void fb.offsetWidth; fb.style.animation = '';
    }

    var drag = null;
    function showCard(keepStats) {
      var c = cards[index], stage = q('[data-stage]');
      var a = doc.createElement('article');
      a.className = 'sk-card is-current'; a.setAttribute('role', 'group'); a.setAttribute('aria-roledescription', 'card');
      a.setAttribute('aria-label', 'Card ' + (index + 1) + ' of ' + n + ': ' + cfg.cardLabel(c));
      a.innerHTML = '<div class="sk-face sk-front">' + cfg.renderCard(c, index, n) +
        '<span class="sk-tag sk-tag--right" aria-hidden="true">' + esc(R.label) + '</span><span class="sk-tag sk-tag--left" aria-hidden="true">' + esc(L.label) + '</span></div>' +
        '<div class="sk-face sk-back" aria-hidden="true"><span class="sk-back-mark">' + (cfg.brandMark || '') + '</span>' + icon('ghost', 'sk-back-ghost') + '</div>';
      stage.appendChild(a); bindDrag(a, c); if (!keepStats) updateMeta(null);
      /* the next card flips in from its back */
      if (!reduced()) a.animate([{ transform: 'perspective(900px) rotateY(180deg)' }, { transform: 'perspective(900px) rotateY(0deg)' }], { duration: ms(tok('--sk-motion-flip')), easing: 'cubic-bezier(0.2, 0.7, 0.2, 1)' });
    }

    function tags(c) { return { l: c.querySelector('.sk-tag--left'), r: c.querySelector('.sk-tag--right') }; }
    function bindDrag(c, card) {
      var lastDir = null, faded = false;
      /* preview: the app marks the affected stats; a live line replaces the faint hint above the card and is announced */
      function preview(dir) {
        if (dir === lastDir) return; lastDir = dir;
        if (cfg.preview) cfg.preview(card, dir, q('[data-stats]'));
        var h = q('[data-hint]'), line = dir && cfg.previewLine ? cfg.previewLine(card, dir) : null;
        if (line) { h.textContent = line; h.classList.add('is-live'); say(line); } else if (h) { h.classList.remove('is-live'); setHint(); }
      }
      c.addEventListener('pointerdown', function (e) {
        if (phase !== 'deck' || c.classList.contains('is-leaving') || (e.button && e.button > 0)) return;
        drag = { x: e.clientX, y: e.clientY, dx: 0 }; c.setPointerCapture(e.pointerId); c.classList.add('is-dragging');
      });
      c.addEventListener('pointermove', function (e) {
        if (!drag) return;
        var w = c.offsetWidth, dx = e.clientX - drag.x, dy = (e.clientY - drag.y) * 0.25; drag.dx = dx;
        var tilt = parseFloat(tok('--sk-tilt-max')), t = tags(c), vis = dx;
        function place(x) { c.style.transform = 'translate(' + x + 'px,' + dy + 'px) rotate(' + (reduced() ? 0 : x / (w / 2) * tilt) + 'deg)'; }
        place(vis);
        /* keep the choice label inside the viewport: if the label (on the inner edge) would cross it, shorten the visual drag.
           The answer still uses the raw dx, so the commit threshold does not change. */
        var tg = dx > 0 ? t.r : t.l, vw = doc.documentElement.clientWidth, m = 12;
        for (var i = 0; i < 3 && Math.abs(dx) > 10; i++) {
          var r = tg.getBoundingClientRect(), over = r.right > vw - m ? r.right - (vw - m) : r.left < m ? r.left - m : 0;
          if (!over) break; vis -= over; place(vis);
        }
        /* the feedback line is about the previous card: fade it as soon as this one is dragged */
        if (!faded && Math.abs(dx) > 6) { faded = true; var fb = q('[data-feedback]'); if (fb) fb.classList.add('is-fading'); }
        var p = Math.min(1, Math.abs(dx) / threshold(c) * 2.5);
        t.r.style.opacity = dx > 0 ? p : 0; t.l.style.opacity = dx < 0 ? p : 0;
        preview(dx > 10 ? 'right' : dx < -10 ? 'left' : null);
      });
      function end() {
        if (!drag) return; var dx = drag.dx; drag = null; c.classList.remove('is-dragging'); preview(null);
        if (Math.abs(dx) >= threshold(c)) commit(dx > 0 ? 'right' : 'left');
        else springBack(c);
      }
      c.addEventListener('pointerup', end); c.addEventListener('pointercancel', end);
    }
    function threshold(c) { return Math.max(70, c.offsetWidth * 0.28); }
    function springBack(c) {
      var t = tags(c), from = c.style.transform || 'none'; t.l.style.opacity = t.r.style.opacity = 0;
      if (reduced()) { c.style.transform = ''; return; }
      c.animate([{ transform: from }, { transform: 'translate(0,0) rotate(0deg)' }], { duration: ms(tok('--sk-motion-return')), easing: tok('--sk-motion-ease-return') }).finished.then(function () { c.style.transform = ''; }, function () {});
    }
    function fly(c, side) {
      var dir = side === 'left' ? -1 : 1, t = tags(c); (dir > 0 ? t.r : t.l).style.opacity = 1;
      if (reduced()) return c.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 160, fill: 'forwards' }).finished;
      var from = c.style.transform && c.style.transform !== 'none' ? c.style.transform : 'translate(0,0) rotate(0deg)', tilt = parseFloat(tok('--sk-tilt-max'));
      return c.animate([{ transform: from, opacity: 1 }, { transform: 'translate(' + (dir * c.offsetWidth * 1.3) + 'px,-20px) rotate(' + (dir * tilt * 1.6) + 'deg)', opacity: 0 }],
        { duration: ms(tok('--sk-motion-fly')), easing: tok('--sk-motion-ease-fly'), fill: 'forwards' }).finished;
    }

    /* Answering never waits: feedback appears at once and the next card is already live. */
    function commit(side) {
      if (phase !== 'deck') return;
      var c0 = main.querySelector('.sk-card.is-current'); if (!c0) return;
      var c = cards[index];
      c0.classList.remove('is-current'); c0.classList.add('is-leaving');
      answers.push({ id: c.id, side: side }); save(); index++;
      var res = cfg.evaluate(c, side, answers), done = index >= n;
      showFeedback(res);
      say(res.announce + (done ? ' That was the last card.' : ' Next: ' + cfg.cardLabel(cards[index]) + '.'));
      var fl = fly(c0, side);
      function cleanup() { if (c0.parentNode) c0.parentNode.removeChild(c0); }
      if (done) {
        phase = 'finishing'; updateMeta(res);
        main.querySelectorAll('[data-side]').forEach(function (b) { b.disabled = true; });
        fl.then(function () { cleanup(); results(false); }, function () { cleanup(); results(false); });
      } else {
        showCard(true); updateMeta(res);
        fl.then(cleanup, cleanup);
      }
    }

    function results(quiet) {
      phase = 'results';
      main.innerHTML = '<div class="sk-result" tabindex="-1" data-result>' + cfg.renderResults(answers, T) +
        '<div class="sk-result-actions"><button type="button" class="sk-btn sk-btn--primary" data-restart>' + esc(cfg.restartLabel) + '</button><a class="sk-btn sk-btn--plain" href="index.html" data-keep-theme>All demos</a></div></div>';
      updateLinks();
      if (!quiet) { q('[data-result]').focus({ preventScroll: false }); say(cfg.resultAnnounce ? cfg.resultAnnounce(answers) : 'Results are ready.'); }
    }

    function restart() { answers = []; index = 0; store(key, null); history.replaceState(null, '', location.pathname + (root.getAttribute('data-theme') === 'haunted' ? '?theme=haunted' : '')); params = new URLSearchParams(location.search); deck(); }

    /* events: buttons, keyboard, theme change */
    main.addEventListener('click', function (e) {
      var b = e.target.closest('button'); if (!b) return;
      if (b.hasAttribute('data-side')) commit(b.getAttribute('data-side'));
      else if (b.hasAttribute('data-why')) { var p = q('#sk-why-p'), open = p.hidden; p.hidden = !open; b.setAttribute('aria-expanded', open ? 'true' : 'false'); }
      else if (b.hasAttribute('data-restart')) restart();
      else if (b.hasAttribute('data-continue')) { deck(); }
      else if (b.hasAttribute('data-retry')) { location.href = location.pathname + (root.getAttribute('data-theme') === 'haunted' ? '?theme=haunted' : ''); }
    });
    doc.addEventListener('keydown', function (e) {
      if (e.altKey || e.ctrlKey || e.metaKey) return;
      var k = e.key;
      if (phase === 'deck' && (k === 'ArrowLeft' || k === 'ArrowRight')) { e.preventDefault(); commit(k === 'ArrowLeft' ? 'left' : 'right'); }
    });
    themeListeners.push(function () {
      if (phase === 'deck') applyCopy(); else if (phase === 'results') results(true);
    });
    start();
    return { commit: commit };
  }

  g.SwipeKit = { mount: mount, initTheme: initTheme, esc: esc, icon: icon, updateLinks: updateLinks, copyMaps: {} };
})(window);
