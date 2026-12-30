// Stage 1 sample data. Everything here is synthetic (made up).
// The pay flags and results are fixed sample values; the real
// calculations arrive in Stage 2.

export type WellKind = "clear" | "water" | "shale";

export type Sample = {
  depth: number; // m
  gr: number | null; // API
  rt: number | null; // ohm.m
  rhob: number | null; // g/cc
  nphi: number | null; // v/v, sandstone units
  pay: boolean;
};

export type PayInterval = {
  top: number; // m
  base: number; // m
  thickness: number; // m
  phi: number; // v/v
  sw: number; // v/v
  vsh: number; // v/v
};

export type Results = {
  netPay: number; // m
  avgPhi: number | null;
  avgSw: number | null;
  avgVsh: number | null;
  intervals: PayInterval[];
};

export type Well = {
  id: string;
  name: string;
  kind: WellKind;
  fileName: string;
  top: number; // m
  base: number; // m
  step: number; // m
  samples: Sample[];
  results: Results;
};

type Layer = {
  top: number;
  base: number;
  gr: number;
  rt: number;
  rhob: number;
  nphi: number;
  pay?: { phi: number; sw: number; vsh: number };
};

const shale = { gr: 105, rt: 4, rhob: 2.52, nphi: 0.33 };
const wetSand = { gr: 34, rt: 1.2, rhob: 2.27, nphi: 0.23 };
const silt = { gr: 82, rt: 5, rhob: 2.48, nphi: 0.27 };

const TEMPLATES: Record<
  WellKind,
  { label: string; top: number; base: number; layers: Layer[] }
> = {
  clear: {
    label: "clear pay",
    top: 1500,
    base: 1620,
    layers: [
      { top: 1500, base: 1532, ...shale },
      {
        top: 1532,
        base: 1544,
        gr: 32,
        rt: 60,
        rhob: 2.29,
        nphi: 0.22,
        pay: { phi: 0.21, sw: 0.22, vsh: 0.12 },
      },
      { top: 1544, base: 1561, ...shale, gr: 110 },
      {
        top: 1561,
        base: 1568.5,
        gr: 38,
        rt: 35,
        rhob: 2.31,
        nphi: 0.2,
        pay: { phi: 0.19, sw: 0.31, vsh: 0.18 },
      },
      { top: 1568.5, base: 1590, ...wetSand },
      { top: 1590, base: 1620, ...shale },
    ],
  },
  water: {
    label: "water-bearing",
    top: 1800,
    base: 1900,
    layers: [
      { top: 1800, base: 1822, ...shale },
      { top: 1822, base: 1846, ...wetSand, rt: 0.9 },
      { top: 1846, base: 1860, ...shale, gr: 112 },
      { top: 1860, base: 1881, ...wetSand, gr: 40, rt: 1.1 },
      { top: 1881, base: 1900, ...shale },
    ],
  },
  shale: {
    label: "mostly shale",
    top: 2100,
    base: 2200,
    layers: [
      { top: 2100, base: 2138, ...shale },
      { top: 2138, base: 2143, ...silt },
      { top: 2143, base: 2176, ...shale, gr: 115 },
      { top: 2176, base: 2180, ...silt, gr: 78 },
      { top: 2180, base: 2200, ...shale },
    ],
  },
};

export const KIND_LABEL: Record<WellKind, string> = {
  clear: TEMPLATES.clear.label,
  water: TEMPLATES.water.label,
  shale: TEMPLATES.shale.label,
};

// Small seeded random generator, so the same well always looks the same.
function seeded(seed: number) {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function buildSampleWell(
  kind: WellKind,
  id: string,
  name: string,
  fileName: string,
): Well {
  const t = TEMPLATES[kind];
  const step = 0.5;
  const rand = seeded(kind === "clear" ? 11 : kind === "water" ? 22 : 33);
  const noise = (size: number) => (rand() * 2 - 1) * size;

  const samples: Sample[] = [];
  const count = Math.round((t.base - t.top) / step);
  for (let i = 0; i <= count; i++) {
    const depth = t.top + i * step;
    const layer =
      t.layers.find((l) => depth >= l.top && depth < l.base) ??
      t.layers[t.layers.length - 1];
    samples.push({
      depth,
      gr: layer.gr + noise(6),
      rt: layer.rt * (1 + noise(0.15)),
      rhob: layer.rhob + noise(0.015),
      nphi: layer.nphi + noise(0.012),
      pay: Boolean(layer.pay),
    });
  }

  const intervals: PayInterval[] = t.layers
    .filter((l) => l.pay)
    .map((l) => ({
      top: l.top,
      base: l.base,
      thickness: l.base - l.top,
      ...l.pay!,
    }));
  const netPay = intervals.reduce((sum, p) => sum + p.thickness, 0);
  const weighted = (key: "phi" | "sw" | "vsh") =>
    netPay > 0
      ? intervals.reduce((sum, p) => sum + p[key] * p.thickness, 0) / netPay
      : null;

  return {
    id,
    name,
    kind,
    fileName,
    top: t.top,
    base: t.base,
    step,
    samples,
    results: {
      netPay,
      avgPhi: weighted("phi"),
      avgSw: weighted("sw"),
      avgVsh: weighted("vsh"),
      intervals,
    },
  };
}

export function fmt(value: number | null, decimals: number): string {
  return value === null ? "—" : value.toFixed(decimals);
}
