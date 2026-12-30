// Unit tests for the quick-look calculations. Run with: npm test
import { describe, expect, it } from "vitest";
import { calcSample, computeWell } from "./quicklook";
import { DEFAULT_PARAMS, type Num, type Params, type Well } from "./well";

const P = DEFAULT_PARAMS;

describe("worked example you can check by hand", () => {
  // Inputs:  GR = 45 API, RT = 20 ohm.m, RHOB = 2.32 g/cc, NPHI = 0.20 v/v
  // Defaults: GRclean 20, GRshale 120, PHITshale 0.20, RHOma 2.65, RHOfl 1.0,
  //           a 1, m 2, n 2, Rw 0.05
  //
  //   Vsh  = (45 - 20) / (120 - 20)                = 0.25
  //   PHID = (2.65 - 2.32) / (2.65 - 1.0)          = 0.20
  //   PHIT = (0.20 + 0.20) / 2                     = 0.20
  //   PHIE = 0.20 - 0.25 x 0.20                    = 0.15
  //   Sw   = ((1 x 0.05) / (0.15^2 x 20))^(1/2)
  //        = (0.05 / 0.45)^0.5                     = 0.3333
  //   Pay  : Vsh 0.25 <= 0.40, PHIE 0.15 >= 0.10, Sw 0.33 <= 0.50  -> pay
  const r = calcSample(45, 20, 2.32, 0.2, P);

  it("Vsh = 0.25", () => expect(r.vsh).toBeCloseTo(0.25, 10));
  it("PHIT = 0.20", () => expect(r.phit).toBeCloseTo(0.2, 10));
  it("PHIE = 0.15", () => expect(r.phie).toBeCloseTo(0.15, 10));
  it("Sw = 0.3333", () => expect(r.sw).toBeCloseTo(1 / 3, 10));
  it("is pay", () => expect(r.pay).toBe(true));
  it("is sandstone with no gas flag", () => {
    expect(r.rock).toBe("sandstone");
    expect(r.gas).toBe(false);
  });
});

describe("Vsh", () => {
  it("is 0 at GR clean and 1 at GR shale", () => {
    expect(calcSample(20, 20, 2.32, 0.2, P).vsh).toBe(0);
    expect(calcSample(120, 20, 2.32, 0.2, P).vsh).toBe(1);
  });
  it("is limited to 0-1", () => {
    expect(calcSample(5, 20, 2.32, 0.2, P).vsh).toBe(0);
    expect(calcSample(200, 20, 2.32, 0.2, P).vsh).toBe(1);
  });
  it("uses the formation's own GR clean and GR shale", () => {
    const hot = { ...P, grClean: 60, grShale: 160 };
    expect(calcSample(85, 20, 2.32, 0.2, hot).vsh).toBeCloseTo(0.25, 10);
  });
});

describe("PHIE", () => {
  it("uses the formation's own PHIT shale", () => {
    // Vsh 0.25, PHIT 0.20. PHIT shale 0.30: 0.20 - 0.25 x 0.30 = 0.125
    expect(calcSample(45, 20, 2.32, 0.2, { ...P, phitShale: 0.3 }).phie).toBeCloseTo(0.125, 10);
    // PHIT shale 0.10: 0.20 - 0.25 x 0.10 = 0.175
    expect(calcSample(45, 20, 2.32, 0.2, { ...P, phitShale: 0.1 }).phie).toBeCloseTo(0.175, 10);
  });
  it("is PHIT in clean rock and when PHIT shale is 0", () => {
    expect(calcSample(20, 20, 2.32, 0.2, P).phie).toBeCloseTo(0.2, 10); // Vsh 0
    expect(calcSample(70, 20, 2.32, 0.2, { ...P, phitShale: 0 }).phie).toBeCloseTo(0.2, 10);
  });
  it("is 0 in shale, and never below 0 or above PHIT", () => {
    // Shale reading the same total porosity as PHIT shale: 0.20 - 1 x 0.20 = 0
    expect(calcSample(120, 20, 2.32, 0.2, P).phie).toBe(0);
    // Tight shaly rock: 0.05 - 0.8 x 0.20 would be negative, so 0.
    expect(calcSample(100, 20, 2.5675, 0.05, P).phie).toBe(0);
    for (const gr of [20, 45, 70, 100, 120]) {
      const r = calcSample(gr, 20, 2.32, 0.2, { ...P, phitShale: 0.35 });
      expect(r.phie!).toBeGreaterThanOrEqual(0);
      expect(r.phie!).toBeLessThanOrEqual(r.phit!);
    }
  });
  it("is reduced by shale: PHIT - Vsh x PHIT shale", () => {
    // PHIT 0.20, Vsh 0.5, PHIT shale 0.20 -> 0.20 - 0.5 x 0.20 = 0.10
    expect(calcSample(70, 20, 2.32, 0.2, P).phie).toBeCloseTo(0.1, 10);
  });
  it("is never below 0", () => {
    // RHOB above the matrix density and a negative neutron reading.
    expect(calcSample(20, 20, 2.8, -0.02, P).phie).toBe(0);
  });
  it("is never above 0.40", () => {
    expect(calcSample(20, 20, 1.6, 0.6, P).phie).toBe(0.4);
  });
});

describe("Sw (Archie)", () => {
  it("is limited to 1 in a water sand", () => {
    // (0.05 / (0.2^2 x 1))^0.5 = 1.118 -> 1
    expect(calcSample(20, 1, 2.32, 0.2, P).sw).toBe(1);
  });
  it("uses a, m, n and Rw", () => {
    const p = { ...P, a: 0.62, m: 2.15, n: 1.8, rw: 0.03 };
    const expected = Math.pow((0.62 * 0.03) / (Math.pow(0.2, 2.15) * 20), 1 / 1.8);
    expect(calcSample(20, 20, 2.32, 0.2, p).sw).toBeCloseTo(expected, 10);
  });
  it("is 1 when PHIE is below 0.01, with no division by a tiny number", () => {
    const r = calcSample(120, 20, 2.32, 0.2, P); // Vsh = 1 so PHIE = 0
    expect(r.phie).toBe(0);
    expect(r.sw).toBe(1);
    expect(r.pay).toBe(false);
  });
});

describe("pay cutoffs", () => {
  const sample = (p: Params) => calcSample(45, 20, 2.32, 0.2, p); // Vsh 0.25, PHIE 0.15, Sw 0.333

  it("a value exactly on a cutoff still counts as pay", () => {
    expect(calcSample(60, 20, 2.32, 0.2, P).vsh).toBeCloseTo(0.4, 10);
    expect(sample({ ...P, vshCut: 0.25 }).pay).toBe(true);
  });
  it("fails when Vsh is above the Vsh cutoff", () => {
    expect(sample({ ...P, vshCut: 0.2 }).pay).toBe(false);
  });
  it("fails when PHIE is below the porosity cutoff", () => {
    expect(sample({ ...P, phiCut: 0.16 }).pay).toBe(false);
  });
  it("fails when Sw is above the Sw cutoff", () => {
    expect(sample({ ...P, swCut: 0.3 }).pay).toBe(false);
  });
});

describe("missing values (LAS NULL arrives here as null)", () => {
  it("no GR: only total porosity can be calculated and it is not pay", () => {
    const r = calcSample(null, 20, 2.32, 0.2, P);
    expect(r.phit).toBeCloseTo(0.2, 10);
    expect({ ...r, phit: null }).toEqual({
      vsh: null,
      phit: null,
      phie: null,
      sw: null,
      pay: false,
      rock: null,
      gas: false,
    });
  });
  it("no RHOB or no NPHI: Vsh only", () => {
    for (const r of [calcSample(45, 20, null, 0.2, P), calcSample(45, 20, 2.32, null, P)]) {
      expect(r.vsh).toBeCloseTo(0.25, 10);
      expect(r.phie).toBeNull();
      expect(r.sw).toBeNull();
      expect(r.pay).toBe(false);
    }
  });
  it("no RT, or RT of 0: no Sw and not pay", () => {
    for (const rt of [null, 0]) {
      const r = calcSample(45, rt, 2.32, 0.2, P);
      expect(r.phie).toBeCloseTo(0.15, 10);
      expect(r.sw).toBeNull();
      expect(r.pay).toBe(false);
    }
  });
  it("never returns NaN or -999.25", () => {
    const r = calcSample(null, null, null, null, P);
    for (const v of [r.vsh, r.phie, r.sw]) expect(v).toBeNull();
  });
});

describe("rock types and gas flag", () => {
  it("limestone: matrix 2.71 g/cc and NPHI corrected by -0.04", () => {
    // PHID = (2.71 - 2.368) / 1.71 = 0.20; neutron = 0.24 - 0.04 = 0.20
    const r = calcSample(20, 20, 2.368, 0.24, { ...P, rhoMa: 2.71 }, "limestone");
    expect(r.phie).toBeCloseTo(0.2, 10);
    expect(r.rock).toBe("limestone");
  });
  it("dolomite: matrix 2.87 g/cc and NPHI corrected by -0.07", () => {
    // PHID = (2.87 - 2.683) / 1.87 = 0.10; neutron = 0.17 - 0.07 = 0.10
    const r = calcSample(20, 20, 2.683, 0.17, { ...P, rhoMa: 2.87 }, "dolomite");
    expect(r.phie).toBeCloseTo(0.1, 10);
  });
  it("salt: low neutron and light. No porosity, never pay", () => {
    const r = calcSample(15, 5000, 2.04, 0.0, P);
    expect(r).toMatchObject({ rock: "salt", phie: 0, sw: 1, pay: false });
  });
  it("anhydrite: low neutron and dense. No porosity, never pay", () => {
    const r = calcSample(15, 5000, 2.98, 0.0, P);
    expect(r).toMatchObject({ rock: "anhydrite", phie: 0, sw: 1, pay: false });
  });
  it("flags gas when density porosity is more than 0.04 above neutron", () => {
    // PHID = (2.65 - 2.12) / 1.65 = 0.321; NPHI = 0.10
    expect(calcSample(30, 80, 2.12, 0.1, P).gas).toBe(true);
    // PHID 0.20 against NPHI 0.17: only 0.03 apart.
    expect(calcSample(30, 80, 2.32, 0.17, P).gas).toBe(false);
  });
});

// A small well made by hand: 8 samples, 0.5 ft apart, two formations.
function tinyWell(overrides: Partial<Params> = {}): Well {
  const shale = { gr: 110, rt: 4, rhob: 2.52, nphi: 0.33 };
  const pay = { gr: 45, rt: 20, rhob: 2.32, nphi: 0.2 }; // the worked example
  const wet = { gr: 45, rt: 1, rhob: 2.32, nphi: 0.2 };
  const missing = { gr: null, rt: 20, rhob: 2.32, nphi: 0.2 };
  const rows = [shale, pay, pay, missing, pay, wet, pay, shale];
  const column = (k: keyof typeof shale): Num[] => rows.map((r) => r[k]);
  return {
    id: "t",
    name: "TINY",
    fileName: "tiny.las",
    top: 1000,
    base: 1003.5,
    step: 0.5,
    curves: {
      depth: rows.map((_, i) => 1000 + i * 0.5),
      gr: column("gr"),
      kth: null,
      rt: column("rt"),
      rm: null,
      rs: null,
      rhob: column("rhob"),
      nphi: column("nphi"),
      dt: null,
      cali: null,
      bs: null,
    },
    zones: [
      { id: "a", name: "Upper", top: 1000, matrix: "sandstone", vshFrom: "gr", params: { ...P, ...overrides } },
      { id: "b", name: "Lower", top: 1003, matrix: "sandstone", vshFrom: "gr", params: P },
    ],
  };
}

describe("net pay for a whole well", () => {
  const c = computeWell(tinyWell());

  it("net pay = number of pay samples x step", () => {
    // Pay samples are at 1000.5, 1001.0, 1002.0 and 1003.0 -> 4 x 0.5 ft
    expect(c.pay).toEqual([false, true, true, false, true, false, true, false]);
    expect(c.netPay).toBe(2);
  });
  it("a missing value breaks a pay interval and adds no thickness", () => {
    expect(c.intervals.map((p) => [p.top, p.base, p.thickness])).toEqual([
      [1000.5, 1001.5, 1],
      [1002, 1002.5, 0.5],
      [1003, 1003.5, 0.5],
    ]);
  });
  it("names the formation of each interval", () => {
    expect(c.intervals.map((p) => p.zone)).toEqual(["Upper", "Upper", "Lower"]);
  });
  it("averages are over pay samples only", () => {
    expect(c.avgVsh).toBeCloseTo(0.25, 10);
    expect(c.avgPhi).toBeCloseTo(0.15, 10);
    expect(c.avgSw).toBeCloseTo(1 / 3, 10);
  });
  it("gives results for each formation", () => {
    expect(c.zones.map((z) => [z.name, z.top, z.base, z.netPay])).toEqual([
      ["Upper", 1000, 1003, 1.5],
      ["Lower", 1003, 1003.5, 0.5],
    ]);
    for (const z of c.zones) {
      expect(z.avgPhit).toBeCloseTo(0.2, 10);
      expect(z.avgPhi).toBeCloseTo(0.15, 10);
      expect(z.avgSw).toBeCloseTo(1 / 3, 10);
      expect(z.avgVsh).toBeCloseTo(0.25, 10);
    }
    expect(c.zones[0].netPay + c.zones[1].netPay).toBe(c.netPay);
    expect(c.avgPhit).toBeCloseTo(0.2, 10);
  });
  it("a formation with no pay has 0 ft and no averages", () => {
    const tighter = computeWell(tinyWell({ phiCut: 0.16 }));
    expect(tighter.zones[0]).toMatchObject({ netPay: 0, avgPhi: null, avgPhit: null, avgSw: null });
    expect(tighter.zones[1].netPay).toBe(0.5);
  });
  it("changing a cutoff in one formation changes net pay there only", () => {
    const tighter = computeWell(tinyWell({ phiCut: 0.16 }));
    expect(tighter.netPay).toBe(0.5); // only the Lower sample is left
    expect(tighter.intervals.map((p) => p.zone)).toEqual(["Lower"]);
  });
  it("no pay gives 0 ft and no averages", () => {
    const well = tinyWell({ swCut: 0.1 });
    well.zones[1].params = { ...P, swCut: 0.1 };
    const none = computeWell(well);
    expect(none.netPay).toBe(0);
    expect(none.intervals).toEqual([]);
    expect(none.avgPhi).toBeNull();
  });
});

describe("total porosity (PHIT)", () => {
  it("does not depend on shale: PHIT stays 0.20 while PHIE falls", () => {
    for (const gr of [20, 45, 70, 120]) {
      const r = calcSample(gr, 20, 2.32, 0.2, P);
      expect(r.phit).toBeCloseTo(0.2, 10);
      expect(r.phie).toBeCloseTo(0.2 - r.vsh! * P.phitShale, 10);
      expect(r.phie!).toBeLessThanOrEqual(r.phit!);
    }
  });
  it("is limited to 0-0.40", () => {
    expect(calcSample(20, 20, 2.8, -0.02, P).phit).toBe(0);
    expect(calcSample(20, 20, 1.6, 0.6, P).phit).toBe(0.4);
  });
  it("is missing without RHOB or NPHI, and 0 in salt", () => {
    expect(calcSample(45, 20, null, 0.2, P).phit).toBeNull();
    expect(calcSample(45, 20, 2.32, null, P).phit).toBeNull();
    expect(calcSample(15, 5000, 2.04, 0.0, P).phit).toBe(0);
  });
  it("uses the formation's matrix", () => {
    expect(calcSample(60, 20, 2.368, 0.24, { ...P, rhoMa: 2.71 }, "limestone").phit).toBeCloseTo(0.2, 10);
  });
});
