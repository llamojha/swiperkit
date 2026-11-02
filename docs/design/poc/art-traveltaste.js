/* TravelTaste art: flat scene illustrations from basic shapes, trait icons and the wordmark mark. No emoji.
   Colour roles: f0 = scene background, f1..f3 = fills, k1..k3 = strokes. The theme sets the values per scene
   (.ill--huts ...); the Haunted palette overrides them. Scenes are 300 x 240 and are cropped to fit (slice). */
(function (g) {
  var sc = {
    huts: '<circle class="f3" cx="226" cy="62" r="22"/>' +
      '<path class="f1" d="M-10 190 L88 66 L148 150 L192 98 L310 190 V250 H-10Z"/>' +
      '<path class="f2" d="M-10 250 V196 L60 146 L112 204 L172 140 L240 208 L310 164 V250Z"/>' +
      '<rect class="f3" x="116" y="178" width="42" height="26"/><path class="f0" d="M110 180 L137 158 L164 180Z"/><rect class="f2" x="130" y="188" width="10" height="16"/>',
    market: '<path class="k2" d="M-4 50 Q150 96 304 50" stroke-width="3"/>' +
      '<circle class="f3" cx="52" cy="76" r="9"/><circle class="f3" cx="112" cy="86" r="9"/><circle class="f3" cx="178" cy="86" r="9"/><circle class="f3" cx="244" cy="74" r="9"/>' +
      '<path class="f1" d="M14 118 h84 l8 26 h-100z"/><path class="f1" d="M110 118 h84 l8 26 h-100z"/><path class="f1" d="M206 118 h84 l8 26 h-100z"/>' +
      '<rect class="f2" x="22" y="144" width="84" height="64"/><rect class="f2" x="118" y="144" width="84" height="64"/><rect class="f2" x="214" y="144" width="84" height="64"/>' +
      '<path class="f3" d="M38 160 h52 a26 26 0 0 1-52 0Z"/><path class="f3" d="M134 160 h52 a26 26 0 0 1-52 0Z"/><path class="f3" d="M230 160 h52 a26 26 0 0 1-52 0Z"/>' +
      '<rect class="f1" x="-4" y="208" width="310" height="40"/>',
    villa: '<circle class="f3" cx="64" cy="58" r="24"/>' +
      '<rect class="f2" x="-4" y="124" width="310" height="52"/>' +
      '<path class="f1" d="M-4 170 Q150 146 304 178 V250 H-4Z"/>' +
      '<rect class="f3" x="176" y="112" width="86" height="52"/><rect class="f1" x="170" y="104" width="98" height="10"/><rect class="f2" x="188" y="126" width="16" height="18"/><rect class="f2" x="226" y="126" width="22" height="38"/>' +
      '<path class="k3" d="M92 200 V158" stroke-width="4"/><path class="f3" d="M62 160 a30 24 0 0 1 60 0Z"/>',
    museum: '<path class="f1" d="M54 92 L150 38 L246 92Z"/><circle class="f2" cx="150" cy="74" r="10"/><rect class="f1" x="54" y="92" width="192" height="12"/>' +
      '<rect class="f3" x="66" y="106" width="22" height="82"/><rect class="f3" x="106" y="106" width="22" height="82"/><rect class="f3" x="139" y="106" width="22" height="82"/><rect class="f3" x="172" y="106" width="22" height="82"/><rect class="f3" x="212" y="106" width="22" height="82"/>' +
      '<rect class="f1" x="50" y="188" width="200" height="12"/><rect class="f1" x="38" y="200" width="224" height="12"/><rect class="f2" x="-4" y="212" width="310" height="40"/>',
    camper: '<circle class="f3" cx="232" cy="92" r="20"/>' +
      '<path class="f1" d="M-10 170 L70 96 L130 150 L186 110 L310 176 V250 H-10Z"/>' +
      '<rect class="f2" x="-4" y="190" width="310" height="60"/><rect class="f0" x="20" y="218" width="24" height="5"/><rect class="f0" x="76" y="218" width="24" height="5"/><rect class="f0" x="132" y="218" width="24" height="5"/>' +
      '<rect class="f3" x="150" y="138" width="106" height="52" rx="12"/><rect class="f1" x="150" y="170" width="106" height="8"/><rect class="f0" x="218" y="148" width="28" height="18" rx="3"/><rect class="f0" x="176" y="148" width="28" height="18" rx="3"/>' +
      '<circle class="f2" cx="180" cy="192" r="13"/><circle class="f0" cx="180" cy="192" r="5"/><circle class="f2" cx="230" cy="192" r="13"/><circle class="f0" cx="230" cy="192" r="5"/>',
    rooftop: '<circle class="f3" cx="232" cy="58" r="20"/>' +
      '<rect class="f1" x="10" y="110" width="52" height="140"/><rect class="f1" x="70" y="84" width="46" height="170"/><rect class="f1" x="124" y="126" width="56" height="130"/><rect class="f1" x="188" y="96" width="44" height="160"/><rect class="f1" x="240" y="120" width="56" height="130"/>' +
      '<rect class="f2" x="-4" y="176" width="310" height="76"/>' +
      '<rect class="f3" x="22" y="124" width="8" height="8"/><rect class="f3" x="40" y="146" width="8" height="8"/><rect class="f3" x="84" y="100" width="8" height="8"/><rect class="f3" x="98" y="126" width="8" height="8"/><rect class="f3" x="140" y="144" width="8" height="8"/><rect class="f3" x="200" y="114" width="8" height="8"/><rect class="f3" x="256" y="138" width="8" height="8"/><rect class="f3" x="272" y="156" width="8" height="8"/>' +
      '<path class="f3" d="M120 182 H180 L150 214Z"/><rect class="f3" x="147" y="212" width="6" height="20"/><rect class="f3" x="132" y="230" width="36" height="5" rx="2"/>',
    spa: '<circle class="f3" cx="236" cy="52" r="3"/><circle class="f3" cx="60" cy="40" r="3"/><circle class="f3" cx="150" cy="30" r="3"/>' +
      '<path class="f1" d="M-10 170 L70 82 L150 170Z"/><path class="f1" d="M110 170 L210 66 L310 170Z"/>' +
      '<path class="f3" d="M70 82 L52 102 L62 98 L70 106 L78 98 L88 102Z"/><path class="f3" d="M210 66 L190 90 L202 84 L210 94 L220 84 L232 90Z"/>' +
      '<rect class="f2" x="-4" y="170" width="310" height="80"/><ellipse class="f1" cx="150" cy="204" rx="108" ry="26"/><ellipse class="f2" cx="150" cy="204" rx="92" ry="20"/>' +
      '<path class="k3" d="M110 188 C100 170 122 164 110 146 M150 186 C140 168 162 162 150 142 M190 188 C180 170 202 164 190 146" stroke-width="5"/>',
    cooking: '<path class="f1" d="M-10 150 Q60 96 130 140 Q200 96 310 142 V250 H-10Z"/>' +
      '<rect class="f3" x="214" y="104" width="34" height="26"/><path class="f2" d="M208 106 L231 86 L254 106Z"/><rect class="f3" x="40" y="110" width="30" height="24"/><path class="f2" d="M34 112 L55 94 L76 112Z"/>' +
      '<rect class="f2" x="-4" y="188" width="310" height="62"/>' +
      '<path class="k3" d="M122 118 C112 104 130 100 120 84 M150 118 C140 104 158 100 148 84 M178 118 C168 104 186 100 176 84" stroke-width="5"/>' +
      '<rect class="f3" x="106" y="130" width="90" height="58" rx="10"/><rect class="f3" x="100" y="124" width="102" height="12" rx="6"/><circle class="f3" cx="98" cy="154" r="8"/><circle class="f3" cx="204" cy="154" r="8"/>' +
      '<path class="k1" d="M196 120 L236 62" stroke-width="6"/><ellipse class="f1" cx="240" cy="56" rx="10" ry="14" transform="rotate(35 240 56)"/>' +
      '<circle class="f1" cx="52" cy="200" r="13"/><circle class="f1" cx="80" cy="204" r="11"/>'
  };
  function scene(id) {
    return '<svg class="ill ill--' + id + '" viewBox="0 0 300 240" preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false"><rect class="f0" x="-10" y="-10" width="320" height="260"/>' + sc[id] + '</svg>';
  }

  /* trait icons: flat silhouettes, 24 x 24, spanning y 2 to 22 so a fill from the bottom reads as a gauge */
  var tr = {
    adventure: '<path d="M1.500 22 L9 6 L13 14 L16 9.500 L22.500 22Z"/>',
    culture: '<path d="M12 2 L22 8 H2Z M4 10 h3 v9 H4Z M10.500 10 h3 v9 h-3Z M17 10 h3 v9 h-3Z M2 20 h20 v2 H2Z"/>',
    food: '<path d="M2 11 H22 A10 10 0 0 1 2 11Z M9 19.500 h6 v2.500 H9Z M15 2 L16.400 3 L11.500 9.500 L10.200 8.500Z M19 3 L20.300 4 L16.800 9.500 L15.500 8.500Z"/>',
    nature: '<path d="M12 2 C19 8 19 15 12 20 C5 15 5 8 12 2Z M11 18 h2 v4 h-2Z"/>',
    nightlife: '<path d="M16 2.500 A10 10 0 1 0 21.500 17.500 A8.300 8.300 0 0 1 16 2.500Z"/>',
    relaxation: '<path d="M4 14 A8 8 0 0 1 20 14Z M2 16 h20 v2 H2Z M5 20 h14 v2 H5Z"/>'
  };
  function gauge(k, pctV) {
    var s = '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><g fill="currentColor">' + tr[k] + '</g></svg>';
    return '<span class="tt-gauge" style="--v:' + pctV + '"><span class="tt-g-base">' + s + '</span><span class="tt-g-fill">' + s + '</span></span>';
  }
  var mark = '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><circle class="mark-c" cx="12" cy="12" r="11"/><path class="mark-i" d="M12 4 L15.500 12 L12 20 L8.500 12Z"/></svg>';
  g.TravelArt = { scene: scene, gauge: gauge, mark: mark, trait: tr };
})(window);
