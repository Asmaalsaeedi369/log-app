// Unit tests for the LAS 2.0 reader. Run with: npm test
import { describe, expect, it } from "vitest";
import { LasError, parseLas } from "./las";

// Builds a small LAS file. Each option replaces one part of a good file.
function las({
  version = "2.0",
  wrap = "NO",
  depthUnit = "FT",
  curves = ["GR  .GAPI", "RT  .OHMM", "RHOB.G/C3", "NPHI.V/V"],
  other = [] as string[],
  data = [
    "1000.0  45.0  20.0  2.32  0.20",
    "1000.5  -999.25  20.0  2.32  0.20",
    "1001.0  110.0  4.0  -999.25  0.33",
  ],
} = {}): string {
  return [
    "~Version Information",
    ` VERS.   ${version} : CWLS LOG ASCII STANDARD`,
    ` WRAP.   ${wrap} : ONE LINE PER DEPTH STEP`,
    "~Well Information",
    ` STRT.${depthUnit}  1000.0 : START DEPTH`,
    " NULL.   -999.25 : NULL VALUE",
    " WELL.   TEST-1 : WELL",
    "~Curve Information",
    ` DEPT.${depthUnit}   : Depth`,
    ...curves.map((c) => ` ${c}   : curve`),
    "~Other Information",
    ...other,
    "~ASCII Log Data",
    ...data,
  ].join("\n");
}

function errorKind(text: string): string {
  try {
    parseLas(text, "x.las");
  } catch (e) {
    if (e instanceof LasError) return e.kind;
    throw e;
  }
  return "no error";
}

describe("reading a good file", () => {
  const p = parseLas(las(), "test.las");

  it("reads the well name, depth range and step", () => {
    expect(p.name).toBe("TEST-1");
    expect([p.top, p.base, p.step]).toEqual([1000, 1001, 0.5]);
  });
  it("reads the curves", () => {
    expect(p.curves.depth).toEqual([1000, 1000.5, 1001]);
    expect(p.curves.rt).toEqual([20, 20, 4]);
    expect(p.curves.nphi).toEqual([0.2, 0.2, 0.33]);
  });
  it("turns the NULL value into a missing value, not a number", () => {
    expect(p.curves.gr).toEqual([45, null, 110]);
    expect(p.curves.rhob).toEqual([2.32, 2.32, null]);
  });
  it("optional curves that are not in the file are null", () => {
    expect([p.curves.dt, p.curves.cali, p.curves.bs, p.curves.rm, p.curves.rs]).toEqual([
      null,
      null,
      null,
      null,
      null,
    ]);
    expect(p.found).toEqual(["DEPT", "GR", "RT", "RHOB", "NPHI"]);
  });
  it("uses the file name when there is no well name", () => {
    const noName = las().replace(" WELL.   TEST-1 : WELL\n", "");
    expect(parseLas(noName, "my-well.las").name).toBe("my-well");
  });
  it("respects a different NULL value", () => {
    const text = las({ data: ["1000.0 -9999 20 2.32 0.2", "1000.5 45 20 2.32 0.2"] }).replace(
      "-999.25 : NULL",
      "-9999 : NULL",
    );
    expect(parseLas(text, "x.las").curves.gr).toEqual([null, 45]);
  });
});

describe("depth handling", () => {
  it("converts metres to feet", () => {
    const p = parseLas(las({ depthUnit: "M" }), "x.las");
    expect(p.top).toBeCloseTo(3280.84, 6);
    expect(p.step).toBeCloseTo(0.5 * 3.28084, 6);
  });
  it("puts a bottom-up file in top-down order", () => {
    const p = parseLas(
      las({ data: ["1001.0 110 4 2.5 0.33", "1000.5 60 9 2.4 0.25", "1000.0 45 20 2.32 0.2"] }),
      "x.las",
    );
    expect(p.curves.depth).toEqual([1000, 1000.5, 1001]);
    expect(p.curves.gr).toEqual([45, 60, 110]);
  });
});

describe("optional curves and other names", () => {
  it("reads DT, CALI, BS, RM and RS when present", () => {
    const p = parseLas(
      las({
        curves: ["GR.GAPI", "RT.OHMM", "RM.OHMM", "RS.OHMM", "RHOB.G/C3", "NPHI.V/V", "DT.US/F", "CALI.IN", "BS.IN"],
        data: ["1000.0 45 20 14 9 2.32 0.2 85 8.4 8.5", "1000.5 45 20 14 9 2.32 0.2 86 8.4 8.5"],
      }),
      "x.las",
    );
    expect(p.curves.rm).toEqual([14, 14]);
    expect(p.curves.rs).toEqual([9, 9]);
    expect(p.curves.dt).toEqual([85, 86]);
    expect(p.curves.cali).toEqual([8.4, 8.4]);
    expect(p.curves.bs).toEqual([8.5, 8.5]);
  });
  it("accepts ILM as medium and MSFL as shallow resistivity", () => {
    const p = parseLas(
      las({
        curves: ["GR.GAPI", "RT.OHMM", "ILM.OHMM", "MSFL.OHMM", "RHOB.G/C3", "NPHI.V/V"],
        data: ["1000.0 45 20 14 9 2.32 0.2", "1000.5 45 20 15 8 2.32 0.2"],
      }),
      "x.las",
    );
    expect(p.curves.rm).toEqual([14, 15]);
    expect(p.curves.rs).toEqual([9, 8]);
  });
  it("reads KTH, also under the name CGR, and has none when the file has none", () => {
    for (const name of ["KTH", "CGR", "HCGR"]) {
      const p = parseLas(
        las({
          curves: ["GR.GAPI", `${name}.GAPI`, "RT.OHMM", "RHOB.G/C3", "NPHI.V/V"],
          data: ["1000.0 110 30 20 2.32 0.2", "1000.5 112 -999.25 20 2.32 0.2"],
        }),
        "x.las",
      );
      expect(p.curves.kth).toEqual([30, null]);
      expect(p.curves.gr).toEqual([110, 112]);
      expect(p.found).toContain("KTH");
    }
    expect(parseLas(las(), "x.las").curves.kth).toBeNull();
  });
  it("accepts DEPTH as the depth curve name", () => {
    const text = las().replace(" DEPT.FT   : Depth", " DEPTH.FT   : Depth");
    expect(parseLas(text, "x.las").curves.depth).toEqual([1000, 1000.5, 1001]);
  });
});

describe("formation tops", () => {
  it("reads the gamma ray curve chosen for Vsh", () => {
    const p = parseLas(
      las({
        other: [
          " FORMATION: A @ 1000.0 | MATRIX=sandstone | VSH=KTH",
          " FORMATION: B @ 1000.5 | MATRIX=limestone | VSH=GR",
        ],
      }),
      "x.las",
    );
    expect(p.formations.map((f) => f.vsh)).toEqual(["kth", "gr"]);
  });
  it("reads tops and the optional matrix, sorted by depth", () => {
    const p = parseLas(
      las({
        other: [
          " FORMATION: Reef @ 1000.5 | MATRIX=limestone",
          " FORMATION: Cap Shale @ 1000.0",
          " FORMATION: Too Deep @ 2000.0",
        ],
      }),
      "x.las",
    );
    expect(p.formations).toEqual([
      { name: "Cap Shale", top: 1000, matrix: "sandstone" },
      { name: "Reef", top: 1000.5, matrix: "limestone" },
    ]);
  });
});

describe("limits on hostile or broken files", () => {
  it("ignores a very long header line quickly", () => {
    const long = ` FORMATION: ${" ".repeat(200_000)}x`;
    const started = Date.now();
    const p = parseLas(las({ other: [long, " FORMATION: Real @ 1000.5"] }), "x.las");
    expect(Date.now() - started).toBeLessThan(1000);
    expect(p.formations.map((f) => f.name)).toEqual(["Real"]);
  });
  it("ignores a very long curve line quickly", () => {
    const started = Date.now();
    const text = las().replace("~Other Information", ` ${"A".repeat(50)}${" ".repeat(200_000)}x\n~Other Information`);
    expect(parseLas(text, "x.las").curves.gr.length).toBe(3);
    expect(Date.now() - started).toBeLessThan(1000);
  });
  it("rejects a file over 5 MB", () => {
    expect(errorKind(las() + "\n#" + "x".repeat(5 * 1024 * 1024))).toBe("unsupported");
  });
  it("rejects a file with too many depth steps", () => {
    const data = Array.from({ length: 100_001 }, (_, i) => `${1000 + i} 45 20 2.32 0.2`);
    expect(errorKind(las({ data }))).toBe("unsupported");
  });
  it("keeps at most 100 formations", () => {
    const other = Array.from({ length: 150 }, (_, i) => ` FORMATION: F${i} @ 1000.${String(i).padStart(3, "0")}`);
    expect(parseLas(las({ other }), "x.las").formations.length).toBeLessThanOrEqual(100);
  });
});

describe("files that must be rejected with a clear message", () => {
  it("text that is not LAS", () => {
    expect(errorKind("hello, this is not a well log")).toBe("not-las");
    expect(errorKind("")).toBe("not-las");
  });
  it("LAS 3.0", () => expect(errorKind(las({ version: "3.0" }))).toBe("unsupported"));
  it("wrapped LAS", () => expect(errorKind(las({ wrap: "YES" }))).toBe("unsupported"));
  it("a missing required curve, named in the message", () => {
    const text = las({ curves: ["GR.GAPI", "RT.OHMM", "RHOB.G/C3"], data: ["1000 45 20 2.32", "1000.5 45 20 2.32"] });
    expect(errorKind(text)).toBe("missing-curve");
    expect(() => parseLas(text, "x.las")).toThrow("Missing curve: NPHI.");
  });
  it("no data rows", () => expect(errorKind(las({ data: [] }))).toBe("no-data"));
});
