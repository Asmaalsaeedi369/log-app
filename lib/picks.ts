// Picks the shale values from the log, so the user does not have to:
// GR shale (the shale baseline) and PHIT shale (the total porosity the logs
// read in shale). Unit tests are in picks.test.ts.

import { calcSample } from "./quicklook";
import { vshCurve, type Num, type Params, type Well } from "./well";

// A pick needs at least this much GR contrast; a log with less has no clear
// shale (or no clear sand) to pick from.
const MIN_GR_CONTRAST = 30; // API
const MIN_SHALE_SAMPLES = 5;

function sorted(values: Num[]): number[] {
  return values.filter((v): v is number => v !== null).sort((a, b) => a - b);
}

function percentile(list: number[], p: number): number {
  return list[Math.min(list.length - 1, Math.max(0, Math.round(p * (list.length - 1))))];
}

const median = (list: number[]) => percentile(list, 0.5);

// The shale baseline: the middle GR value of the shaly half of the log.
// "Shaly half" means above the midpoint between the 5% and 95% GR values.
// Returns null when the log has too little GR contrast to tell.
export function pickGrShale(gr: Num[]): number | null {
  const list = sorted(gr);
  if (list.length < 20) return null;
  const low = percentile(list, 0.05);
  const high = percentile(list, 0.95);
  if (high - low < MIN_GR_CONTRAST) return null;
  const shaly = list.filter((v) => v >= (low + high) / 2);
  return Math.round(median(shaly));
}

// PHIT shale: the middle total porosity of the samples that are shale
// (Vsh 0.9 or more) between two sample numbers. Null when there are too few.
export function pickPhitShale(
  well: Well,
  from: number,
  to: number,
  params: Params,
  zoneIndex: number,
): number | null {
  const { rt, rhob, nphi } = well.curves;
  const gr = vshCurve(well, well.zones[zoneIndex]);
  const matrix = well.zones[zoneIndex].matrix;
  const values: number[] = [];
  for (let i = from; i < to; i++) {
    const r = calcSample(gr[i], rt[i], rhob[i], nphi[i], params, matrix);
    if (r.vsh !== null && r.vsh >= 0.9 && r.phit !== null && r.rock === matrix) values.push(r.phit);
  }
  if (values.length < MIN_SHALE_SAMPLES) return null;
  return Number(median(values.sort((a, b) => a - b)).toFixed(2));
}

// First and one-past-last sample number of each formation.
function ranges(well: Well): [number, number][] {
  const depth = well.curves.depth;
  return well.zones.map((zone, i) => {
    const base = i + 1 < well.zones.length ? well.zones[i + 1].top : Infinity;
    let from = depth.findIndex((d) => d >= zone.top);
    if (from < 0) from = depth.length;
    let to = depth.findIndex((d) => d >= base);
    if (to < 0) to = depth.length;
    return [i === 0 ? 0 : from, to];
  });
}

// The picks for one formation. GR shale comes from the formation's own
// interval when it has enough contrast, otherwise from the whole well.
// PHIT shale comes from the formation's shale, otherwise the whole well's.
// A value that cannot be picked is left out, so the current value is kept.
export function pickShale(well: Well, zoneIndex: number): Partial<Params> {
  const zone = well.zones[zoneIndex];
  const [from, to] = ranges(well)[zoneIndex];
  const patch: Partial<Params> = {};

  // The formation's own gamma ray curve: GR, or KTH where chosen.
  const gamma = vshCurve(well, zone);
  const grShale = pickGrShale(gamma.slice(from, to)) ?? pickGrShale(gamma);
  if (grShale !== null && grShale >= zone.params.grClean + 10) patch.grShale = grShale;

  const params = { ...zone.params, ...patch };
  const phitShale =
    pickPhitShale(well, from, to, params, zoneIndex) ??
    pickPhitShale(well, 0, well.curves.depth.length, params, zoneIndex);
  if (phitShale !== null) patch.phitShale = phitShale;
  return patch;
}

// Applies the picks to every formation. Used when a LAS file is first loaded.
export function withShalePicks(well: Well): Well {
  return {
    ...well,
    zones: well.zones.map((zone, i) => ({
      ...zone,
      params: { ...zone.params, ...pickShale(well, i) },
    })),
  };
}
