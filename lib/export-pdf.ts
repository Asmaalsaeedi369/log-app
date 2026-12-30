// Builds a PDF report: a summary page, then the whole log (formations, GR,
// lithology, Vsh, PHIE and Sw) at a fixed depth scale over as many pages as
// it needs. The PDF is drawn with lines and shapes, so it stays sharp.

import { jsPDF } from "jspdf";
import { FLUID, MATRIX, PAY_COLOR, PORE_COLOR, ROCK, ROCK_LIST, SHALE_COLOR } from "./lithology";
import type { Computed } from "./quicklook";
import { fmt, PARAM_META, type Num, type Well } from "./well";

const PAGE_W = 595; // A4 in points
const PAGE_H = 842;
const MARGIN = 36;
const HEADER_H = 34;
const BODY_TOP = MARGIN + 26 + HEADER_H;
const BODY_H = PAGE_H - MARGIN - 14 - BODY_TOP;
// Depth scale: at most 2.5 pt/ft. A log is squeezed onto fewer pages as long
// as it stays at 1.8 pt/ft or more, so a 300 ft well fits on one page.
const MAX_PT_PER_FT = 2.5;
const MIN_PT_PER_FT = 1.8;

const COLOR = {
  ink: "#0f172a",
  grey: "#64748b",
  grid: "#e2e8f0",
  gridDark: "#94a3b8",
  accent: "#12325e",
  pay: "#99f6e4",
  gr: "#15803d",
  vsh: "#57534e",
  phie: "#0369a1",
  sw: "#1d4ed8",
  shale: "#9ca3af",
  sand: "#fde047",
  pore: "#7dd3fc",
};

type TrackKey = "depth" | "fm" | "gr" | "lith" | "vsh" | "phie" | "sw";

const TRACKS: { key: TrackKey; width: number; name: string; left: string; unit: string; right: string }[] = [
  { key: "depth", width: 40, name: "Depth", left: "", unit: "ft", right: "" },
  { key: "fm", width: 73, name: "Formation", left: "", unit: "", right: "" },
  { key: "gr", width: 80, name: "GR", left: "0", unit: "API", right: "150" },
  { key: "lith", width: 90, name: "Lithology", left: "0", unit: "v/v", right: "1" },
  { key: "vsh", width: 80, name: "Vsh", left: "0", unit: "v/v", right: "1" },
  { key: "phie", width: 80, name: "PHIT / PHIE", left: "0.5", unit: "v/v", right: "0" },
  { key: "sw", width: 80, name: "Sw", left: "1", unit: "v/v", right: "0" },
];

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));

type Point = [number, number];

function polyline(doc: jsPDF, points: Point[]) {
  if (points.length < 2) return;
  const deltas = points.slice(1).map((p, k) => [p[0] - points[k][0], p[1] - points[k][1]]);
  doc.lines(deltas, points[0][0], points[0][1], [1, 1], "S", false);
}

function polygon(doc: jsPDF, points: Point[], color: string) {
  if (points.length < 3) return;
  const deltas = points.slice(1).map((p, k) => [p[0] - points[k][0], p[1] - points[k][1]]);
  doc.setFillColor(color);
  doc.lines(deltas, points[0][0], points[0][1], [1, 1], "F", true);
}

export function buildPdf(well: Well, computed: Computed): jsPDF {
  const doc = new jsPDF({ unit: "pt", format: "a4" });
  const c = well.curves;
  const width = PAGE_W - 2 * MARGIN;

  const text = (
    value: string,
    x: number,
    y: number,
    size: number,
    options: { bold?: boolean; color?: string; align?: "left" | "center" | "right" } = {},
  ) => {
    doc.setFont("helvetica", options.bold ? "bold" : "normal");
    doc.setFontSize(size);
    doc.setTextColor(options.color ?? COLOR.ink);
    doc.text(value, x, y, { align: options.align ?? "left" });
  };

  const footer = (page: number) => {
    text(
      `QuickLook quick-look results. Check before use.   Page ${page}`,
      PAGE_W / 2,
      PAGE_H - 20,
      8,
      { color: COLOR.grey, align: "center" },
    );
  };

  // ---------- Page 1: summary ----------
  text("QuickLook", MARGIN, MARGIN + 10, 12, { bold: true, color: COLOR.accent });
  text(well.name, MARGIN, MARGIN + 34, 22, { bold: true });
  text(
    `${fmt(well.top, 0)}-${fmt(well.base, 0)} ft   |   ${well.fileName}   |   step ${fmt(well.step, 2)} ft`,
    MARGIN,
    MARGIN + 52,
    10,
    { color: COLOR.grey },
  );

  const cards: [string, string, string][] = [
    ["Net pay", fmt(computed.netPay, 1), "ft"],
    ["Average porosity", fmt(computed.avgPhi, 2), "v/v"],
    ["Average Sw", fmt(computed.avgSw, 2), "v/v"],
    ["Average Vsh", fmt(computed.avgVsh, 2), "v/v"],
  ];
  const cardW = (width - 3 * 10) / 4;
  cards.forEach(([label, value, unit], i) => {
    const x = MARGIN + i * (cardW + 10);
    const y = MARGIN + 70;
    doc.setDrawColor(COLOR.gridDark);
    doc.setLineWidth(0.8);
    doc.rect(x, y, cardW, 54, "S");
    text(label, x + 8, y + 16, 9, { color: COLOR.grey });
    text(value === "—" ? "-" : value, x + 8, y + 42, 20, { bold: true });
    text(unit, x + cardW - 8, y + 42, 9, { color: COLOR.grey, align: "right" });
  });
  text("Averages are over pay samples only.", MARGIN, MARGIN + 140, 8, { color: COLOR.grey });

  // Parameters, one row per formation.
  let y = MARGIN + 170;
  text("Parameters by formation", MARGIN, y, 12, { bold: true });
  y += 16;
  const paramLabels: Record<string, string> = {
    grClean: "GRcl",
    grShale: "GRsh",
    phitShale: "PHITsh",
    rhoMa: "RHOma",
    rhoFl: "RHOfl",
    a: "a",
    m: "m",
    n: "n",
    rw: "Rw",
    vshCut: "Vsh<=",
    phiCut: "PHIE>=",
    swCut: "Sw<=",
  };
  const order = ["grClean", "grShale", "phitShale", "rhoMa", "rhoFl", "a", "m", "n", "rw", "vshCut", "phiCut", "swCut"] as const;
  const nameW = 110;
  const topW = 44;
  const colW = (width - nameW - topW) / order.length;
  text("Formation", MARGIN, y, 8, { bold: true });
  text("Top ft", MARGIN + nameW + topW - 4, y, 8, { bold: true, align: "right" });
  order.forEach((key, i) =>
    text(paramLabels[key], MARGIN + nameW + topW + (i + 1) * colW - 2, y, 8, { bold: true, align: "right" }),
  );
  doc.setDrawColor(COLOR.ink);
  doc.setLineWidth(0.8);
  doc.line(MARGIN, y + 4, MARGIN + width, y + 4);
  y += 16;
  for (const zone of well.zones) {
    text(`${zone.name.slice(0, 15)} [${MATRIX[zone.matrix].label.slice(0, 4)}]`, MARGIN, y, 8);
    text(fmt(zone.top, 1), MARGIN + nameW + topW - 4, y, 8, { align: "right" });
    order.forEach((key, i) => {
      const decimals = PARAM_META.find((p) => p.key === key)!.decimals;
      text(zone.params[key].toFixed(decimals), MARGIN + nameW + topW + (i + 1) * colW - 2, y, 8, { align: "right" });
    });
    y += 13;
  }

  // Pay intervals.
  y += 14;
  text("Pay intervals", MARGIN, y, 12, { bold: true });
  y += 16;
  if (computed.intervals.length === 0) {
    text("No pay found with these cutoffs.", MARGIN, y, 9);
  } else {
    const cols = [0, 140, 200, 260, 330, 375, 420, 460, 505];
    ["Formation", "Top ft", "Base ft", "Thickness ft", "PHIT", "PHIE", "Sw", "Vsh", "Fluid"].forEach((h, i) =>
      text(h, MARGIN + cols[i], y, 8, { bold: true }),
    );
    doc.line(MARGIN, y + 4, MARGIN + width, y + 4);
    y += 16;
    const maxRows = Math.floor((PAGE_H - MARGIN - 30 - y) / 13) - 1;
    computed.intervals.slice(0, maxRows).forEach((p) => {
      const row = [p.zone.slice(0, 26), fmt(p.top, 1), fmt(p.base, 1), fmt(p.thickness, 1), fmt(p.phit, 2), fmt(p.phi, 2), fmt(p.sw, 2), fmt(p.vsh, 2), p.fluid];
      row.forEach((value, i) => text(value, MARGIN + cols[i], y, 8));
      y += 13;
    });
    if (computed.intervals.length > maxRows) {
      text(`... and ${computed.intervals.length - maxRows} more intervals (see the LAS export).`, MARGIN, y, 8, { color: COLOR.grey });
    }
  }
  footer(1);

  // ---------- Log pages ----------
  // Track x positions.
  const xOf = {} as Record<TrackKey, { x0: number; x1: number }>;
  let cursor = MARGIN;
  for (const t of TRACKS) {
    xOf[t.key] = { x0: cursor, x1: cursor + t.width };
    cursor += t.width;
  }
  const right = cursor;
  const at = (key: TrackKey, frac: number) => xOf[key].x0 + clamp01(frac) * (xOf[key].x1 - xOf[key].x0);

  const zoneBase = (i: number) => (i + 1 < well.zones.length ? well.zones[i + 1].top : well.base);

  const range = well.base - well.top;
  const logPages = Math.max(1, Math.ceil((range * MIN_PT_PER_FT) / BODY_H));
  const ftPerPage = range / logPages;
  const PT_PER_FT = Math.min(MAX_PT_PER_FT, BODY_H / ftPerPage);

  let page = 1;
  for (let k = 0; k < logPages; k++) {
    const from = well.top + k * ftPerPage;
    const to = k === logPages - 1 ? well.base : from + ftPerPage;
    doc.addPage();
    page++;
    const yOf = (depth: number) => BODY_TOP + (depth - from) * PT_PER_FT;
    const bottom = yOf(to);

    text(`${well.name}   ${fmt(from, 0)}-${fmt(to, 0)} ft`, MARGIN, MARGIN + 12, 12, { bold: true });
    // Colour key, right-aligned on the title line.
    const keyItems: [string, string][] = [
      [PAY_COLOR, "Pay"],
      [SHALE_COLOR, "Shale"],
      ...ROCK_LIST.map((r): [string, string] => [ROCK[r].color, ROCK[r].label.slice(0, 4)]),
      [FLUID.gas.color, "Gas"],
      [FLUID.oil.color, "Oil"],
      [FLUID.water.color, "Wtr"],
    ];
    keyItems.forEach(([color, label], n) => {
      const x = right - (keyItems.length - n) * 36;
      doc.setFillColor(color);
      doc.setDrawColor(COLOR.grey);
      doc.setLineWidth(0.4);
      doc.rect(x, MARGIN + 6, 7, 7, "FD");
      text(label, x + 9, MARGIN + 12, 7);
    });

    // Sample range on this page.
    let i0 = 0;
    while (i0 < c.depth.length && c.depth[i0] < from - 1e-6) i0++;
    let i1 = i0;
    while (i1 + 1 < c.depth.length && c.depth[i1 + 1] <= to + 1e-6) i1++;

    // Pay shading behind the curve tracks.
    doc.setFillColor(PAY_COLOR);
    for (const p of computed.intervals) {
      const a = Math.max(p.top, from);
      const b = Math.min(p.base, to);
      if (b <= a) continue;
      for (const key of ["gr", "vsh", "phie", "sw"] as const) {
        doc.rect(xOf[key].x0, yOf(a), xOf[key].x1 - xOf[key].x0, yOf(b) - yOf(a), "F");
      }
    }

    // Lithology: shale, then sand, then porosity, left to right.
    const band = (left: (i: number) => Num, rightEdge: (i: number) => Num, color: string) => {
      let start = -1;
      const flush = (end: number) => {
        if (start >= 0 && end > start) {
          const pts: Point[] = [];
          for (let i = start; i <= end; i++) pts.push([at("lith", left(i)!), yOf(c.depth[i])]);
          for (let i = end; i >= start; i--) pts.push([at("lith", rightEdge(i)!), yOf(c.depth[i])]);
          polygon(doc, pts, color);
        }
        start = -1;
      };
      for (let i = i0; i <= i1; i++) {
        if (left(i) === null || rightEdge(i) === null) flush(i - 1);
        else if (start < 0) start = i;
      }
      flush(i1);
    };
    const vshAt = (i: number) => computed.vsh[i];
    const sandEnd = (i: number) => {
      const v = computed.vsh[i];
      return v === null ? null : Math.max(v, 1 - (computed.phie[i] ?? 0));
    };
    band((i) => (computed.vsh[i] === null ? null : 0), vshAt, SHALE_COLOR);
    for (const rock of ROCK_LIST) {
      const here = (edge: (i: number) => Num) => (i: number) =>
        computed.rock[i] === rock ? edge(i) : null;
      if (rock === "salt" || rock === "anhydrite") {
        band(here(() => 0), here(() => 1), ROCK[rock].color);
      } else {
        band(here(vshAt), here(sandEnd), ROCK[rock].color);
      }
    }
    // Pore space: hydrocarbon (gas or oil) next to the rock, then water.
    const hcEnd = (i: number) => {
      const x = sandEnd(i);
      if (x === null) return null;
      return Math.min(1, x + (computed.phie[i] ?? 0) * (1 - (computed.sw[i] ?? 1)));
    };
    const when = (test: (i: number) => boolean, edge: (i: number) => Num) => (i: number) =>
      test(i) ? edge(i) : null;
    const known = (i: number) => computed.sw[i] !== null;
    const one = (i: number) => (computed.vsh[i] === null ? null : 1);
    band(when((i) => !known(i), sandEnd), when((i) => !known(i), one), PORE_COLOR);
    band(when(known, hcEnd), when(known, one), FLUID.water.color);
    for (const gas of [false, true]) {
      const here = (i: number) => known(i) && computed.gas[i] === gas;
      band(when(here, sandEnd), when(here, hcEnd), gas ? FLUID.gas.color : FLUID.oil.color);
    }

    // Depth grid and labels.
    for (let d = Math.ceil(from / 10) * 10; d <= to + 1e-6; d += 10) {
      const major = d % 50 === 0;
      doc.setDrawColor(major ? COLOR.gridDark : COLOR.grid);
      doc.setLineWidth(major ? 0.6 : 0.4);
      doc.line(xOf.fm.x1, yOf(d), right, yOf(d));
      if (major) {
        const labelY = Math.min(bottom - 2, Math.max(BODY_TOP + 7, yOf(d) + 2.5));
        text(String(d), xOf.depth.x1 - 4, labelY, 8, { align: "right" });
      }
    }

    // Curves.
    const curve = (key: TrackKey, values: Num[], scale: (v: number) => number, color: string) => {
      doc.setDrawColor(color);
      doc.setLineWidth(0.9);
      let points: Point[] = [];
      for (let i = i0; i <= i1; i++) {
        const v = values[i];
        if (v === null) {
          polyline(doc, points);
          points = [];
        } else {
          points.push([at(key, scale(v)), yOf(c.depth[i])]);
        }
      }
      polyline(doc, points);
    };
    curve("gr", c.gr, (v) => v / 150, COLOR.gr);
    if (c.kth) curve("gr", c.kth, (v) => v / 150, "#6d28d9");
    curve("vsh", computed.vsh, (v) => v, COLOR.vsh);
    curve("phie", computed.phit, (v) => (0.5 - v) / 0.5, "#be185d");
    curve("phie", computed.phie, (v) => (0.5 - v) / 0.5, COLOR.phie);
    curve("sw", computed.sw, (v) => 1 - v, COLOR.sw);

    // Formations: names, tops and cutoff lines.
    well.zones.forEach((zone, i) => {
      const a = Math.max(zone.top, from);
      const b = Math.min(zoneBase(i), to);
      if (b <= a) return;
      if (i % 2 === 1) {
        doc.setFillColor("#f1f5f9");
        doc.rect(xOf.fm.x0, yOf(a), xOf.fm.x1 - xOf.fm.x0, yOf(b) - yOf(a), "F");
      }
      if (yOf(b) - yOf(a) > 12) {
        const lines = doc.splitTextToSize(zone.name, xOf.fm.x1 - xOf.fm.x0 - 6) as string[];
        doc.setFont("helvetica", "bold");
        doc.setFontSize(8);
        doc.setTextColor(COLOR.ink);
        const fit = Math.max(1, Math.floor((yOf(b) - yOf(a) - 4) / 9));
        doc.text(lines.slice(0, fit), xOf.fm.x0 + 3, yOf(a) + 10);
      }
      if (zone.top > from && zone.top <= to && i > 0) {
        doc.setDrawColor(COLOR.ink);
        doc.setLineWidth(1);
        doc.line(xOf.fm.x0, yOf(zone.top), right, yOf(zone.top));
      }
      doc.setDrawColor(COLOR.accent);
      doc.setLineWidth(0.8);
      doc.setLineDashPattern([3, 2], 0);
      const cuts: [TrackKey, number][] = [
        ["gr", zone.params.grClean / 150],
        ["gr", zone.params.grShale / 150],
        ["lith", zone.params.vshCut],
        ["vsh", zone.params.vshCut],
        ["phie", (0.5 - zone.params.phiCut) / 0.5],
        ["sw", 1 - zone.params.swCut],
      ];
      for (const [key, frac] of cuts) doc.line(at(key, frac), yOf(a), at(key, frac), yOf(b));
      doc.setLineDashPattern([], 0);
    });

    // Track frames and headers.
    doc.setDrawColor(COLOR.ink);
    doc.setLineWidth(0.8);
    for (const t of TRACKS) {
      const { x0, x1 } = xOf[t.key];
      doc.rect(x0, BODY_TOP - HEADER_H, x1 - x0, HEADER_H, "S");
      doc.rect(x0, BODY_TOP, x1 - x0, bottom - BODY_TOP, "S");
      text(t.name, (x0 + x1) / 2, BODY_TOP - HEADER_H + 13, 9, { bold: true, align: "center" });
      text(t.unit, (x0 + x1) / 2, BODY_TOP - 6, 7, { color: COLOR.grey, align: "center" });
      if (t.left) text(t.left, x0 + 3, BODY_TOP - 6, 7);
      if (t.right) text(t.right, x1 - 3, BODY_TOP - 6, 7, { align: "right" });
    }

    footer(page);
  }

  return doc;
}
