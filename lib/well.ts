// Shared types for wells, formations and parameters. Depth is in feet.

import type { ParsedLas } from "./las";
import { MATRIX, type Matrix } from "./lithology";
import { withShalePicks } from "./picks";

export type Num = number | null;

export type Params = {
  grClean: number; // API
  grShale: number; // API
  phitShale: number; // v/v, total porosity read in shale
  rhoMa: number; // g/cc
  rhoFl: number; // g/cc
  a: number;
  m: number;
  n: number;
  rw: number; // ohm.m
  vshCut: number; // v/v, pay needs Vsh <= this
  phiCut: number; // v/v, pay needs PHIE >= this
  swCut: number; // v/v, pay needs Sw <= this
};

export type ParamKey = keyof Params;

export const DEFAULT_PARAMS: Params = {
  grClean: 20,
  grShale: 120,
  phitShale: 0.2,
  rhoMa: 2.65,
  rhoFl: 1.0,
  a: 1,
  m: 2,
  n: 2,
  rw: 0.05,
  vshCut: 0.4,
  phiCut: 0.1,
  swCut: 0.5,
};

export const PARAM_META: {
  key: ParamKey;
  label: string;
  unit: string;
  step: number;
  decimals: number;
}[] = [
  { key: "vshCut", label: "Vsh cutoff (max)", unit: "v/v", step: 0.05, decimals: 2 },
  { key: "phiCut", label: "Porosity cutoff (min)", unit: "v/v", step: 0.01, decimals: 2 },
  { key: "swCut", label: "Sw cutoff (max)", unit: "v/v", step: 0.05, decimals: 2 },
  { key: "grClean", label: "GR clean", unit: "API", step: 5, decimals: 0 },
  { key: "grShale", label: "GR shale", unit: "API", step: 5, decimals: 0 },
  { key: "phitShale", label: "PHIT shale", unit: "v/v", step: 0.01, decimals: 2 },
  { key: "rhoMa", label: "Matrix density", unit: "g/cc", step: 0.01, decimals: 2 },
  { key: "rhoFl", label: "Fluid density", unit: "g/cc", step: 0.01, decimals: 2 },
  { key: "rw", label: "Rw", unit: "ohm.m", step: 0.01, decimals: 2 },
  { key: "a", label: "a", unit: "no unit", step: 0.1, decimals: 1 },
  { key: "m", label: "m", unit: "no unit", step: 0.1, decimals: 1 },
  { key: "n", label: "n", unit: "no unit", step: 0.1, decimals: 1 },
];

export function validateParams(p: Params): Partial<Record<ParamKey, string>> {
  const errors: Partial<Record<ParamKey, string>> = {};
  for (const { key } of PARAM_META) {
    if (!Number.isFinite(p[key])) errors[key] = "Enter a number.";
    else if (key === "phitShale") {
      if (p[key] < 0 || p[key] > 0.4) errors[key] = "Must be between 0 and 0.40.";
    } else if (p[key] <= 0) errors[key] = "Must be greater than 0.";
  }
  for (const key of ["vshCut", "phiCut", "swCut"] as const) {
    if (!errors[key] && p[key] > 1) errors[key] = "Must be between 0 and 1.";
  }
  if (!errors.grShale && !errors.grClean && p.grShale <= p.grClean) {
    errors.grShale = "Must be greater than GR clean.";
  }
  if (!errors.rhoMa && !errors.rhoFl && p.rhoMa <= p.rhoFl) {
    errors.rhoMa = "Must be greater than fluid density.";
  }
  return errors;
}

// Which gamma ray curve gives the shale volume: total GR, or KTH, the
// uranium-free gamma ray (potassium + thorium) from a spectral tool.
export type VshSource = "gr" | "kth";

// A formation (zone). It runs from its top to the next formation's top.
export type Zone = {
  id: string;
  name: string;
  top: number; // ft
  matrix: Matrix; // reservoir rock of this formation
  vshFrom: VshSource; // GR clean and GR shale apply to this curve
  params: Params;
};

export type Curves = {
  depth: number[]; // ft
  gr: Num[]; // API
  kth: Num[] | null; // API, uranium-free gamma ray (optional)
  rt: Num[]; // ohm.m, deep resistivity
  rm: Num[] | null; // ohm.m, medium resistivity (optional)
  rs: Num[] | null; // ohm.m, shallow resistivity (optional)
  rhob: Num[]; // g/cc
  nphi: Num[]; // v/v, sandstone units
  dt: Num[] | null; // us/ft (optional)
  cali: Num[] | null; // in (optional)
  bs: Num[] | null; // in (optional)
};

export type Well = {
  id: string;
  name: string;
  fileName: string;
  top: number; // ft
  base: number; // ft
  step: number; // ft
  curves: Curves;
  zones: Zone[]; // sorted by top
};

// The gamma ray curve a formation uses for Vsh. A well with no KTH curve
// always uses GR.
export function vshCurve(well: Well, zone: Zone): Num[] {
  return zone.vshFrom === "kth" && well.curves.kth ? well.curves.kth : well.curves.gr;
}

export function fmt(value: Num | undefined, decimals: number): string {
  return value === null || value === undefined ? "—" : value.toFixed(decimals);
}

// Turns a parsed LAS file into a well with default parameters, then picks
// GR shale and PHIT shale for each formation from the log. A file with no
// formation tops becomes one formation covering the whole log.
export function wellFromLas(parsed: ParsedLas, id: string, fileName: string): Well {
  const tops =
    parsed.formations.length > 0
      ? parsed.formations
      : [{ name: "Whole well", top: parsed.top, matrix: "sandstone" as Matrix }];
  const zones: Zone[] = tops.map((f, i) => ({
    id: `${id}-z${i + 1}`,
    name: f.name,
    // The first formation always starts at the top of the log.
    top: i === 0 ? Math.min(f.top, parsed.top) : f.top,
    matrix: f.matrix,
    // A file with a KTH curve uses it for Vsh unless the file says otherwise.
    vshFrom: parsed.curves.kth ? (f.vsh ?? "kth") : "gr",
    params: { ...DEFAULT_PARAMS, rhoMa: MATRIX[f.matrix].rhoMa },
  }));
  return withShalePicks({
    id,
    name: parsed.name,
    fileName,
    top: parsed.top,
    base: parsed.base,
    step: parsed.step,
    curves: parsed.curves,
    zones,
  });
}

// Formations read back from the database. They are checked before use, and
// anything that is not valid is dropped. If nothing valid is left, the
// formations from the LAS file (fallback) are used.
export function sanitizeZones(raw: unknown, fallback: Zone[], top: number, base: number): Zone[] {
  if (!Array.isArray(raw)) return fallback;
  const zones: Zone[] = [];
  const seen = new Set<string>();
  for (const item of raw) {
    if (typeof item !== "object" || item === null) continue;
    const z = item as Record<string, unknown>;
    if (typeof z.id !== "string" || z.id === "" || seen.has(z.id)) continue;
    if (typeof z.name !== "string") continue;
    if (typeof z.top !== "number" || !Number.isFinite(z.top) || z.top >= base) continue;
    if (z.matrix !== "sandstone" && z.matrix !== "limestone" && z.matrix !== "dolomite") continue;
    if (typeof z.params !== "object" || z.params === null) continue;
    const given = z.params as Record<string, unknown>;
    const params = { ...DEFAULT_PARAMS };
    let ok = true;
    for (const { key } of PARAM_META) {
      const value = given[key];
      // Wells saved before PHIT shale existed keep its default.
      if (value === undefined && key === "phitShale") continue;
      if (typeof value !== "number") ok = false;
      else params[key] = value;
    }
    if (!ok || Object.keys(validateParams(params)).length > 0) continue;
    seen.add(z.id);
    zones.push({
      id: z.id,
      name: z.name.slice(0, 80),
      top: z.top,
      matrix: z.matrix,
      // Wells saved before KTH existed use GR.
      vshFrom: z.vshFrom === "kth" ? "kth" : "gr",
      params,
    });
  }
  if (zones.length === 0) return fallback;
  zones.sort((a, b) => a.top - b.top);
  // The first formation always starts at the top of the log.
  zones[0] = { ...zones[0], top: Math.min(zones[0].top, top) };
  return zones;
}
