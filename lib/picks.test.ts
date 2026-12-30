// Unit tests for the shale picks. Run with: npm test
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { parseLas } from "./las";
import { pickGrShale, pickShale } from "./picks";
import { computeWell } from "./quicklook";
import { DEFAULT_PARAMS, wellFromLas, type Num } from "./well";

const load = (file: string) =>
  wellFromLas(parseLas(readFileSync(`public/samples/${file}`, "utf8"), file), "w", file);

describe("GR shale pick", () => {
  it("picks the middle of the shale readings, not the highest one", () => {
    // 60 sand samples at 30 API, 40 shale samples from 100 to 110, one spike.
    const gr: Num[] = [
      ...Array.from({ length: 60 }, () => 30),
      ...Array.from({ length: 40 }, (_, i) => 100 + (i % 11)),
      250,
    ];
    expect(pickGrShale(gr)).toBe(105);
  });
  it("ignores missing values", () => {
    const gr: Num[] = [null, ...Array.from({ length: 30 }, () => 25), null, ...Array.from({ length: 30 }, () => 90)];
    expect(pickGrShale(gr)).toBe(90);
  });
  it("gives no pick when the log has no clear shale and sand", () => {
    expect(pickGrShale(Array.from({ length: 100 }, (_, i) => 30 + (i % 10)))).toBeNull(); // all sand
    expect(pickGrShale(Array.from({ length: 100 }, (_, i) => 100 + (i % 10)))).toBeNull(); // all shale
    expect(pickGrShale([20, 120])).toBeNull(); // too few samples
  });
});

describe("picks on the synthetic wells", () => {
  it("FALCON-1: picked when the file is loaded, close to the shale readings", () => {
    const well = load("falcon-1-clear-pay.las");
    const p = well.zones[0].params;
    expect(p.grShale).toBeGreaterThan(95);
    expect(p.grShale).toBeLessThan(115);
    expect(p.phitShale).toBeGreaterThan(0.15);
    expect(p.phitShale).toBeLessThan(0.25);
    expect(p.grClean).toBe(DEFAULT_PARAMS.grClean); // GR clean is not picked
  });
  it("FALCON-1: effective porosity in the shale is close to zero", () => {
    const well = load("falcon-1-clear-pay.las");
    const c = computeWell(well);
    const shale = c.vsh.map((v, i) => (v !== null && v >= 0.9 ? i : -1)).filter((i) => i >= 0);
    expect(shale.length).toBeGreaterThan(100);
    const mean = shale.reduce((s, i) => s + c.phie[i]!, 0) / shale.length;
    expect(mean).toBeLessThan(0.01);
    // Total porosity is still read in the shale.
    expect(shale.reduce((s, i) => s + c.phit[i]!, 0) / shale.length).toBeGreaterThan(0.15);
  });
  it("picking again gives the same values", () => {
    const well = load("falcon-4-two-formations.las");
    well.zones.forEach((zone, i) => {
      const again = pickShale(well, i);
      expect({ ...zone.params, ...again }).toEqual(zone.params);
    });
  });
  it("a pick never puts GR shale at or below GR clean", () => {
    for (const file of ["falcon-2-water.las", "falcon-3-shale.las", "falcon-6-carbonate-evaporite.las", "falcon-7-sand-over-limestone.las"]) {
      for (const zone of load(file).zones) {
        expect(zone.params.grShale).toBeGreaterThanOrEqual(zone.params.grClean + 10);
        expect(zone.params.phitShale).toBeGreaterThanOrEqual(0);
        expect(zone.params.phitShale).toBeLessThanOrEqual(0.4);
      }
    }
  });
});
