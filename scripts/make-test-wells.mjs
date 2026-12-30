// Creates synthetic (made-up) LAS 2.0 test wells in public/samples.
// Run with: npm run make-wells
//
// Depth is in feet. Curves: DEPT, GR, RT (deep), RM (medium), RS (shallow),
// RHOB, NPHI, DT, CALI, BS.
// Formation tops are written in the ~Other section as lines like
//   FORMATION: A Sand @ 5080.0
//   FORMATION: Reef @ 9120.0 | MATRIX=limestone
// which QuickLook reads. The matrix is sandstone, limestone or dolomite. (LAS has no standard place for tops.)

import { mkdirSync, writeFileSync } from "node:fs";

const OUT = new URL("../public/samples/", import.meta.url);
const NULL = -999.25;
const STEP = 0.5;
const BIT_SIZE = 8.5;

// Small seeded random generator, so the files are the same on every run.
function seeded(seed) {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Rock types. "hole" is how much bigger (+) or smaller (-) the hole is
// than the bit, in inches: shale washes out, sand builds mudcake.
const shale = { gr: 105, rt: 4, rhob: 2.52, nphi: 0.33, dt: 95, hole: 1.6 };
// "inv" is the mud-filtrate invasion: it makes the shallow and medium
// resistivity differ from the deep one in rock that fluid can enter.
//   oil: shallow < medium < deep     wet: shallow > medium > deep
const INVASION = { oil: { rs: 0.45, rm: 0.7 }, wet: { rs: 5, rm: 2.2 } };
const oilSand = (rt) => ({ gr: 32, rt, rhob: 2.29, nphi: 0.22, dt: 85, hole: -0.25, inv: "oil" });
// Gas makes the density read low and the neutron read low, so the two
// curves cross over.
const gasSand = { gr: 30, rt: 80, rhob: 2.12, nphi: 0.1, dt: 95, hole: -0.25, inv: "oil" };
const wetSand = { gr: 34, rt: 1.2, rhob: 2.27, nphi: 0.23, dt: 86, hole: -0.25, inv: "wet" };
const silt = { gr: 82, rt: 5, rhob: 2.48, nphi: 0.27, dt: 78, hole: 0.4 };
// A "hot" (radioactive) sand: clean rock, but high gamma ray.
const hotShale = { ...shale, gr: 142 };
const hotOilSand = { ...oilSand(45), gr: 70 };
const hotWetSand = { ...wetSand, gr: 72 };

// Carbonates and evaporites. NPHI is in sandstone units, so limestone reads
// about 0.04 and dolomite about 0.07 above its true porosity.
const limestone = (phi, rt) => ({
  gr: 15,
  rt,
  rhob: 2.71 - phi * 1.71,
  nphi: phi + 0.04,
  dt: 47.5 + phi * 141.5,
  hole: -0.1,
  inv: phi < 0.08 ? undefined : rt > 10 ? "oil" : "wet",
});
const dolomite = (phi, rt) => ({
  gr: 18,
  rt,
  rhob: 2.87 - phi * 1.87,
  nphi: phi + 0.07,
  dt: 43.5 + phi * 145.5,
  hole: -0.1,
  inv: phi < 0.08 ? undefined : rt > 10 ? "oil" : "wet",
});
const anhydrite = { gr: 8, rt: 1500, rhob: 2.98, nphi: -0.01, dt: 50, hole: 0 };
const salt = { gr: 10, rt: 1500, rhob: 2.04, nphi: -0.02, dt: 67, hole: 1.2 };

const WELLS = [
  {
    file: "falcon-1-clear-pay.las",
    well: "FALCON-1",
    seed: 11,
    top: 5000,
    base: 5300,
    formations: [["Upper Shale", 5000], ["A Sand", 5080], ["B Sand", 5170]],
    layers: [
      [5000, 5080, shale],
      [5080, 5110, oilSand(60)],
      [5110, 5180, shale],
      [5180, 5200, oilSand(35)],
      [5200, 5250, wetSand],
      [5250, 5300, shale],
    ],
  },
  {
    file: "falcon-2-water.las",
    well: "FALCON-2",
    seed: 22,
    top: 6000,
    base: 6250,
    formations: [["Cap Shale", 6000], ["Wet Sand", 6055]],
    layers: [
      [6000, 6055, shale],
      [6055, 6115, { ...wetSand, rt: 0.9 }],
      [6115, 6150, shale],
      [6150, 6205, { ...wetSand, gr: 40, rt: 1.1 }],
      [6205, 6250, shale],
    ],
  },
  {
    file: "falcon-3-shale.las",
    well: "FALCON-3",
    seed: 33,
    top: 7000,
    base: 7250,
    formations: [["Main Shale", 7000]],
    layers: [
      [7000, 7095, shale],
      [7095, 7108, silt],
      [7108, 7190, { ...shale, gr: 115 }],
      [7190, 7200, { ...silt, gr: 78 }],
      [7200, 7250, shale],
    ],
  },
  {
    // The lower formation is a hot sand. With the default GR clean / GR shale
    // it shows no pay; set GR clean ~60 and GR shale ~150 for that formation.
    file: "falcon-4-two-formations.las",
    well: "FALCON-4",
    seed: 44,
    top: 5500,
    base: 5800,
    formations: [["Normal Sand Fm", 5500], ["Hot Sand Fm", 5650]],
    layers: [
      [5500, 5540, shale],
      [5540, 5575, oilSand(50)],
      [5575, 5650, shale],
      [5650, 5690, hotShale],
      [5690, 5725, hotOilSand],
      [5725, 5760, hotWetSand],
      [5760, 5800, hotShale],
    ],
  },
  {
    // Has NULL gaps and a badly washed-out hole.
    file: "falcon-5-nulls-washout.las",
    well: "FALCON-5",
    seed: 55,
    top: 4800,
    base: 5050,
    formations: [["Shale", 4800], ["Pay Sand", 4870]],
    layers: [
      [4800, 4870, { ...shale, hole: 4.5 }],
      [4870, 4930, oilSand(40)],
      [4930, 4990, wetSand],
      [4990, 5050, { ...shale, hole: 6 }],
    ],
    gaps: [
      { from: 4890, to: 4905, curves: ["NPHI"] },
      { from: 4950, to: 4960, curves: ["GR", "RT", "RM", "RS", "RHOB", "NPHI", "DT", "CALI"] },
    ],
  },
  {
    // Anhydrite cap and salt over a dolomite and a limestone reservoir.
    file: "falcon-6-carbonate-evaporite.las",
    well: "FALCON-6",
    seed: 88,
    top: 9000,
    base: 9300,
    formations: [
      ["Cap Shale", 9000],
      ["Evaporite Seal", 9040],
      ["Dolomite Reservoir", 9110, "dolomite"],
      ["Limestone Reservoir", 9190, "limestone"],
    ],
    layers: [
      [9000, 9040, shale],
      [9040, 9070, anhydrite],
      [9070, 9110, salt],
      [9110, 9150, dolomite(0.14, 80)],
      [9150, 9190, dolomite(0.03, 400)],
      [9190, 9225, limestone(0.18, 40)],
      [9225, 9265, limestone(0.16, 2)],
      [9265, 9300, shale],
    ],
  },
  {
    // A sandstone formation over a limestone one, with a thin anhydrite bed.
    file: "falcon-7-sand-over-limestone.las",
    well: "FALCON-7",
    seed: 99,
    top: 8000,
    base: 8250,
    formations: [
      ["Upper Sand", 8000],
      ["Lower Limestone", 8120, "limestone"],
    ],
    layers: [
      [8000, 8040, shale],
      [8040, 8075, oilSand(45)],
      [8075, 8120, shale],
      [8120, 8132, anhydrite],
      [8132, 8170, limestone(0.2, 30)],
      [8170, 8215, limestone(0.05, 300)],
      [8215, 8250, limestone(0.17, 1.8)],
    ],
  },
  {
    file: "falcon-8-gas-oil-water.las",
    well: "FALCON-8",
    seed: 108,
    top: 6000,
    base: 6300,
    formations: [
      ["Cap Shale", 6000],
      ["Main Sand", 6050],
      ["Base Shale", 6170],
    ],
    layers: [
      [6000, 6050, shale],
      [6050, 6085, gasSand],
      [6085, 6130, oilSand(40)],
      [6130, 6170, wetSand],
      [6170, 6300, shale],
    ],
  },
  {
    // Spectral gamma ray: the sand is rich in uranium, so total GR reads it
    // as shale. KTH (GR without uranium) shows it is clean. Pay is found with
    // Vsh from KTH and missed with Vsh from GR.
    file: "falcon-9-spectral-gamma.las",
    well: "FALCON-9",
    seed: 109,
    top: 7000,
    base: 7250,
    kth: true,
    formations: [
      ["Cap Shale", 7000],
      ["Uranium Sand", 7060],
      ["Base Shale", 7160],
    ],
    layers: [
      [7000, 7060, { ...shale, kth: 92 }],
      [7060, 7110, { ...oilSand(45), gr: 108, kth: 26 }],
      [7110, 7160, { ...wetSand, gr: 104, kth: 28 }],
      [7160, 7250, { ...shale, kth: 92 }],
    ],
  },
  // Files that should be rejected with a clear message:
  {
    file: "test-missing-nphi.las",
    well: "TEST-MISSING-NPHI",
    seed: 66,
    top: 3000,
    base: 3100,
    formations: [],
    layers: [[3000, 3100, shale]],
    drop: ["NPHI"],
  },
  {
    file: "test-wrapped.las",
    well: "TEST-WRAPPED",
    seed: 77,
    top: 3000,
    base: 3100,
    formations: [],
    layers: [[3000, 3100, shale]],
    wrap: "YES",
  },
];

const CURVES = [
  ["DEPT", "FT", "Depth"],
  ["GR", "GAPI", "Gamma ray"],
  ["KTH", "GAPI", "Gamma ray without uranium (potassium + thorium)"],
  ["RT", "OHMM", "Deep resistivity"],
  ["RM", "OHMM", "Medium resistivity"],
  ["RS", "OHMM", "Shallow resistivity"],
  ["RHOB", "G/C3", "Bulk density"],
  ["NPHI", "V/V", "Neutron porosity (sandstone units)"],
  ["DT", "US/F", "Sonic"],
  ["CALI", "IN", "Caliper"],
  ["BS", "IN", "Bit size"],
];

function headerLine(mnemonic, unit, data, description) {
  return ` ${mnemonic.padEnd(4)}.${unit.padEnd(6)} ${String(data).padStart(22)} : ${description}`;
}

function makeLas(w) {
  const rand = seeded(w.seed);
  const noise = (size) => (rand() * 2 - 1) * size;
  const curves = CURVES.filter(
    ([name]) => !(w.drop ?? []).includes(name) && (name !== "KTH" || w.kth),
  );

  const out = [];
  out.push("~Version Information");
  out.push(headerLine("VERS", "", "2.0", "CWLS LOG ASCII STANDARD - VERSION 2.0"));
  out.push(headerLine("WRAP", "", w.wrap ?? "NO", "ONE LINE PER DEPTH STEP"));
  out.push("~Well Information");
  out.push(headerLine("STRT", "FT", w.top.toFixed(4), "START DEPTH"));
  out.push(headerLine("STOP", "FT", w.base.toFixed(4), "STOP DEPTH"));
  out.push(headerLine("STEP", "FT", STEP.toFixed(4), "STEP"));
  out.push(headerLine("NULL", "", NULL.toFixed(4), "NULL VALUE"));
  out.push(headerLine("COMP", "", "SYNTHETIC DATA", "COMPANY"));
  out.push(headerLine("WELL", "", w.well, "WELL"));
  out.push(headerLine("FLD", "", "CAPSTONE (MADE UP)", "FIELD"));
  out.push("~Curve Information");
  for (const [name, unit, description] of curves) {
    out.push(headerLine(name, unit, "", description));
  }
  out.push("~Other Information");
  out.push(" SYNTHETIC WELL FOR TESTING. ALL DATA IS MADE UP.");
  for (const [name, top, matrix] of w.formations) {
    out.push(` FORMATION: ${name} @ ${top.toFixed(1)}${matrix ? ` | MATRIX=${matrix}` : ""}`);
  }
  out.push("~ASCII Log Data");

  const count = Math.round((w.base - w.top) / STEP);
  for (let i = 0; i <= count; i++) {
    const depth = w.top + i * STEP;
    const layer = (
      w.layers.find(([top, base]) => depth >= top && depth < base) ??
      w.layers[w.layers.length - 1]
    )[2];
    const invasion = INVASION[layer.inv] ?? { rs: 1, rm: 1 };
    const rt = layer.rt * (1 + noise(0.15));
    const values = {
      DEPT: depth,
      GR: layer.gr + noise(6),
      RT: rt,
      RM: rt * invasion.rm * (1 + noise(0.06)),
      RS: rt * invasion.rs * (1 + noise(0.1)),
      RHOB: layer.rhob + noise(0.015),
      NPHI: layer.nphi + noise(0.012),
      DT: layer.dt + noise(2),
      CALI: BIT_SIZE + layer.hole * (1 + noise(0.35)) + noise(0.08),
      BS: BIT_SIZE,
    };
    // Drawn last, so the other wells keep exactly the same values.
    if (w.kth) values.KTH = layer.kth + noise(5);
    for (const gap of w.gaps ?? []) {
      if (depth >= gap.from && depth < gap.to) {
        for (const name of gap.curves) values[name] = NULL;
      }
    }
    out.push(
      curves
        .map(([name]) => values[name].toFixed(name === "DEPT" ? 2 : 4).padStart(11))
        .join(""),
    );
  }
  return out.join("\n") + "\n";
}

mkdirSync(OUT, { recursive: true });
for (const w of WELLS) {
  writeFileSync(new URL(w.file, OUT), makeLas(w));
  console.log("wrote", w.file);
}
writeFileSync(
  new URL("test-not-really-las.las", OUT),
  "This file has a .las name, but it is only plain text.\nQuickLook should reject it with a clear message.\n",
);
console.log("wrote test-not-really-las.las");
