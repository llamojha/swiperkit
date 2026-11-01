/* FoodSense art: original flat illustrations built from basic shapes, plus stat icons and the wordmark mark.
   No emoji. Colours are roles (f1 f2 f3 = fills, k1 k2 k3 = strokes); the theme sets the actual values per
   subject (.ill--broccoli ...) and the Haunted palette overrides them. viewBox is 160 x 160. */
(function (g) {
  var P = {
    broccoli: '<rect class="f2" x="68" y="84" width="24" height="54" rx="9"/>' +
      '<circle class="f1" cx="56" cy="74" r="24"/><circle class="f1" cx="104" cy="74" r="24"/><circle class="f1" cx="80" cy="52" r="28"/><circle class="f1" cx="80" cy="82" r="22"/>' +
      '<circle class="f3" cx="64" cy="48" r="5"/><circle class="f3" cx="96" cy="62" r="5"/><circle class="f3" cx="52" cy="78" r="5"/><circle class="f3" cx="84" cy="84" r="4"/>',
    fizzy: '<path class="k2" d="M84 44 L96 20 H118" stroke-width="6"/>' +
      '<path class="f1" d="M46 58 H114 L106 138 a6 6 0 0 1-6 6 H60 a6 6 0 0 1-6-6Z"/>' +
      '<path class="f3" d="M49 84 H111 L109 108 H51Z"/>' +
      '<rect class="f2" x="40" y="46" width="80" height="14" rx="6"/>',
    apple: '<path class="f1" d="M80 52 C62 36 34 46 34 80 C34 112 56 142 80 134 C104 142 126 112 126 80 C126 46 98 36 80 52Z"/>' +
      '<path class="f2" d="M84 46 C86 28 100 20 114 22 C114 38 102 48 84 46Z"/>' +
      '<path class="k3" d="M80 54 C80 42 82 34 86 26" stroke-width="6"/>' +
      '<path d="M50 84 A30 30 0 0 1 60 62" fill="none" stroke="var(--sk-color-surface)" stroke-linecap="round" stroke-width="5" opacity="0.55"/>',
    fries: '<rect class="f2" x="48" y="46" width="12" height="62" rx="3" transform="rotate(-10 54 108)"/>' +
      '<rect class="f2" x="64" y="34" width="12" height="74" rx="3" transform="rotate(-3 70 108)"/>' +
      '<rect class="f2" x="80" y="42" width="12" height="66" rx="3" transform="rotate(4 86 108)"/>' +
      '<rect class="f2" x="96" y="36" width="12" height="72" rx="3" transform="rotate(10 102 108)"/>' +
      '<path class="f1" d="M42 92 H118 L108 144 H52Z"/><circle class="f3" cx="80" cy="118" r="12"/>',
    lentils: '<path d="M62 64 C54 54 68 48 60 38 M82 64 C74 54 88 48 80 36 M102 64 C94 54 108 48 100 38" fill="none" stroke="var(--sk-color-surface-muted)" stroke-linecap="round" stroke-width="4" opacity="0.5"/>' +
      '<path class="f1" d="M22 86 H138 A58 58 0 0 1 22 86Z"/><rect class="f1" x="62" y="136" width="36" height="9" rx="4"/>' +
      '<ellipse class="f2" cx="80" cy="86" rx="58" ry="11"/>' +
      '<circle class="f3" cx="58" cy="86" r="3.5"/><circle class="f3" cx="76" cy="90" r="3.5"/><circle class="f3" cx="94" cy="84" r="3.5"/><circle class="f3" cx="110" cy="88" r="3.5"/>',
    donut: '<path class="f2" fill-rule="evenodd" d="M80 30a52 52 0 1 0 .01 0ZM80 66a16 16 0 1 1-.01 0Z"/>' +
      '<path class="f1" fill-rule="evenodd" d="M80 38a44 44 0 1 0 .01 0ZM80 64a18 18 0 1 1-.01 0Z"/>' +
      '<rect class="f3" x="46" y="68" width="12" height="4.5" rx="2.2" transform="rotate(-30 52 70)"/><rect class="f3" x="98" y="52" width="12" height="4.5" rx="2.2" transform="rotate(25 104 54)"/>' +
      '<rect class="f3" x="104" y="96" width="12" height="4.5" rx="2.2" transform="rotate(-40 110 98)"/><rect class="f3" x="60" y="108" width="12" height="4.5" rx="2.2" transform="rotate(20 66 110)"/><rect class="f3" x="72" y="44" width="12" height="4.5" rx="2.2" transform="rotate(5 78 46)"/>',
    yogurt: '<path class="f1" d="M44 58 H116 L107 138 a8 8 0 0 1-8 7 H61 a8 8 0 0 1-8-7Z"/>' +
      '<rect class="f3" x="38" y="44" width="84" height="15" rx="6"/>' +
      '<circle class="f3" cx="80" cy="98" r="19"/><path class="f2" d="M80 112 C68 104 68 90 80 82 C92 90 92 104 80 112Z"/>',
    spread: '<rect class="f1" x="42" y="62" width="76" height="82" rx="14"/>' +
      '<rect class="f2" x="38" y="42" width="84" height="24" rx="8"/>' +
      '<rect class="f3" x="52" y="84" width="56" height="40" rx="8"/>' +
      '<rect class="f1" x="62" y="94" width="14" height="10" rx="2"/><rect class="f1" x="80" y="94" width="14" height="10" rx="2"/><rect class="f1" x="62" y="108" width="14" height="10" rx="2"/><rect class="f1" x="80" y="108" width="14" height="10" rx="2"/>'
  };
  /* disc = soft round backdrop used on the card; small = bare glyph used in lists */
  function art(id, disc) {
    return '<svg class="ill ill--' + id + '" viewBox="0 0 160 160" aria-hidden="true" focusable="false">' + (disc ? '<circle class="disc" cx="80" cy="80" r="78"/>' : '') + P[id] + '</svg>';
  }

  /* stat icons: small flat silhouettes, 24 x 24, filled with currentColor */
  var icons = {
    score: '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path fill="currentColor" d="M12 2.5l2.9 6.2 6.6.8-4.9 4.6 1.3 6.7L12 17.4 6.1 20.8l1.3-6.7L2.5 9.5l6.6-.8z"/></svg>',
    streak: '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path fill="currentColor" d="M12.5 2c.6 3.3-1.6 5-3.2 6.9C7.8 10.600 7 12.100 7 14a5 5 0 0 0 10 0c0-1.600-.6-2.800-1.500-3.800-.2 1.200-.8 2-1.700 2.300.6-3.500-.2-7.500-1.300-10.500z"/></svg>',
    cards: '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><rect fill="currentColor" opacity="0.45" x="7" y="2.500" width="13" height="17" rx="2.500" transform="rotate(8 13.500 11)"/><rect fill="currentColor" x="4" y="4.500" width="13" height="17" rx="2.500"/></svg>'
  };
  /* result glyph for a topic or mistake: the same art, no backdrop */
  var mark = '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><circle class="mark-c" cx="12" cy="12" r="11"/><path class="mark-i" d="M6.500 16.500C6.500 9.500 11.500 6.500 17.500 6.500 17.500 12.500 14.500 17.500 7.500 17.500Z"/></svg>';
  g.FoodArt = { art: art, icons: icons, mark: mark };
})(window);
