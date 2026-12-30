// Rock types QuickLook knows about, with their colours and constants.

// The reservoir matrix is chosen per formation.
export type Matrix = "sandstone" | "limestone" | "dolomite";
// Anhydrite and salt are found automatically, sample by sample.
export type Rock = Matrix | "anhydrite" | "salt";

export const MATRIX: Record<
  Matrix,
  {
    label: string;
    rhoMa: number; // matrix density, g/cc
    // NPHI in the files is in sandstone units. In limestone and dolomite a
    // sandstone-unit neutron reads too high, so this much is subtracted.
    // These are approximate quick-look values: check them for your tool.
    nphiOffset: number; // v/v
  }
> = {
  sandstone: { label: "Sandstone", rhoMa: 2.65, nphiOffset: 0 },
  limestone: { label: "Limestone", rhoMa: 2.71, nphiOffset: 0.04 },
  dolomite: { label: "Dolomite", rhoMa: 2.87, nphiOffset: 0.07 },
};

export const MATRIX_LIST = Object.keys(MATRIX) as Matrix[];

// Evaporite flags: both have almost no neutron porosity. Salt is very
// light and anhydrite is very dense.
export const EVAPORITE = {
  nphiMax: 0.05, // v/v
  saltRhobMax: 2.1, // g/cc (salt is about 2.04)
  anhydriteRhobMin: 2.9, // g/cc (anhydrite is about 2.98)
};

export const ROCK: Record<Rock, { label: string; color: string }> = {
  sandstone: { label: "Sandstone", color: "#fde047" },
  limestone: { label: "Limestone", color: "#2563eb" },
  dolomite: { label: "Dolomite", color: "#a855f7" },
  anhydrite: { label: "Anhydrite", color: "#f9a8d4" },
  salt: { label: "Salt", color: "#fed7aa" },
};

export const ROCK_LIST = Object.keys(ROCK) as Rock[];

// What fills the pore space. Water is PHIE x Sw; the rest is hydrocarbon.
export type Fluid = "water" | "oil" | "gas";

export const FLUID: Record<Fluid, { label: string; color: string }> = {
  water: { label: "Water", color: "#bae6fd" },
  oil: { label: "Oil", color: "#16a34a" },
  gas: { label: "Gas", color: "#ef4444" },
};

// Gas flag: gas makes density porosity read high and neutron read low. If
// density porosity is more than this much above the neutron porosity, the
// hydrocarbon is shown as gas; otherwise as oil. A quick-look rule only.
export const GAS_CROSSOVER_MIN = 0.04; // v/v

export const SHALE_COLOR = "#9ca3af";
// Pore space where Sw could not be calculated.
export const PORE_COLOR = "#f1f5f9";
export const PAY_COLOR = "#99f6e4";

export function parseMatrix(text: string | undefined): Matrix {
  const value = (text ?? "").toLowerCase();
  if (value.startsWith("lime")) return "limestone";
  if (value.startsWith("dolo")) return "dolomite";
  return "sandstone";
}
