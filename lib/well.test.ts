// Unit tests for formations read back from the database. Run with: npm test
import { describe, expect, it } from "vitest";
import { DEFAULT_PARAMS, sanitizeZones, type Zone } from "./well";

const fallback: Zone[] = [
  { id: "f", name: "Whole well", top: 1000, matrix: "sandstone", vshFrom: "gr", params: DEFAULT_PARAMS },
];
const good = { id: "a", name: "A Sand", top: 1050, matrix: "limestone", params: { ...DEFAULT_PARAMS, rw: 0.08 } };
const clean = (raw: unknown) => sanitizeZones(raw, fallback, 1000, 1300);

describe("formations read back from the database", () => {
  it("keeps the gamma ray curve chosen for Vsh, and uses GR when it is missing or odd", () => {
    const read = (vshFrom: unknown) =>
      sanitizeZones([{ ...good, vshFrom }], fallback, 1000, 1100)[0].vshFrom;
    expect(read("kth")).toBe("kth");
    expect(read("gr")).toBe("gr");
    expect(read(undefined)).toBe("gr");
    expect(read("uranium")).toBe("gr");
  });
  it("keeps valid formations, sorted, with the first one at the top of the log", () => {
    const first = { ...good, id: "b", name: "Cap", top: 1010, matrix: "sandstone" };
    const zones = clean([good, first]);
    expect(zones.map((z) => [z.id, z.top, z.matrix])).toEqual([
      ["b", 1000, "sandstone"],
      ["a", 1050, "limestone"],
    ]);
    expect(zones[1].params.rw).toBe(0.08);
  });
  it("falls back to the file's formations when the saved value is not a list", () => {
    for (const raw of [null, undefined, "x", 5, {}, []]) expect(clean(raw)).toBe(fallback);
  });
  it("drops a formation with a bad or missing value", () => {
    const bad = [
      { ...good, id: "1", top: "1050" },
      { ...good, id: "2", top: Number.NaN },
      { ...good, id: "3", top: 5000 }, // below the base of the log
      { ...good, id: "4", matrix: "granite" },
      { ...good, id: "5", params: { ...DEFAULT_PARAMS, rw: "0.05" } },
      { ...good, id: "6", params: { ...DEFAULT_PARAMS, grShale: 10 } }, // below GR clean
      { ...good, id: "7", params: null },
      { ...good, id: 8 },
      "text",
      null,
    ];
    expect(clean(bad)).toBe(fallback);
    expect(clean([...bad, good]).map((z) => z.id)).toEqual(["a"]);
  });
  it("ignores extra fields and a second formation with the same id", () => {
    const zones = clean([{ ...good, extra: "<script>" }, { ...good, name: "Copy" }]);
    expect(zones).toHaveLength(1);
    expect(Object.keys(zones[0]).sort()).toEqual(["id", "matrix", "name", "params", "top", "vshFrom"]);
  });
});
