// Reads an unwrapped LAS 2.0 file. Depth is returned in feet.
// The LAS NULL value is always turned into null, never used as a number.

import { parseMatrix, type Matrix } from "./lithology";
import type { Curves, Num, VshSource } from "./well";

export const REQUIRED_CURVES = ["DEPT", "GR", "RT", "RHOB", "NPHI"] as const;
export const OPTIONAL_CURVES = ["KTH", "RM", "RS", "DT", "CALI", "BS"] as const;

// Other common names for the uranium-free gamma ray (KTH) and for the medium
// and shallow resistivity curves.
const ALIASES: Record<string, string> = {
  CGR: "KTH",
  HCGR: "KTH",
  GRKT: "KTH",
  KTHGR: "KTH",
  ILM: "RM",
  LLS: "RM",
  RXO: "RS",
  MSFL: "RS",
  SFLU: "RS",
};

export type ParsedLas = {
  name: string;
  top: number;
  base: number;
  step: number;
  curves: Curves;
  found: string[]; // curve names QuickLook uses, in display order
  formations: { name: string; top: number; matrix: Matrix; vsh?: VshSource }[];
};

export class LasError extends Error {
  constructor(
    public kind: "not-las" | "unsupported" | "missing-curve" | "no-data",
    message: string,
  ) {
    super(message);
  }
}

const FEET_PER_METRE = 3.28084;

// Limits that keep a hostile or broken file from tying up the reader.
export const MAX_LAS_CHARS = 5 * 1024 * 1024; // same as the upload limit
const MAX_HEADER_LINE = 400; // characters; longer header lines are ignored
const MAX_ROWS = 100_000;
const MAX_CURVES = 200;
const MAX_FORMATIONS = 100;

export function parseLas(text: string, fileName: string): ParsedLas {
  let section = "";
  const header: Record<string, { unit: string; data: string }> = {};
  const curveNames: string[] = [];
  const curveUnits: string[] = [];
  const formations: ParsedLas["formations"] = [];
  const rows: number[][] = [];

  if (text.length > MAX_LAS_CHARS) {
    throw new LasError("unsupported", "This file is too large. The limit is 5 MB.");
  }

  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith("#")) continue;
    if (line.startsWith("~")) {
      section = (line[1] ?? "").toUpperCase();
      continue;
    }
    if (section === "A") {
      if (rows.length >= MAX_ROWS) {
        throw new LasError("unsupported", "This file has too many depth steps. The limit is 100,000.");
      }
      rows.push(line.split(/[\s,]+/).map(Number));
      continue;
    }
    // Header lines are matched with patterns that get slow on very long
    // lines, so a very long header line is ignored.
    if (line.length > MAX_HEADER_LINE) continue;
    if (section === "O") {
      // QuickLook convention for formation tops:
      //   FORMATION: name @ depth | MATRIX=limestone | VSH=KTH
      // The matrix and VSH parts are optional. VSH says which gamma ray curve
      // (GR or KTH) the formation uses for shale volume.
      const top =
        /^FORMATION\s*:\s*(.+?)\s*@\s*(-?[\d.]+)(?:\s*\|\s*MATRIX\s*=\s*(\w+))?(?:\s*\|\s*VSH\s*=\s*(\w+))?/i.exec(
          line,
        );
      if (top && formations.length < MAX_FORMATIONS) {
        const source = top[4]?.toUpperCase();
        formations.push({
          name: top[1],
          top: Number(top[2]),
          matrix: parseMatrix(top[3]),
          ...(source === "KTH" ? { vsh: "kth" as const } : source === "GR" ? { vsh: "gr" as const } : {}),
        });
      }
      continue;
    }
    // Header line: MNEM.UNIT  DATA : DESCRIPTION
    const parts = /^([^.\s]+)\s*\.(\S*)\s+(.*?)\s*:/.exec(line);
    if (!parts) continue;
    const mnemonic = parts[1].toUpperCase();
    if (section === "C") {
      if (curveNames.length >= MAX_CURVES) {
        throw new LasError("unsupported", "This file has too many curves. The limit is 200.");
      }
      const name = mnemonic === "DEPTH" ? "DEPT" : mnemonic;
      // An alias is only used if the file does not also have the real name.
      curveNames.push(ALIASES[name] && !curveNames.includes(ALIASES[name]) ? ALIASES[name] : name);
      curveUnits.push(parts[2].toUpperCase());
    } else if (section === "V" || section === "W") {
      header[mnemonic] = { unit: parts[2].toUpperCase(), data: parts[3] };
    }
  }

  if (!header.VERS || curveNames.length === 0) {
    throw new LasError("not-las", "This is not a LAS file.");
  }
  if (!header.VERS.data.startsWith("2")) {
    throw new LasError("unsupported", "Only LAS 2.0 files are supported.");
  }
  if ((header.WRAP?.data ?? "NO").toUpperCase().startsWith("Y")) {
    throw new LasError(
      "unsupported",
      "Wrapped LAS files are not supported. Export the file unwrapped.",
    );
  }

  const missing = REQUIRED_CURVES.filter((name) => !curveNames.includes(name));
  if (missing.length > 0) {
    throw new LasError("missing-curve", `Missing curve: ${missing.join(", ")}.`);
  }

  const depthColumn = curveNames.indexOf("DEPT");
  const nullValue = Number(header.NULL?.data ?? "-999.25");
  const good = rows.filter(
    (r) => r.length >= curveNames.length && Number.isFinite(r[depthColumn]),
  );
  if (good.length < 2) {
    throw new LasError("no-data", "This LAS file has no log data.");
  }
  if (good[0][depthColumn] > good[good.length - 1][depthColumn]) good.reverse();

  const depthUnit = curveUnits[depthColumn] || header.STRT?.unit || "FT";
  const toFeet = depthUnit.startsWith("M") ? FEET_PER_METRE : 1;

  const column = (name: string): Num[] | null => {
    const index = curveNames.indexOf(name);
    if (index < 0) return null;
    return good.map((r) => {
      const v = r[index];
      return !Number.isFinite(v) || Math.abs(v - nullValue) < 1e-6 ? null : v;
    });
  };

  const depth = good.map((r) => r[depthColumn] * toFeet);
  const top = depth[0];
  const base = depth[depth.length - 1];

  return {
    name: header.WELL?.data || fileName.replace(/\.las$/i, ""),
    top,
    base,
    step: (base - top) / (depth.length - 1),
    curves: {
      depth,
      gr: column("GR")!,
      kth: column("KTH"),
      rt: column("RT")!,
      rm: column("RM"),
      rs: column("RS"),
      rhob: column("RHOB")!,
      nphi: column("NPHI")!,
      dt: column("DT"),
      cali: column("CALI"),
      bs: column("BS"),
    },
    found: [...REQUIRED_CURVES, ...OPTIONAL_CURVES].filter((name) =>
      curveNames.includes(name),
    ),
    formations: formations
      .map((f) => ({ ...f, top: f.top * toFeet }))
      .filter((f) => Number.isFinite(f.top) && f.top < base)
      .sort((a, b) => a.top - b.top),
  };
}
