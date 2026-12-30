// The picture on the entry screen: a 3D-style cutaway of a logging job.
// A wireline truck lowers a tool into the well, next to a paper log.
// Drawn as flat-colour SVG (no gradients, no image files).

const TEAL = "#0f766e";
const TEAL_LIGHT = "#14b8a6";
const TEAL_DARK = "#115e59";
const INK = "#0f172a";
const SHALE = "#9ca3af";
const SHALE_DARK = "#6b7280";
const SAND = "#fde047";
const SAND_DARK = "#eab308";

// Rock layers of the cutaway block: [top y, bottom y, is sand]
const LAYERS: [number, number, boolean][] = [
  [116, 134, false],
  [134, 150, true],
  [150, 168, false],
  [168, 188, true],
];

export function Hero() {
  return (
    <svg
      viewBox="0 0 360 196"
      role="img"
      aria-label="A wireline logging truck lowering a tool into a well, beside a paper well log."
      className="w-full rounded-lg border border-slate-300 bg-white"
    >
      {/* ground: top face of the block */}
      <polygon points="8,116 232,116 276,92 52,92" fill="#e2e8f0" stroke={INK} strokeWidth="1" />

      {/* front and side faces, showing the rock layers */}
      {LAYERS.map(([top, bottom, sand]) => (
        <g key={top}>
          <rect x="8" y={top} width="224" height={bottom - top} fill={sand ? SAND : SHALE} />
          <polygon
            points={`232,${top} 276,${top - 24} 276,${bottom - 24} 232,${bottom}`}
            fill={sand ? SAND_DARK : SHALE_DARK}
          />
        </g>
      ))}
      <rect x="8" y="116" width="224" height="72" fill="none" stroke={INK} strokeWidth="1" />
      <polygon points="232,116 276,92 276,164 232,188" fill="none" stroke={INK} strokeWidth="1" />

      {/* borehole with the logging tool */}
      <rect x="184" y="116" width="10" height="66" fill="#ffffff" stroke={INK} strokeWidth="1" />
      <rect x="186.5" y="146" width="5" height="24" rx="2" fill={TEAL} />

      {/* rig mast with a sheave wheel on top */}
      <path d="M176 113 L189 40 L202 113 M181 86 L197 86 M184 64 L194 64" fill="none" stroke={INK} strokeWidth="2" />
      <circle cx="189" cy="40" r="5" fill="#ffffff" stroke={INK} strokeWidth="2" />

      {/* wireline cable: truck drum, over the sheave, down the hole */}
      <path d="M124 76 L186 37 M192 43 L189 146" fill="none" stroke={INK} strokeWidth="1.2" />

      {/* logging truck */}
      {/* cab */}
      <polygon points="18,74 42,74 54,66 30,66" fill={TEAL_LIGHT} />
      <rect x="18" y="74" width="24" height="28" fill={TEAL} />
      <rect x="22" y="78" width="16" height="10" fill="#e0f2fe" stroke={INK} strokeWidth="0.8" />
      {/* logging unit */}
      <polygon points="42,60 112,60 126,50 56,50" fill={TEAL_LIGHT} />
      <rect x="42" y="60" width="70" height="42" fill={TEAL} />
      <polygon points="112,60 126,50 126,92 112,102" fill={TEAL_DARK} />
      <rect x="52" y="68" width="16" height="10" fill="#e0f2fe" stroke={INK} strokeWidth="0.8" />
      <text x="90" y="88" textAnchor="middle" fontSize="12" fontWeight="700" fill="#ffffff" fontFamily="sans-serif">
        QL
      </text>
      {/* cable drum on the back */}
      <ellipse cx="119" cy="77" rx="5" ry="9" fill="#e2e8f0" stroke={INK} strokeWidth="1.2" />
      {/* wheels */}
      {[32, 62, 98].map((x) => (
        <g key={x}>
          <circle cx={x} cy="104" r="8" fill={INK} />
          <circle cx={x} cy="104" r="3" fill={SHALE} />
        </g>
      ))}

      {/* paper log, drawn in perspective */}
      <polygon points="290,34 352,22 352,172 290,184" fill="#ffffff" stroke={INK} strokeWidth="1.2" />
      <polygon points="290,96 352,84 352,106 290,118" fill="#99f6e4" />
      <path d="M310.7 30 V180 M331.3 26 V176" stroke="#94a3b8" strokeWidth="1" />
      <polyline
        points="304,44 302,56 305,68 301,80 303,92 294,98 296,108 293,116 303,122 305,134 302,146 304,158 303,170"
        fill="none"
        stroke="#15803d"
        strokeWidth="1.5"
      />
      <polyline
        points="316,42 317,54 315,66 317,78 316,90 327,95 326,105 328,113 316,119 315,131 317,143 316,155 315,167"
        fill="none"
        stroke={INK}
        strokeWidth="1.5"
      />
      <polyline
        points="345,38 344,50 346,62 344,74 345,86 339,91 340,101 339,109 345,115 344,127 346,139 345,151 344,163"
        fill="none"
        stroke="#b91c1c"
        strokeWidth="1.5"
      />
      <polyline
        points="336,39 337,51 335,63 337,75 336,87 341,92 340,102 341,110 336,116 337,128 335,140 336,152 337,164"
        fill="none"
        stroke="#1d4ed8"
        strokeWidth="1.5"
        strokeDasharray="3 2"
      />
    </svg>
  );
}
