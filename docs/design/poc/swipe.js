/* SwiperKit design PoC: ONE swipe skeleton used by both apps.
   It knows nothing about food or travel. An app passes cards, two actions,
   a card renderer, an evaluate() step and a results renderer. */
(function (g) {
  'use strict';
  var doc = document, root = doc.documentElement;
  var params = new URLSearchParams(location.search);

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
    var answers = [], index = 0, busy = false, paused = false, phase = 'init';
    var L = cfg.actions.left, R = cfg.actions.right;

    el.innerHTML =
      '<header><h1 class="sk-title">' + esc(cfg.title) + '</h1><p class="sk-tagline">' + esc(cfg.tagline) + '</p></header>' +
      '<div class="sk-sr-only" aria-live="polite" aria-atomic="true" data-live></div>' +
      '<section class="sk-main" data-main aria-label="' + esc(cfg.title) + '"></section>';
    var main = el.querySelector('[data-main]'), live = el.querySelector('[data-live]');
    function say(t) { live.textContent = ''; setTimeout(function () { live.textContent = t; }, 30); }
    function save() { store(key, JSON.stringify({ answers: answers })); }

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
        return stateScreen('resume', cfg.copy.resume(index, n), '<div class="sk-result-actions"><button class="sk-btn sk-btn--primary" data-continue>Keep going</button><button class="sk-btn" data-restart style="background:var(--sk-color-surface);color:var(--sk-color-on-surface)">Start over</button></div>');
      }
      if (saved && saved.answers && saved.answers.length >= n) { answers = saved.answers; index = n; return results(); }
      deck();
    }

    function deck() {
      phase = 'deck'; busy = false; paused = false;
      main.innerHTML =
        '<div class="sk-meta"><div><span class="sk-progress-text" data-ptext></span>' +
        '<div class="sk-bar" role="progressbar" aria-label="Cards finished" aria-valuemin="0" aria-valuemax="' + n + '" aria-valuenow="0"><span class="sk-bar-fill"></span></div></div>' +
        '<div class="sk-stats" data-stats></div></div>' +
        '<p class="sk-hint" data-hint>' + cfg.hint + '</p>' +
        '<div class="sk-stage" data-stage></div>' +
        '<div class="sk-feedback" data-feedback hidden></div>' +
        '<div class="sk-actions">' +
        '<button type="button" class="sk-btn sk-btn--left" data-side="left"><span aria-hidden="true">' + (L.icon || '') + '</span><span>' + esc(L.label) + '</span><kbd aria-hidden="true">←</kbd></button>' +
        '<button type="button" class="sk-btn sk-btn--right" data-side="right"><span aria-hidden="true">' + (R.icon || '') + '</span><span>' + esc(R.label) + '</span><kbd aria-hidden="true">→</kbd></button></div>' +
        '<p class="sk-keys">Keyboard: press <kbd>←</kbd> for ' + esc(L.label) + ' or <kbd>→</kbd> for ' + esc(R.label) + '.</p>';
      showCard(false);
    }

    function q(sel) { return main.querySelector(sel); }
    function updateMeta() {
      var done = Math.min(answers.length, n);
      q('[data-ptext]').textContent = 'Card ' + Math.min(index + 1, n) + ' of ' + n;
      var bar = q('.sk-bar'); bar.setAttribute('aria-valuenow', done); bar.setAttribute('aria-valuetext', done + ' of ' + n + ' cards finished');
      q('.sk-bar-fill').style.width = (done / n * 100) + '%';
      q('[data-stats]').innerHTML = cfg.renderStats(answers, null);
      if (answers.length) q('[data-hint]').hidden = true;
    }

    var card = null, drag = null;
    function showCard(focus) {
      var c = cards[index], stage = q('[data-stage]');
      stage.innerHTML = '<article class="sk-card is-current" role="group" aria-roledescription="card" tabindex="-1" aria-label="Card ' + (index + 1) + ' of ' + n + ': ' + esc(cfg.cardLabel(c)) + '">' +
        cfg.renderCard(c, index, n) +
        '<span class="sk-tag sk-tag--right" aria-hidden="true">' + esc(R.label) + '</span><span class="sk-tag sk-tag--left" aria-hidden="true">' + esc(L.label) + '</span></article>';
      card = stage.firstChild; bindDrag(card); updateMeta();
      if (focus) card.focus({ preventScroll: true });
    }

    function tags() { return { l: card.querySelector('.sk-tag--left'), r: card.querySelector('.sk-tag--right') }; }
    function bindDrag(c) {
      c.addEventListener('pointerdown', function (e) {
        if (busy || paused || (e.button && e.button > 0)) return;
        drag = { x: e.clientX, y: e.clientY, dx: 0 }; c.setPointerCapture(e.pointerId); c.classList.add('is-dragging');
      });
      c.addEventListener('pointermove', function (e) {
        if (!drag) return;
        var w = c.offsetWidth, dx = e.clientX - drag.x, dy = (e.clientY - drag.y) * 0.25; drag.dx = dx;
        var rot = reduced() ? 0 : dx / (w / 2) * parseFloat(tok('--sk-tilt-max'));
        c.style.transform = 'translate(' + dx + 'px,' + dy + 'px) rotate(' + rot + 'deg)';
        var p = Math.min(1, Math.abs(dx) / threshold(c)), t = tags();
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
      var t = tags(), from = c.style.transform || 'none'; t.l.style.opacity = t.r.style.opacity = 0;
      if (reduced()) { c.style.transform = ''; return; }
      c.animate([{ transform: from }, { transform: 'translate(0,0) rotate(0deg)' }], { duration: ms(tok('--sk-motion-return')), easing: tok('--sk-motion-ease-return') }).finished.then(function () { c.style.transform = ''; }, function () {});
    }
    function fly(c, side) {
      var dir = side === 'left' ? -1 : 1, t = tags(); (dir > 0 ? t.r : t.l).style.opacity = 1;
      if (reduced()) return c.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 160, fill: 'forwards' }).finished;
      var from = c.style.transform && c.style.transform !== 'none' ? c.style.transform : 'translate(0,0) rotate(0deg)', tilt = parseFloat(tok('--sk-tilt-max'));
      return c.animate([{ transform: from, opacity: 1 }, { transform: 'translate(' + (dir * c.offsetWidth * 1.3) + 'px,-30px) rotate(' + (dir * tilt * 1.6) + 'deg)', opacity: 0 }],
        { duration: ms(tok('--sk-motion-fly')), easing: tok('--sk-motion-ease-fly'), fill: 'forwards' }).finished;
    }

    function setButtons(off) { main.querySelectorAll('[data-side]').forEach(function (b) { b.disabled = off; }); }

    function commit(side) {
      if (busy || paused || phase !== 'deck') return;
      busy = true; setButtons(true);
      var c = cards[index], c0 = card;
      answers.push({ id: c.id, side: side }); save();
      var res = cfg.evaluate(c, side, answers);
      fly(c0, side).then(function () { settle(c, side, res); }, function () { settle(c, side, res); });
    }

    function settle(c, side, res) {
      index++; busy = false;
      var fb = q('[data-feedback]');
      var done = index >= n;
      var kind = res.kind || 'neutral';
      fb.hidden = false;
      fb.innerHTML = '<span class="sk-badge sk-badge--' + kind + '">' + esc(res.title) + '</span><p>' + res.text + '</p>' +
        (cfg.mode === 'pause' ? '<button type="button" class="sk-btn sk-btn--primary" data-next>' + (done ? 'See my results' : 'Next card') + ' <kbd aria-hidden="true">→</kbd></button>' : '');
      q('[data-stats]').innerHTML = cfg.renderStats(answers, res);
      var bar = q('.sk-bar'); bar.setAttribute('aria-valuenow', answers.length); bar.setAttribute('aria-valuetext', answers.length + ' of ' + n + ' cards finished'); q('.sk-bar-fill').style.width = (answers.length / n * 100) + '%';
      q('[data-hint]').hidden = true;
      if (cfg.mode === 'pause') {
        paused = true; q('[data-stage]').innerHTML = ''; say(res.announce + (done ? ' That was the last card.' : ''));
        q('[data-next]').focus();
      } else {
        if (done) { say(res.announce); return results(); }
        say(res.announce + ' Next: ' + cfg.cardLabel(cards[index]) + '.');
        showCard(false); setButtons(false);
      }
    }

    function next() {
      if (!paused) return; paused = false;
      q('[data-feedback]').hidden = true; setButtons(false);
      if (index >= n) return results();
      showCard(true); say('Card ' + (index + 1) + ' of ' + n + ': ' + cfg.cardLabel(cards[index]));
    }

    function results() {
      phase = 'results';
      main.innerHTML = '<div class="sk-result" tabindex="-1" data-result>' + cfg.renderResults(answers) +
        '<div class="sk-result-actions" style="margin-top:24px"><button type="button" class="sk-btn sk-btn--primary" data-restart>' + esc(cfg.restartLabel) + '</button><a class="sk-btn sk-btn--left" href="index.html" data-keep-theme>All demos</a></div></div>';
      updateLinks();
      var r = q('[data-result]'); r.focus({ preventScroll: false });
      say(cfg.resultAnnounce ? cfg.resultAnnounce(answers) : 'Results are ready.');
    }

    function restart() { answers = []; index = 0; store(key, null); history.replaceState(null, '', location.pathname + (root.getAttribute('data-theme') === 'haunted' ? '?theme=haunted' : '')); params = new URLSearchParams(location.search); deck(); }

    /* events: buttons, keyboard */
    main.addEventListener('click', function (e) {
      var b = e.target.closest('button'); if (!b) return;
      if (b.hasAttribute('data-side')) commit(b.getAttribute('data-side'));
      else if (b.hasAttribute('data-next')) next();
      else if (b.hasAttribute('data-restart')) restart();
      else if (b.hasAttribute('data-continue')) { deck(); }
      else if (b.hasAttribute('data-retry')) { location.href = location.pathname + (root.getAttribute('data-theme') === 'haunted' ? '?theme=haunted' : ''); }
    });
    doc.addEventListener('keydown', function (e) {
      if (e.altKey || e.ctrlKey || e.metaKey) return;
      var k = e.key;
      if (phase === 'deck' && (k === 'ArrowLeft' || k === 'ArrowRight')) {
        e.preventDefault();
        if (paused) { if (k === 'ArrowRight') next(); return; }
        commit(k === 'ArrowLeft' ? 'left' : 'right');
      }
    });
    start();
    return { commit: commit };
  }

  g.SwipeKit = { mount: mount, initTheme: initTheme, esc: esc, updateLinks: updateLinks };
})(window);
