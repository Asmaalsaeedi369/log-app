// Track scales: the value at the left and right edge of each curve's track.
// They can be changed in the app. A scale may run either way (for example
// NPHI 0.45 on the left to -0.15 on the right).

export type ScaleKey = "hole" | "gr" | "rt" | "rhob" | "nphi" | "dt" | "vsh" | "phie" | "sw";

export type Scale = { left: number; right: number };
export type Scales = Record<ScaleKey, Scale>;

export const SCALE_META: Record<ScaleKey, { label: string; unit: string; log?: boolean }> = {
  hole: { label: "Bit size and caliper", unit: "in" },
  gr: { label: "GR", unit: "API" },
  rt: { label: "Resistivity (RS, RM, RT)", unit: "ohm.m", log: true },
  rhob: { label: "RHOB", unit: "g/cc" },
  nphi: { label: "NPHI", unit: "v/v" },
  dt: { label: "DT", unit: "us/ft" },
  vsh: { label: "Vsh", unit: "v/v" },
  phie: { label: "PHIE", unit: "v/v" },
  sw: { label: "Sw", unit: "v/v" },
};

export const DEFAULT_SCALES: Scales = {
  hole: { left: 5, right: 25 },
  gr: { left: 0, right: 150 },
  rt: { left: 0.2, right: 2000 },
  rhob: { left: 1.95, right: 2.95 },
  nphi: { left: 0.45, right: -0.15 },
  dt: { left: 28, right: 108 },
  vsh: { left: 0, right: 1 },
  phie: { left: 0.5, right: 0 },
  sw: { left: 1, right: 0 },
};

// Position of a value across its track: 0 at the left edge, 1 at the right.
export function toFrac(key: ScaleKey, scale: Scale, value: number): number {
  if (SCALE_META[key].log) {
    return (
      (Math.log10(value) - Math.log10(scale.left)) /
      (Math.log10(scale.right) - Math.log10(scale.left))
    );
  }
  return (value - scale.left) / (scale.right - scale.left);
}

// The value at a position across the track (the reverse of toFrac).
export function fromFrac(key: ScaleKey, scale: Scale, frac: number): number {
  if (SCALE_META[key].log) {
    const a = Math.log10(scale.left);
    return Math.pow(10, a + frac * (Math.log10(scale.right) - a));
  }
  return scale.left + frac * (scale.right - scale.left);
}

export function validateScale(key: ScaleKey, left: number, right: number): string | null {
  if (!Number.isFinite(left) || !Number.isFinite(right)) return "Enter a number in both boxes.";
  if (left === right) return "Left and right must be different.";
  if (SCALE_META[key].log && (left <= 0 || right <= 0)) {
    return "A log scale needs values greater than 0.";
  }
  return null;
}

// Short text for a scale number, without trailing zeros.
export function scaleText(value: number): string {
  return String(Number(value.toPrecision(6)));
}
