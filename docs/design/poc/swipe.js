/* SwiperKit design PoC: ONE swipe skeleton used by both apps.
   It knows nothing about food or travel. An app passes cards, two actions,
   a card renderer, an evaluate() step and a results renderer.
   Copy that can change per theme lives in cfg.texts; the theme layer overrides it
   through SwipeKit.copyMaps (see haunted-copy.js). Action meaning never changes. */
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
        b.setAttribute('aria-pressed', v === 'haunted' ? 'true' : 'false');
        b.textContent = v === 'haunted' ? '🎃 Haunted: on' : '🎃 Haunted: off';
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
    var answers = [], index = 0, phase = 'init', howtoSeen = false;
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
        '<div class="sk-state" role="' + role + '"><span class="sk-emoji" aria-hidden="true">' + c.emoji + '</span><h2 tabindex="-1">' + esc(c.title) + '</h2><p>' + esc(c.body) + '</p>' + (extra || '') + '</div>';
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

    function sideButton(side, a) {
      return '<button type="button" class="sk-btn sk-btn--' + side + '" data-side="' + side + '">' +
        '<span class="sk-btn-top"><span aria-hidden="true">' + (a.icon || '') + '</span><span>' + esc(a.label) + '</span></span>' +
        '<span class="sk-btn-sub"><kbd aria-hidden="true">' + (side === 'left' ? '←' : '→') + '</kbd><span data-copy="' + side + '.sub"></span></span></button>';
    }

    function deck() {
      phase = 'deck';
      howtoSeen = answers.length > 0;
      main.innerHTML =
        '<div class="sk-meta"><div class="sk-meta-row"><div class="sk-meta-info"><span class="sk-progress-text" data-ptext></span><span class="sk-info" data-info></span></div>' +
        '<button type="button" class="sk-howto-btn" data-howto-btn aria-expanded="' + (howtoSeen ? 'false' : 'true') + '" aria-controls="sk-howto">How to play</button></div>' +
        '<div class="sk-bar" role="progressbar" aria-label="Cards finished" aria-valuemin="0" aria-valuemax="' + n + '" aria-valuenow="0"><span class="sk-bar-fill"></span></div>' +
        (cfg.renderMeter ? '<div class="sk-meter" data-meter></div>' : '') + '</div>' +
        '<div class="sk-hint" id="sk-howto" data-howto' + (howtoSeen ? ' hidden' : '') + '><p data-copy="tagline"></p><p data-copy="howto"></p></div>' +
        '<div class="sk-stage" data-stage></div>' +
        '<div class="sk-feedback" data-feedback hidden></div>' +
        '<div class="sk-actions">' + sideButton('left', L) + sideButton('right', R) + '</div>';
      applyCopy();
      showCard();
    }

    function applyCopy() {
      main.querySelectorAll('[data-copy]').forEach(function (e) { var v = T(e.getAttribute('data-copy')); if (v != null) e.innerHTML = v; });
    }

    function updateMeta(res) {
      var done = Math.min(answers.length, n);
      q('[data-ptext]').textContent = 'Card ' + Math.min(index + 1, n) + ' of ' + n;
      var bar = q('.sk-bar'); bar.setAttribute('aria-valuenow', done); bar.setAttribute('aria-valuetext', done + ' of ' + n + ' cards finished');
      q('.sk-bar-fill').style.width = (done / n * 100) + '%';
      q('[data-info]').innerHTML = cfg.renderInfo(answers);
      var m = q('[data-meter]'); if (m) m.innerHTML = cfg.renderMeter(answers, res || null);
    }

    function setHowto(open) {
      var p = q('[data-howto]'), b = q('[data-howto-btn]');
      p.hidden = !open; b.setAttribute('aria-expanded', open ? 'true' : 'false');
    }

    function showFeedback(res) {
      var fb = q('[data-feedback]'), kind = res.kind || 'neutral';
      fb.hidden = false;
      fb.innerHTML = '<div class="sk-fb-row"><span class="sk-badge sk-badge--' + kind + '">' + esc(res.title) + '</span><span class="sk-fb-text">' + res.text + '</span>' +
        (res.why ? '<button type="button" class="sk-why" data-why aria-expanded="false" aria-controls="sk-why-p">Why?</button>' : '') + '</div>' +
        (res.why ? '<p class="sk-why-text" id="sk-why-p" hidden>' + res.why + '</p>' : '');
      fb.style.animation = 'none'; void fb.offsetWidth; fb.style.animation = '';
    }

    var drag = null;
    function showCard() {
      var c = cards[index], stage = q('[data-stage]');
      var a = doc.createElement('article');
      a.className = 'sk-card is-current'; a.setAttribute('role', 'group'); a.setAttribute('aria-roledescription', 'card');
      a.setAttribute('aria-label', 'Card ' + (index + 1) + ' of ' + n + ': ' + cfg.cardLabel(c));
      a.innerHTML = cfg.renderCard(c, index, n) +
        '<span class="sk-tag sk-tag--right" aria-hidden="true">' + esc(R.label) + '</span><span class="sk-tag sk-tag--left" aria-hidden="true">' + esc(L.label) + '</span>';
      stage.appendChild(a); bindDrag(a); updateMeta(null);
    }

    function tags(c) { return { l: c.querySelector('.sk-tag--left'), r: c.querySelector('.sk-tag--right') }; }
    function bindDrag(c) {
      c.addEventListener('pointerdown', function (e) {
        if (phase !== 'deck' || c.classList.contains('is-leaving') || (e.button && e.button > 0)) return;
        drag = { x: e.clientX, y: e.clientY, dx: 0 }; c.setPointerCapture(e.pointerId); c.classList.add('is-dragging');
      });
      c.addEventListener('pointermove', function (e) {
        if (!drag) return;
        var w = c.offsetWidth, dx = e.clientX - drag.x, dy = (e.clientY - drag.y) * 0.25; drag.dx = dx;
        var rot = reduced() ? 0 : dx / (w / 2) * parseFloat(tok('--sk-tilt-max'));
        c.style.transform = 'translate(' + dx + 'px,' + dy + 'px) rotate(' + rot + 'deg)';
        var p = Math.min(1, Math.abs(dx) / threshold(c)), t = tags(c);
        t.r.style.opacity = dx > 0 ? p : 0; t.l.style.opacity = dx < 0 ? p : 0;
      });
      function end() {
        if (!drag) return; var dx = drag.dx; drag = null; c.classList.remove('is-dragging');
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
      return c.animate([{ transform: from, opacity: 1 }, { transform: 'translate(' + (dir * c.offsetWidth * 1.3) + 'px,-30px) rotate(' + (dir * tilt * 1.6) + 'deg)', opacity: 0 }],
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
      if (!howtoSeen) { howtoSeen = true; setHowto(false); }
      showFeedback(res);
      say(res.announce + (done ? ' That was the last card.' : ' Next: ' + cfg.cardLabel(cards[index]) + '.'));
      var fl = fly(c0, side);
      function cleanup() { if (c0.parentNode) c0.parentNode.removeChild(c0); }
      if (done) {
        phase = 'finishing'; updateMeta(res);
        main.querySelectorAll('[data-side]').forEach(function (b) { b.disabled = true; });
        fl.then(function () { cleanup(); results(false); }, function () { cleanup(); results(false); });
      } else {
        showCard(); updateMeta(res);
        fl.then(cleanup, cleanup);
      }
    }

    function results(quiet) {
      phase = 'results';
      main.innerHTML = '<div class="sk-result" tabindex="-1" data-result>' + cfg.renderResults(answers, T) +
        '<div class="sk-result-actions" style="margin-top:24px"><button type="button" class="sk-btn sk-btn--primary" data-restart>' + esc(cfg.restartLabel) + '</button><a class="sk-btn sk-btn--left" href="index.html" data-keep-theme>All demos</a></div></div>';
      updateLinks();
      if (!quiet) { q('[data-result]').focus({ preventScroll: false }); say(cfg.resultAnnounce ? cfg.resultAnnounce(answers) : 'Results are ready.'); }
    }

    function restart() { answers = []; index = 0; store(key, null); history.replaceState(null, '', location.pathname + (root.getAttribute('data-theme') === 'haunted' ? '?theme=haunted' : '')); params = new URLSearchParams(location.search); deck(); }

    /* events: buttons, keyboard, theme change */
    main.addEventListener('click', function (e) {
      var b = e.target.closest('button'); if (!b) return;
      if (b.hasAttribute('data-side')) commit(b.getAttribute('data-side'));
      else if (b.hasAttribute('data-why')) { var p = q('#sk-why-p'), open = p.hidden; p.hidden = !open; b.setAttribute('aria-expanded', open ? 'true' : 'false'); }
      else if (b.hasAttribute('data-howto-btn')) setHowto(q('[data-howto]').hidden);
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

  g.SwipeKit = { mount: mount, initTheme: initTheme, esc: esc, updateLinks: updateLinks, copyMaps: {} };
})(window);
