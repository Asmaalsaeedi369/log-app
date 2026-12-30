// Checks the synthetic wells in public/samples from file to result.
// The wells are made by: npm run make-wells
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { buildLas } from "./export-las";
import { LasError, parseLas } from "./las";
import { computeWell } from "./quicklook";
import { wellFromLas } from "./well";

const read = (file: string) => readFileSync(`public/samples/${file}`, "utf8");
const load = (file: string) => wellFromLas(parseLas(read(file), file), "w", file);
const results = (file: string) => computeWell(load(file));

describe("the three main synthetic wells", () => {
  it("FALCON-1 (clear pay) shows pay in both sands", () => {
    const c = results("falcon-1-clear-pay.las");
    expect(c.netPay).toBe(50);
    expect(c.intervals.map((p) => [p.zone, p.top, p.base])).toEqual([
      ["A Sand", 5080, 5110],
      ["B Sand", 5180, 5200],
    ]);
    expect(c.avgSw!).toBeLessThan(0.3);
  });
  it("FALCON-2 (water-bearing) shows no pay", () => {
    const c = results("falcon-2-water.las");
    expect(c.netPay).toBe(0);
    expect(c.intervals).toEqual([]);
  });
  it("FALCON-3 (mostly shale) shows no pay", () => {
    expect(results("falcon-3-shale.las").netPay).toBe(0);
  });
});

describe("the other synthetic wells", () => {
  it("FALCON-4: the hot sand is pay only with its own GR clean and GR shale", () => {
    const well = load("falcon-4-two-formations.las");
    const before = computeWell(well).netPay;
    const hot = well.zones.findIndex((z) => z.name.includes("Hot"));
    expect(hot).toBeGreaterThanOrEqual(0);
    well.zones[hot].params = { ...well.zones[hot].params, grClean: 60, grShale: 150 };
    expect(computeWell(well).netPay).toBeGreaterThan(before);
  });
  it("FALCON-5: NULL gaps are missing values and are never pay", () => {
    const well = load("falcon-5-nulls-washout.las");
    const c = computeWell(well);
    const gaps = well.curves.gr.filter((v) => v === null).length;
    expect(gaps).toBeGreaterThan(0);
    well.curves.gr.forEach((v, i) => {
      if (v === null) expect(c.pay[i]).toBe(false);
    });
    for (const list of [c.vsh, c.phie, c.sw]) {
      for (const v of list) expect(v === null || Number.isFinite(v)).toBe(true);
    }
    expect(c.netPay).toBeGreaterThan(0);
  });
  it("FALCON-6: salt and anhydrite are found and are not pay", () => {
    const c = results("falcon-6-carbonate-evaporite.las");
    const feet = (rock: string) => c.rock.filter((r) => r === rock).length * 0.5;
    expect(feet("salt")).toBeGreaterThan(30);
    expect(feet("anhydrite")).toBeGreaterThan(20);
    expect(c.rock.some((r, i) => (r === "salt" || r === "anhydrite") && c.pay[i])).toBe(false);
    expect(c.intervals.map((p) => p.zone)).toEqual(["Dolomite Reservoir", "Limestone Reservoir"]);
  });
  it("FALCON-8: gas over oil over water", () => {
    const c = results("falcon-8-gas-oil-water.las");
    expect(c.intervals.map((p) => [p.top, p.base, p.fluid])).toEqual([
      [6050, 6085, "Gas"],
      [6085, 6130, "Oil"],
    ]);
  });
});

describe("the bad test files", () => {
  const kind = (file: string) => {
    try {
      parseLas(read(file), file);
    } catch (e) {
      if (e instanceof LasError) return e.kind;
      throw e;
    }
    return "no error";
  };
  it("missing NPHI", () => expect(kind("test-missing-nphi.las")).toBe("missing-curve"));
  it("wrapped", () => expect(kind("test-wrapped.las")).toBe("unsupported"));
  it("not really LAS", () => expect(kind("test-not-really-las.las")).toBe("not-las"));
});

describe("LAS export", () => {
  it("can be read back with the same curves, tops and matrix", () => {
    const well = load("falcon-6-carbonate-evaporite.las");
    const back = parseLas(buildLas(well, computeWell(well)), "export.las");
    expect(back.curves.depth).toEqual(well.curves.depth);
    expect(back.curves.gr.length).toBe(well.curves.gr.length);
    expect(back.formations.map((f) => [f.name, f.matrix])).toEqual(
      well.zones.map((z) => [z.name, z.matrix]),
    );
    // The exported file gives the same answer when loaded again.
    expect(computeWell(wellFromLas(back, "b", "export.las")).netPay).toBe(
      computeWell(well).netPay,
    );
  });
});
