import { Scene } from "./Scene";

/* One original flat picture per art key in deck.json. Basic shapes, three colour roles (a, b, c), no text.
   Role a is the main body, b the second part, c the small detail. */

export const Apple = () => (
  <Scene id="apple">
    {(r) => (
      <>
        <path style={r.a.fill} d="M80 52 C62 36 34 46 34 80 C34 112 56 142 80 134 C104 142 126 112 126 80 C126 46 98 36 80 52Z" />
        <path style={r.b.fill} d="M84 46 C86 28 100 20 114 22 C114 38 102 48 84 46Z" />
        <path style={r.c.line} strokeWidth={6} d="M80 54 C80 42 82 34 86 26" />
        <path d="M50 84 A30 30 0 0 1 60 62" strokeWidth={5} opacity={0.55} style={{ fill: "none", stroke: "var(--sk-color-surface)", strokeLinecap: "round" }} />
      </>
    )}
  </Scene>
);

export const Carrot = () => (
  <Scene id="carrot">
    {(r) => (
      <g transform="rotate(38 80 80)">
        <ellipse style={r.b.fill} cx="68" cy="34" rx="8" ry="20" transform="rotate(-24 68 34)" />
        <ellipse style={r.b.fill} cx="92" cy="34" rx="8" ry="20" transform="rotate(24 92 34)" />
        <ellipse style={r.b.fill} cx="80" cy="30" rx="8" ry="22" />
        <path style={r.a.fill} d="M56 50 H104 C104 50 94 110 83 142 Q80 148 77 142 C66 110 56 50 56 50Z" />
        <rect style={r.c.fill} x="66" y="66" width="18" height="5" rx="2.5" />
        <rect style={r.c.fill} x="78" y="86" width="16" height="5" rx="2.5" />
        <rect style={r.c.fill} x="71" y="106" width="12" height="5" rx="2.5" />
      </g>
    )}
  </Scene>
);

export const Spread = () => (
  <Scene id="spread">
    {(r) => (
      <>
        <rect style={r.a.fill} x="42" y="62" width="76" height="82" rx="14" />
        <rect style={r.b.fill} x="38" y="42" width="84" height="24" rx="8" />
        <rect style={r.c.fill} x="52" y="84" width="56" height="40" rx="8" />
        <rect style={r.a.fill} x="62" y="94" width="14" height="10" rx="2" />
        <rect style={r.a.fill} x="80" y="94" width="14" height="10" rx="2" />
        <rect style={r.a.fill} x="62" y="108" width="14" height="10" rx="2" />
        <rect style={r.a.fill} x="80" y="108" width="14" height="10" rx="2" />
      </>
    )}
  </Scene>
);

export const Cookie = () => (
  <Scene id="cookie">
    {(r) => (
      <>
        <circle style={r.a.fill} cx="80" cy="82" r="52" />
        <circle style={r.c.fill} cx="80" cy="82" r="43" />
        <ellipse style={r.b.fill} cx="60" cy="66" rx="8" ry="6" transform="rotate(-20 60 66)" />
        <ellipse style={r.b.fill} cx="98" cy="64" rx="7" ry="6" transform="rotate(25 98 64)" />
        <ellipse style={r.b.fill} cx="82" cy="88" rx="8" ry="6" transform="rotate(10 82 88)" />
        <ellipse style={r.b.fill} cx="56" cy="98" rx="6" ry="5" transform="rotate(30 56 98)" />
        <ellipse style={r.b.fill} cx="104" cy="98" rx="7" ry="5" transform="rotate(-25 104 98)" />
      </>
    )}
  </Scene>
);

export const Peas = () => (
  <Scene id="peas">
    {(r) => (
      <>
        <path style={r.a.line} strokeWidth={6} d="M134 98 C144 96 150 88 148 78" />
        <path style={r.b.fill} d="M22 98 C38 50 122 50 138 98 C122 126 38 126 22 98Z" />
        <path style={r.c.fill} d="M36 96 C52 70 108 70 124 96 C108 112 52 112 36 96Z" />
        <circle style={r.a.fill} cx="54" cy="92" r="10" />
        <circle style={r.a.fill} cx="73" cy="92" r="10" />
        <circle style={r.a.fill} cx="92" cy="92" r="10" />
        <circle style={r.a.fill} cx="111" cy="92" r="10" />
      </>
    )}
  </Scene>
);

export const Donut = () => (
  <Scene id="donut">
    {(r) => (
      <>
        <path style={r.b.fill} fillRule="evenodd" d="M80 30a52 52 0 1 0 .01 0ZM80 66a16 16 0 1 1-.01 0Z" />
        <path style={r.a.fill} fillRule="evenodd" d="M80 38a44 44 0 1 0 .01 0ZM80 64a18 18 0 1 1-.01 0Z" />
        <rect style={r.c.fill} x="46" y="68" width="12" height="4.5" rx="2.2" transform="rotate(-30 52 70)" />
        <rect style={r.c.fill} x="98" y="52" width="12" height="4.5" rx="2.2" transform="rotate(25 104 54)" />
        <rect style={r.c.fill} x="104" y="96" width="12" height="4.5" rx="2.2" transform="rotate(-40 110 98)" />
        <rect style={r.c.fill} x="60" y="108" width="12" height="4.5" rx="2.2" transform="rotate(20 66 110)" />
        <rect style={r.c.fill} x="72" y="44" width="12" height="4.5" rx="2.2" transform="rotate(5 78 46)" />
      </>
    )}
  </Scene>
);

export const Yogurt = () => (
  <Scene id="yogurt">
    {(r) => (
      <>
        <path style={r.a.fill} d="M44 58 H116 L107 138 a8 8 0 0 1-8 7 H61 a8 8 0 0 1-8-7Z" />
        <rect style={r.c.fill} x="38" y="44" width="84" height="15" rx="6" />
        <circle style={r.c.fill} cx="80" cy="98" r="19" />
        <path style={r.b.fill} d="M80 112 C68 104 68 90 80 82 C92 90 92 104 80 112Z" />
      </>
    )}
  </Scene>
);

export const Bread = () => (
  <Scene id="bread">
    {(r) => (
      <>
        <path style={r.a.fill} d="M38 74 C28 44 66 30 80 40 C94 30 132 44 122 74 L120 128 a8 8 0 0 1-8 8 H48 a8 8 0 0 1-8-8Z" />
        <path style={r.b.fill} d="M50 74 C46 56 70 48 80 54 C90 48 114 56 110 74 L108 122 H52Z" />
        <circle style={r.c.fill} cx="68" cy="82" r="3.5" />
        <circle style={r.c.fill} cx="92" cy="76" r="3" />
        <circle style={r.c.fill} cx="82" cy="100" r="4" />
        <circle style={r.c.fill} cx="64" cy="110" r="3" />
        <circle style={r.c.fill} cx="98" cy="108" r="3.5" />
      </>
    )}
  </Scene>
);

export const IceCream = () => (
  <Scene id="ice-cream">
    {(r) => (
      <>
        <path style={r.b.fill} d="M54 88 H106 L80 148Z" />
        <path style={r.c.line} strokeWidth={3} d="M64 96 L88 124 M96 96 L72 124" />
        <circle style={r.a.fill} cx="80" cy="62" r="32" />
        <rect style={r.a.fill} x="44" y="70" width="72" height="22" rx="11" />
        <rect style={r.c.fill} x="62" y="46" width="12" height="4.5" rx="2.2" transform="rotate(-25 68 48)" />
        <rect style={r.c.fill} x="86" y="54" width="12" height="4.5" rx="2.2" transform="rotate(30 92 56)" />
        <rect style={r.c.fill} x="74" y="72" width="12" height="4.5" rx="2.2" transform="rotate(8 80 74)" />
      </>
    )}
  </Scene>
);

export const Lentils = () => (
  <Scene id="lentils">
    {(r) => (
      <>
        <path d="M62 64 C54 54 68 48 60 38 M82 64 C74 54 88 48 80 36 M102 64 C94 54 108 48 100 38" strokeWidth={4} opacity={0.5} style={{ fill: "none", stroke: "var(--sk-color-surface-muted)", strokeLinecap: "round" }} />
        <path style={r.a.fill} d="M22 86 H138 A58 58 0 0 1 22 86Z" />
        <rect style={r.a.fill} x="62" y="136" width="36" height="9" rx="4" />
        <ellipse style={r.b.fill} cx="80" cy="86" rx="58" ry="11" />
        <circle style={r.c.fill} cx="58" cy="86" r="3.5" />
        <circle style={r.c.fill} cx="76" cy="90" r="3.5" />
        <circle style={r.c.fill} cx="94" cy="84" r="3.5" />
        <circle style={r.c.fill} cx="110" cy="88" r="3.5" />
      </>
    )}
  </Scene>
);

export const Tomato = () => (
  <Scene id="tomato">
    {(r) => (
      <>
        <ellipse style={r.a.fill} cx="80" cy="88" rx="52" ry="46" />
        <path style={r.c.line} strokeWidth={6} d="M80 52 V30" />
        <path style={r.b.fill} d="M80 42 L88 54 L102 50 L96 62 L108 70 L92 70 L88 82 L80 72 L72 82 L68 70 L52 70 L64 62 L58 50 L72 54Z" />
        <path d="M44 92 A38 34 0 0 1 56 68" strokeWidth={5} opacity={0.55} style={{ fill: "none", stroke: "var(--sk-color-surface)", strokeLinecap: "round" }} />
      </>
    )}
  </Scene>
);

export const Rice = () => (
  <Scene id="rice">
    {(r) => (
      <>
        <path style={r.b.fill} d="M34 90 C34 52 126 52 126 90Z" />
        <rect style={r.c.fill} x="56" y="68" width="12" height="5" rx="2.5" transform="rotate(-20 62 70)" />
        <rect style={r.c.fill} x="76" y="62" width="12" height="5" rx="2.5" transform="rotate(15 82 64)" />
        <rect style={r.c.fill} x="94" y="72" width="12" height="5" rx="2.5" transform="rotate(-10 100 74)" />
        <rect style={r.c.fill} x="68" y="78" width="12" height="5" rx="2.5" transform="rotate(25 74 80)" />
        <path style={r.a.fill} d="M24 90 H136 A56 56 0 0 1 24 90Z" />
        <rect style={r.a.fill} x="58" y="138" width="44" height="9" rx="4.5" />
      </>
    )}
  </Scene>
);

export const Salami = () => (
  <Scene id="salami">
    {(r) => (
      <g transform="rotate(-20 80 80)">
        <rect style={r.a.fill} x="20" y="56" width="120" height="48" rx="24" />
        <rect style={r.c.fill} x="34" y="56" width="7" height="48" />
        <rect style={r.c.fill} x="119" y="56" width="7" height="48" />
        <circle style={r.b.fill} cx="58" cy="72" r="5" />
        <circle style={r.b.fill} cx="82" cy="86" r="5.5" />
        <circle style={r.b.fill} cx="100" cy="68" r="4.5" />
        <circle style={r.b.fill} cx="66" cy="92" r="4" />
        <circle style={r.b.fill} cx="104" cy="92" r="4.5" />
        <circle style={r.b.fill} cx="82" cy="66" r="3.5" />
      </g>
    )}
  </Scene>
);

export const Sweetcorn = () => (
  <Scene id="sweetcorn">
    {(r) => (
      <>
        <rect style={r.a.fill} x="56" y="20" width="48" height="104" rx="24" />
        {[36, 52, 68, 84].flatMap((y) => [66, 80, 94].map((x) => <circle key={`${x}-${y}`} style={r.c.fill} cx={x} cy={y} r="3.2" />))}
        <path style={r.b.fill} d="M80 148 C30 128 38 88 62 68 C62 100 72 122 80 148Z" />
        <path style={r.b.fill} d="M80 148 C130 128 122 88 98 68 C98 100 88 122 80 148Z" />
      </>
    )}
  </Scene>
);

export const SausageRoll = () => (
  <Scene id="sausage-roll">
    {(r) => (
      <g transform="rotate(-16 80 80)">
        <rect style={r.a.fill} x="20" y="54" width="120" height="52" rx="26" />
        <rect style={r.b.fill} x="36" y="72" width="88" height="16" rx="8" />
        <path style={r.c.line} strokeWidth={4} d="M50 60 L56 68 M72 60 L78 68 M94 60 L100 68 M116 60 L122 68 M50 100 L56 92 M72 100 L78 92 M94 100 L100 92 M116 100 L122 92" />
      </g>
    )}
  </Scene>
);

export const Crisps = () => (
  <Scene id="crisps">
    {(r) => (
      <>
        <path style={r.a.fill} d="M46 36 H114 L122 140 H38Z" />
        <rect style={r.b.fill} x="42" y="28" width="76" height="14" rx="3" />
        <rect style={r.b.fill} x="34" y="132" width="92" height="12" rx="3" />
        <circle style={r.c.fill} cx="80" cy="88" r="24" />
        <ellipse style={r.b.fill} cx="80" cy="88" rx="14" ry="10" transform="rotate(-20 80 88)" />
      </>
    )}
  </Scene>
);

export const FizzyOrange = () => (
  <Scene id="fizzy-orange">
    {(r) => (
      <>
        <rect style={r.a.fill} x="46" y="38" width="68" height="106" rx="12" />
        <rect style={r.b.fill} x="46" y="38" width="68" height="14" rx="6" />
        <rect style={r.b.fill} x="46" y="130" width="68" height="14" rx="6" />
        <rect style={r.b.fill} x="68" y="28" width="24" height="9" rx="4.5" />
        <circle style={r.c.fill} cx="80" cy="92" r="22" />
        <path style={r.a.line} strokeWidth={3} d="M80 74 V110 M62 92 H98 M67 79 L93 105 M93 79 L67 105" />
      </>
    )}
  </Scene>
);

export const Cola = () => (
  <Scene id="cola">
    {(r) => (
      <>
        <path style={r.a.fill} d="M70 26 H90 V42 C90 54 112 60 112 82 V136 a10 10 0 0 1-10 10 H58 a10 10 0 0 1-10-10 V82 C48 60 70 54 70 42Z" />
        <rect style={r.b.fill} x="67" y="14" width="26" height="14" rx="4" />
        <rect style={r.c.fill} x="48" y="86" width="64" height="36" />
        <path style={r.a.line} strokeWidth={4} d="M48 104 q8-10 16 0 t16 0 t16 0 t16 0" />
      </>
    )}
  </Scene>
);
