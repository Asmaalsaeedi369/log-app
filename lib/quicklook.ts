// Quick-look calculations. Each formation uses its own parameters.
// Unit tests are in quicklook.test.ts (run them with: npm test).

import { EVAPORITE, GAS_CROSSOVER_MIN, MATRIX, type Matrix, type Rock } from "./lithology";
import type { Num, Params, Well } from "./well";

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

// rock is the non-shale rock at this depth; null where there is no data.
// gas is true where density and neutron cross over by enough to flag gas.
export type SampleResult = {
  vsh: Num;
  phie: Num;
  sw: Num;
  pay: boolean;
  rock: Rock | null;
  gas: boolean;
};

export function calcSample(
  gr: Num,
  rt: Num,
  rhob: Num,
  nphi: Num,
  p: Params,
  matrix: Matrix = "sandstone",
): SampleResult {
  // Salt and anhydrite: almost no neutron porosity, and very light or very
  // dense. They have no porosity and are never pay.
  if (rhob !== null && nphi !== null && nphi < EVAPORITE.nphiMax) {
    const rock: Rock | null =
      rhob < EVAPORITE.saltRhobMax
        ? "salt"
        : rhob > EVAPORITE.anhydriteRhobMin
          ? "anhydrite"
          : null;
    if (rock) return { vsh: 0, phie: 0, sw: 1, pay: false, rock, gas: false };
  }

  // Vsh = (GR - GRclean) / (GRshale - GRclean), limited to 0-1
  const vsh = gr === null ? null : clamp((gr - p.grClean) / (p.grShale - p.grClean), 0, 1);

  // PHID = (RHOma - RHOB) / (RHOma - RHOfl)
  // PHIE = ((PHID + NPHI) / 2) x (1 - Vsh), limited to 0-0.4
  let phie: Num = null;
  let gas = false;
  if (vsh !== null && rhob !== null && nphi !== null) {
    const phid = (p.rhoMa - rhob) / (p.rhoMa - p.rhoFl);
    // NPHI is in sandstone units; correct it to this formation's matrix.
    const neutron = nphi - MATRIX[matrix].nphiOffset;
    phie = clamp(((phid + neutron) / 2) * (1 - vsh), 0, 0.4);
    gas = phid - neutron > GAS_CROSSOVER_MIN;
  }

  // Sw = ((a x Rw) / (PHIE^m x Rt))^(1/n), limited to 0-1. If PHIE < 0.01, Sw = 1.
  let sw: Num = null;
  if (phie !== null && phie < 0.01) sw = 1;
  else if (phie !== null && rt !== null && rt > 0) {
    sw = clamp(Math.pow((p.a * p.rw) / (Math.pow(phie, p.m) * rt), 1 / p.n), 0, 1);
  }

  const pay =
    vsh !== null &&
    phie !== null &&
    sw !== null &&
    vsh <= p.vshCut &&
    phie >= p.phiCut &&
    sw <= p.swCut;

  return { vsh, phie, sw, pay, rock: vsh === null ? null : matrix, gas };
}

export type PayInterval = {
  zone: string;
  top: number; // ft
  base: number; // ft
  thickness: number; // ft
  phi: number;
  sw: number;
  vsh: number;
  fluid: "Gas" | "Oil"; // from the density-neutron gas flag
};

export type Computed = {
  vsh: Num[];
  phie: Num[];
  sw: Num[];
  pay: boolean[];
  rock: (Rock | null)[];
  gas: boolean[];
  zoneIndex: number[]; // which formation each sample is in
  netPay: number; // ft
  avgPhi: Num;
  avgSw: Num;
  avgVsh: Num;
  intervals: PayInterval[];
};

export function computeWell(well: Well): Computed {
  const { depth, gr, rt, rhob, nphi } = well.curves;
  const count = depth.length;
  const out: Computed = {
    vsh: new Array(count),
    phie: new Array(count),
    sw: new Array(count),
    pay: new Array(count),
    rock: new Array(count),
    gas: new Array(count),
    zoneIndex: new Array(count),
    netPay: 0,
    avgPhi: null,
    avgSw: null,
    avgVsh: null,
    intervals: [],
  };

  let z = 0;
  let paySamples = 0;
  let sumPhi = 0;
  let sumSw = 0;
  let sumVsh = 0;
  // The pay interval being built, if any.
  let run: {
    zone: number;
    gas: boolean;
    first: number;
    n: number;
    phi: number;
    sw: number;
    vsh: number;
  } | null = null;

  const closeRun = () => {
    if (!run) return;
    out.intervals.push({
      zone: well.zones[run.zone].name,
      top: depth[run.first],
      base: depth[run.first] + run.n * well.step,
      thickness: run.n * well.step,
      phi: run.phi / run.n,
      sw: run.sw / run.n,
      vsh: run.vsh / run.n,
      fluid: run.gas ? "Gas" : "Oil",
    });
    run = null;
  };

  for (let i = 0; i < count; i++) {
    while (z + 1 < well.zones.length && depth[i] >= well.zones[z + 1].top) z++;
    const r = calcSample(gr[i], rt[i], rhob[i], nphi[i], well.zones[z].params, well.zones[z].matrix);
    out.vsh[i] = r.vsh;
    out.phie[i] = r.phie;
    out.sw[i] = r.sw;
    out.pay[i] = r.pay;
    out.rock[i] = r.rock;
    out.gas[i] = r.gas;
    out.zoneIndex[i] = z;

    if (r.pay) {
      // A new interval starts at a formation top or a gas-oil contact.
      if (run && (run.zone !== z || run.gas !== r.gas)) closeRun();
      if (!run) run = { zone: z, gas: r.gas, first: i, n: 0, phi: 0, sw: 0, vsh: 0 };
      run.n++;
      run.phi += r.phie!;
      run.sw += r.sw!;
      run.vsh += r.vsh!;
      paySamples++;
      sumPhi += r.phie!;
      sumSw += r.sw!;
      sumVsh += r.vsh!;
    } else {
      closeRun();
    }
  }
  closeRun();

  // Net pay = total thickness of the pay samples. Averages are over pay samples only.
  out.netPay = paySamples * well.step;
  if (paySamples > 0) {
    out.avgPhi = sumPhi / paySamples;
    out.avgSw = sumSw / paySamples;
    out.avgVsh = sumVsh / paySamples;
  }
  return out;
}

// Results are cached per well object. The store replaces the well object
// whenever a parameter or formation changes, so the cache stays correct.
const cache = new WeakMap<Well, Computed>();

export function getComputed(well: Well): Computed {
  let computed = cache.get(well);
  if (!computed) {
    computed = computeWell(well);
    cache.set(well, computed);
  }
  return computed;
}
