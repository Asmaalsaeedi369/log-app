// Opening picture: a wireline logging job. A logging truck and derrick on
// the surface, the tool in the borehole, the rock layers in cross-section,
// and the recorded log in a framed panel. Flat colours only.

const NAVY = "#12325e";
const AMBER = "#f59e0b";
const STEEL = "#cbd5e1";
const STEEL_DARK = "#64748b";

// Rock layers from the surface down: [depth of the top edge, colour].
const LAYERS: [number, string][] = [
  [118, "#8a5a36"],
  [136, "#4a4441"],
  [152, "#6f6257"],
  [170, "#c9a472"],
  [186, "#3d3836"],
  [200, "#b58a57"],
  [214, "#5c4a3b"],
];

function Cloud({ x, y, s = 1 }: { x: number; y: number; s?: number }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`} fill="#ffffff">
      <ellipse cx="0" cy="0" rx="16" ry="6" />
      <ellipse cx="-9" cy="3" rx="11" ry="5" />
      <ellipse cx="11" cy="3" rx="13" ry="5" />
    </g>
  );
}

export function Hero() {
  return (
    <svg
      viewBox="0 0 400 230"
      role="img"
      aria-label="A logging truck and derrick lower a wireline tool into a borehole through rock layers. A framed panel shows the recorded well log."
      className="block w-full rounded-xl border-4 border-accent bg-white"
    >
      {/* Sky and clouds */}
      <rect width="400" height="110" fill="#7ec3ee" />
      <Cloud x={30} y={22} />
      <Cloud x={150} y={14} s={0.8} />
      <Cloud x={205} y={48} s={1.1} />
      <Cloud x={385} y={70} s={0.9} />

      {/* Far tree line and the field */}
      <rect y="92" width="400" height="8" fill="#3f6b3a" />
      <rect y="98" width="400" height="22" fill="#d7b57c" />
      <ellipse cx="20" cy="112" rx="34" ry="6" fill="#6a994e" />
      <ellipse cx="215" cy="104" rx="30" ry="4" fill="#6a994e" />
      <ellipse cx="370" cy="108" rx="34" ry="5" fill="#6a994e" />

      {/* Pump jack */}
      <g stroke="#1d4ed8" strokeWidth="2.5" fill="none" strokeLinecap="round">
        <path d="M22 100 L30 78 L38 100" />
        <path d="M18 80 L42 74" />
        <path d="M42 74 L42 84" />
      </g>

      {/* Derrick */}
      <g stroke={STEEL_DARK} strokeWidth="1.6" fill="none">
        <path d="M52 104 L62 4 L72 104" />
        <path d="M53.5 90 L70.5 90 M55 76 L69 76 M56.5 62 L67.5 62 M58 48 L66 48 M59.4 34 L64.6 34 M60.8 20 L63.2 20" />
        <path d="M53.5 90 L69 76 M70.5 90 L55 76 M55 76 L67.5 62 M69 76 L56.5 62 M56.5 62 L66 48 M67.5 62 L58 48" />
      </g>

      {/* Wireline: from the drum, over the top of the derrick, down the hole */}
      <path d="M98 84 L62 6 L108 6 L108 150" stroke="#0f172a" strokeWidth="1" fill="none" />
      <path d="M62 4 L108 4" stroke={STEEL_DARK} strokeWidth="2" />

      {/* Logging truck with cable drum */}
      <rect x="60" y="92" width="60" height="6" fill="#334155" />
      <rect x="60" y="80" width="18" height="14" rx="2" fill="#f8fafc" stroke="#334155" />
      <rect x="63" y="83" width="9" height="6" fill="#7ec3ee" />
      <circle cx="98" cy="84" r="11" fill={STEEL} stroke="#334155" strokeWidth="1.5" />
      <path
        d="M98 73 V95 M87 84 H109 M90.2 76.2 L105.8 91.8 M105.8 76.2 L90.2 91.8"
        stroke="#334155"
        strokeWidth="1"
      />
      <circle cx="98" cy="84" r="3" fill="#334155" />
      {[68, 104, 114].map((x) => (
        <g key={x}>
          <circle cx={x} cy="100" r="5" fill="#0f172a" />
          <circle cx={x} cy="100" r="2" fill={STEEL} />
        </g>
      ))}

      {/* Logging cabin with screens and crew */}
      <rect x="122" y="70" width="52" height="32" fill={NAVY} />
      <rect x="122" y="70" width="52" height="4" fill="#0b2244" />
      <rect x="128" y="78" width="12" height="8" fill="#bfe3f7" />
      <rect x="143" y="78" width="12" height="8" fill="#bfe3f7" />
      <rect x="158" y="78" width="12" height="8" fill="#bfe3f7" />
      <path d="M129 84 l3 -3 l3 2 l4 -4" stroke={NAVY} strokeWidth="1" fill="none" />
      <g>
        <circle cx="136" cy="90" r="2.5" fill="#facc15" />
        <rect x="133" y="92.5" width="6" height="9.5" fill="#1d4ed8" />
        <circle cx="150" cy="90" r="2.5" fill="#f8fafc" />
        <rect x="147" y="92.5" width="6" height="9.5" fill="#f97316" />
      </g>

      {/* Rock layers */}
      {LAYERS.map(([y, color], i) => (
        <path
          key={y}
          d={`M0 ${y + (i % 2 ? 3 : 0)} C 90 ${y - 4}, 190 ${y + 5}, 280 ${y - 1} S 370 ${y + 4}, 400 ${y - 2} V230 H0 Z`}
          fill={color}
        />
      ))}
      {/* Cracks, to give the layers some texture */}
      <g stroke="#2b2523" strokeWidth="0.8" fill="none" opacity="0.5">
        <path d="M30 124 l6 8 l-3 6 M170 126 l5 9 M250 172 l8 10 l-2 6 M330 122 l-4 9 M40 174 l7 8 M300 204 l9 7 M190 204 l-6 8" />
      </g>

      {/* Borehole with casing, and the logging tool */}
      <rect x="96" y="112" width="24" height="118" fill="#1f2937" />
      <rect x="94" y="112" width="3" height="62" fill={STEEL_DARK} />
      <rect x="119" y="112" width="3" height="62" fill={STEEL_DARK} />
      <ellipse cx="108" cy="212" rx="20" ry="5" fill="#4ade80" />
      <rect x="105" y="150" width="6" height="14" fill={STEEL} />
      <rect x="103.5" y="164" width="9" height="22" rx="1.5" fill="#f1f5f9" stroke={STEEL_DARK} />
      <rect x="105" y="186" width="6" height="6" fill={STEEL_DARK} />
      <rect x="103.5" y="192" width="9" height="20" rx="1.5" fill={STEEL} stroke={STEEL_DARK} />
      <path d="M103.5 212 h9 l-4.5 8 z" fill={STEEL_DARK} />
      <rect x="112.5" y="170" width="4" height="3" fill={AMBER} />
      <rect x="99.5" y="198" width="4" height="3" fill={AMBER} />

      {/* Zoom lines from the tool to the rock core */}
      <path d="M116 171 L262 132 M116 173 L262 206" stroke="#f8fafc" strokeWidth="0.8" opacity="0.8" />

      {/* Rock core seen by the tool */}
      <g>
        <rect x="262" y="128" width="62" height="82" fill="#a9763f" />
        <rect x="262" y="150" width="62" height="12" fill="#3d3836" />
        <rect x="262" y="162" width="62" height="14" fill={AMBER} />
        <rect x="262" y="176" width="62" height="8" fill="#3d3836" />
        <rect x="262" y="184" width="62" height="26" fill="#c9a472" />
        <rect x="287" y="128" width="12" height="82" fill="#1f2937" />
        <ellipse cx="293" cy="210" rx="31" ry="7" fill="#c9a472" />
        <ellipse cx="293" cy="128" rx="31" ry="7" fill="#8a5a36" />
        <ellipse cx="293" cy="128" rx="6" ry="2" fill="#1f2937" />
        <path
          d="M262 128 V210 A31 7 0 0 0 324 210 V128 A31 7 0 0 0 262 128 Z"
          fill="none"
          stroke="#bfe3f7"
          strokeWidth="1.5"
        />
      </g>

      {/* Framed panel: the recorded log */}
      <g>
        <rect x="268" y="6" width="126" height="84" rx="6" fill={NAVY} />
        <rect x="273" y="16" width="116" height="69" fill="#ffffff" />
        <g stroke="#cbd5e1" strokeWidth="0.5">
          <path d="M273 30 H389 M273 44 H389 M273 58 H389 M273 72 H389" />
          <path d="M289 16 V85 M311 16 V85 M333 16 V85 M361 16 V85" />
        </g>
        <rect x="296" y="16" width="9" height="69" fill="#1d4ed8" />
        <path d="M333 16 h8 v10 h6 v12 h-5 v14 h9 v10 h-6 v23 h-12 z" fill="#8a7a4f" />
        <path
          d="M275 34 l8 4 l6 -2 l9 8 l8 -3 l10 6 l9 -2 l10 8 l8 -4 l12 5 l10 -9 l12 -6"
          stroke={AMBER}
          strokeWidth="1.3"
          fill="none"
        />
        <path
          d="M275 52 l10 3 l8 -4 l10 5 l10 -2 l12 6 l10 12 l8 -8 l10 2 l12 -6 l10 -2 l12 -10"
          stroke="#1d4ed8"
          strokeWidth="1.3"
          fill="none"
        />
      </g>

      {/* Framed panel: borehole image */}
      <g>
        <rect x="182" y="6" width="80" height="60" rx="6" fill={NAVY} />
        <rect x="196" y="20" width="52" height="34" fill="#d97706" />
        <rect x="196" y="30" width="52" height="6" fill="#38bdf8" />
        <rect x="196" y="42" width="52" height="5" fill="#7c2d12" />
        <rect x="219" y="20" width="5" height="34" fill="#1f2937" />
        <ellipse cx="222" cy="54" rx="26" ry="6" fill="#b45309" />
        <ellipse cx="222" cy="20" rx="26" ry="6" fill="#92400e" />
        <ellipse cx="222" cy="20" rx="12" ry="2.5" fill="#1f2937" />
      </g>

      {/* Caption */}
      <rect x="236" y="214" width="164" height="16" fill="#0b2244" />
      <text
        x="392"
        y="225.5"
        textAnchor="end"
        fontSize="9"
        fontWeight="800"
        letterSpacing="1"
        fill="#ffffff"
        fontFamily="Arial, Helvetica, sans-serif"
      >
        WELL LOG QUICK LOOK
      </text>
    </svg>
  );
}
