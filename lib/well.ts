// Shared types for wells, formations and parameters. Depth is in feet.

import type { ParsedLas } from "./las";
import { MATRIX, type Matrix } from "./lithology";

export type Num = number | null;

export type Params = {
  grClean: number; // API
  grShale: number; // API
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
    else if (p[key] <= 0) errors[key] = "Must be greater than 0.";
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

// A formation (zone). It runs from its top to the next formation's top.
export type Zone = {
  id: string;
  name: string;
  top: number; // ft
  matrix: Matrix; // reservoir rock of this formation
  params: Params;
};

export type Curves = {
  depth: number[]; // ft
  gr: Num[]; // API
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

export function fmt(value: Num | undefined, decimals: number): string {
  return value === null || value === undefined ? "—" : value.toFixed(decimals);
}

// Turns a parsed LAS file into a well with default parameters. A file with
// no formation tops becomes one formation covering the whole log.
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
    params: { ...DEFAULT_PARAMS, rhoMa: MATRIX[f.matrix].rhoMa },
  }));
  return {
    id,
    name: parsed.name,
    fileName,
    top: parsed.top,
    base: parsed.base,
    step: parsed.step,
    curves: parsed.curves,
    zones,
  };
}
