"use client";

import {
  useMemo,
  type KeyboardEvent,
  type MouseEvent,
  type PointerEvent,
  type ReactNode,
} from "react";
import { FLUID, PORE_COLOR, ROCK, ROCK_LIST, SHALE_COLOR } from "@/lib/lithology";
import type { Computed } from "@/lib/quicklook";
import {
  fromFrac,
  scaleText,
  SCALE_META,
  toFrac,
  type ScaleKey,
  type Scales,
} from "@/lib/scales";
import type { Num, Params, Well, Zone } from "@/lib/well";

const PX_PER_FT = 3;

// "full" shows every track. "interpretation" shows only the calculated ones.
type Mode = "full" | "interpretation";
const LAYOUT: Record<Mode, { columns: string; minWidth: number }> = {
  // Depth, formation, then 9 tracks. On a phone the log scrolls sideways.
  full: { columns: "44px 80px repeat(9, minmax(96px, 1fr))", minWidth: 44 + 80 + 9 * 96 },
  // Depth, formation names, then lithology, Vsh, porosity and Sw.
  interpretation: {
    columns: "40px 56px repeat(4, minmax(60px, 1fr))",
    minWidth: 40 + 56 + 4 * 60,
  },
};

// Printed-log colours.
const COLOR = {
  cali: "#0f172a",
  bs: "#0f172a",
  gr: "#15803d",
  kth: "#6d28d9",
  rt: "#0f172a",
  rm: "#b45309",
  rs: "#0891b2",
  rhob: "#b91c1c",
  nphi: "#1d4ed8",
  dt: "#7e22ce",
  vsh: "#44403c",
  phie: "#0f172a",
  phit: "#be185d",
  bound: "#a8a29e", // water bound to the shale: between PHIT and PHIE
  sw: "#1d4ed8",
  sand: "#fde047",
  washout: "#fdba74",
  mudcake: "#64748b",
  pay: "#99f6e4",
};

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));

// Positions (0-100) of a curve across its track; null where data is missing.
function positions(values: Num[] | null, frac: (v: number) => number): Num[] | null {
  if (!values) return null;
  return values.map((v) => {
    if (v === null) return null;
    const x = frac(v);
    return Number.isFinite(x) ? clamp01(x) * 100 : null;
  });
}

// Keeps only the samples that pass the test; the rest become gaps.
function only(values: Num[] | null, test: (i: number) => boolean): Num[] | null {
  return values ? values.map((v, i) => (test(i) ? v : null)) : null;
}

function linePath(xs: Num[] | null, ys: number[]): string {
  if (!xs) return "";
  let d = "";
  let penDown = false;
  for (let i = 0; i < xs.length; i++) {
    const x = xs[i];
    if (x === null) {
      penDown = false; // a gap in the curve
      continue;
    }
    d += `${penDown ? "L" : "M"}${x.toFixed(1)} ${ys[i].toFixed(1)}`;
    penDown = true;
  }
  return d;
}

// Fills the area between two curves. "when" picks which side to fill:
// where a is left of b, where a is right of b, or everywhere.
function fillPath(
  a: Num[] | null,
  b: Num[] | null,
  ys: number[],
  when: "a<b" | "a>b" | "all" = "all",
): string {
  if (!a || !b) return "";
  let d = "";
  for (let i = 0; i + 1 < ys.length; i++) {
    const a0 = a[i];
    const a1 = a[i + 1];
    const b0 = b[i];
    const b1 = b[i + 1];
    if (a0 === null || a1 === null || b0 === null || b1 === null) continue;
    const gap = a0 + a1 - b0 - b1;
    if ((when === "a<b" && gap >= 0) || (when === "a>b" && gap <= 0)) continue;
    d += `M${a0.toFixed(1)} ${ys[i].toFixed(1)}L${a1.toFixed(1)} ${ys[i + 1].toFixed(1)}L${b1.toFixed(1)} ${ys[i + 1].toFixed(1)}L${b0.toFixed(1)} ${ys[i].toFixed(1)}Z`;
  }
  return d;
}

// One curve's name and scale in a track header. Tapping it opens the scale
// editor when onEdit is given.
function ScaleRow({
  name,
  left,
  unit,
  right,
  color,
  line = "solid",
  onEdit,
}: {
  name: string;
  left: string;
  unit: string;
  right: string;
  color: string;
  line?: "solid" | "dashed" | "dotted";
  onEdit?: () => void;
}) {
  const body = (
    <>
      <span className="block text-center text-xs font-bold">{name}</span>
      <span className="block border-t-2" style={{ borderColor: color, borderTopStyle: line }} />
      <span className="flex justify-between font-mono text-[10px] leading-4">
        <span>{left}</span>
        <span>{unit}</span>
        <span>{right}</span>
      </span>
    </>
  );
  if (!onEdit) return <div style={{ color }}>{body}</div>;
  return (
    <button
      type="button"
      onClick={onEdit}
      aria-label={`Change the ${name} scale, now ${left} to ${right} ${unit}`}
      className="block w-full rounded-sm hover:bg-hi-soft focus-visible:outline-2 focus-visible:outline-accent"
      style={{ color }}
    >
      {body}
    </button>
  );
}

function Swatch({ color, label }: { color: string; label: string }) {
  return (
    <span className="inline-flex items-center gap-0.5">
      <span className="inline-block size-2 border border-slate-600" style={{ background: color }} />
      {label}
    </span>
  );
}

function TrackHeader({ children }: { children: ReactNode }) {
  return (
    <div className="flex flex-col justify-end border-l border-slate-500 px-1 py-1">{children}</div>
  );
}

// A dashed vertical line for one formation, with a handle you can drag
// sideways (or move with the arrow keys) to change the value.
function CutLine({
  top,
  height,
  frac,
  at,
  label,
  name,
  onDrag,
  onNudge,
}: {
  top: number;
  height: number;
  frac: number;
  at: number;
  label: string;
  name: string;
  onDrag: (frac: number) => void;
  onNudge: (direction: 1 | -1) => void;
}) {
  function move(event: PointerEvent<HTMLButtonElement>) {
    if (!event.currentTarget.hasPointerCapture(event.pointerId)) return;
    const track = event.currentTarget.closest("[data-track]");
    if (!track) return;
    const box = track.getBoundingClientRect();
    onDrag(clamp01((event.clientX - box.left) / box.width));
  }
  function key(event: KeyboardEvent<HTMLButtonElement>) {
    if (event.key === "ArrowLeft") onNudge(-1);
    else if (event.key === "ArrowRight") onNudge(1);
    else return;
    event.preventDefault();
  }
  if (!Number.isFinite(frac)) return null;
  return (
    <div
      className="pointer-events-none absolute"
      style={{ top, height, left: `${clamp01(frac) * 100}%` }}
    >
      <div className="absolute inset-y-0 -ml-px border-l-2 border-dashed border-accent" />
      <button
        type="button"
        aria-label={`${name}. Drag sideways or use the arrow keys.`}
        className="pointer-events-auto absolute flex h-11 -translate-x-1/2 -translate-y-1/2 cursor-ew-resize touch-none items-center focus-visible:outline-2 focus-visible:outline-slate-900"
        style={{ top: `${at * 100}%` }}
        onClick={(e) => e.stopPropagation()}
        onPointerDown={(e) => e.currentTarget.setPointerCapture(e.pointerId)}
        onPointerMove={move}
        onKeyDown={key}
      >
        <span className="whitespace-nowrap rounded-full border border-accent-dark bg-hi px-2 py-1 font-mono text-[11px] font-bold text-accent-dark">
          {label}
        </span>
      </button>
    </div>
  );
}

// The formation track. Tap empty space to add a top, tap a name to rename or
// remove it, and drag a top's handle up or down to move it.
function FormationTrack({
  zones,
  wellTop,
  step,
  onAddTop,
  onEditZone,
  onMoveTop,
}: {
  zones: { zone: Zone; y: number; height: number }[];
  wellTop: number;
  step: number;
  onAddTop: (depth: number) => void;
  onEditZone: (zoneId: string) => void;
  onMoveTop: (zoneId: string, depth: number) => void;
}) {
  const depthAt = (clientY: number, element: Element) => {
    const box = element.getBoundingClientRect();
    const depth = wellTop + (clientY - box.top) / PX_PER_FT;
    return wellTop + Math.round((depth - wellTop) / step) * step;
  };

  function add(event: MouseEvent<HTMLDivElement>) {
    event.stopPropagation(); // do not also read values at this depth
    onAddTop(depthAt(event.clientY, event.currentTarget));
  }

  function drag(event: PointerEvent<HTMLButtonElement>, zoneId: string) {
    if (!event.currentTarget.hasPointerCapture(event.pointerId)) return;
    const track = event.currentTarget.closest("[data-formations]");
    if (track) onMoveTop(zoneId, depthAt(event.clientY, track));
  }

  function key(event: KeyboardEvent<HTMLButtonElement>, zone: Zone) {
    if (event.key === "ArrowUp") onMoveTop(zone.id, zone.top - step);
    else if (event.key === "ArrowDown") onMoveTop(zone.id, zone.top + step);
    else return;
    event.preventDefault();
  }

  return (
    <div
      data-formations
      className="relative cursor-copy border-l border-slate-500"
      onClick={add}
    >
      {zones.map(({ zone, y: top, height }, i) => (
        <div
          key={zone.id}
          className={`absolute inset-x-0 overflow-hidden ${i % 2 ? "bg-slate-200" : "bg-slate-50"}`}
          style={{ top, height }}
        >
          <button
            type="button"
            aria-label={`Edit formation ${zone.name}`}
            onClick={(e) => {
              e.stopPropagation();
              onEditZone(zone.id);
            }}
            className={`block min-h-11 w-full px-1 text-left text-[11px] font-bold leading-tight underline focus-visible:outline-2 focus-visible:outline-accent ${i === 0 ? "" : "pt-6"}`}
            style={{ overflowWrap: "anywhere" }}
          >
            {zone.name}
          </button>
        </div>
      ))}
      {zones.slice(1).map(({ zone, y: top }) => (
        <button
          key={zone.id}
          type="button"
          aria-label={`Top of ${zone.name} at ${zone.top.toFixed(1)} feet. Drag up or down, or use the arrow keys.`}
          className="absolute inset-x-0 flex h-11 -translate-y-1/2 cursor-ns-resize touch-none items-center justify-center focus-visible:outline-2 focus-visible:outline-slate-900"
          style={{ top }}
          onClick={(e) => e.stopPropagation()}
          onPointerDown={(e) => e.currentTarget.setPointerCapture(e.pointerId)}
          onPointerMove={(e) => drag(e, zone.id)}
          onKeyDown={(e) => key(e, zone)}
        >
          <span className="whitespace-nowrap rounded-full border border-white bg-accent px-2 py-0.5 font-mono text-[11px] font-bold text-white">
            ↕ {zone.top.toFixed(1)}
          </span>
        </button>
      ))}
    </div>
  );
}

// The formation names on the Results screen. Tapping a name picks that
// formation; tops are changed on the Well View screen.
function FormationNames({
  zones,
  onPick,
}: {
  zones: { zone: Zone; y: number; height: number }[];
  onPick: (zoneId: string) => void;
}) {
  return (
    <div className="relative border-l border-slate-500">
      {zones.map(({ zone, y: top, height }, i) => (
        <button
          key={zone.id}
          type="button"
          aria-label={`Show parameters for ${zone.name}`}
          onClick={(e) => {
            e.stopPropagation();
            onPick(zone.id);
          }}
          className={`absolute inset-x-0 overflow-hidden px-1 pt-1 text-left align-top text-[11px] font-bold leading-tight underline focus-visible:outline-2 focus-visible:outline-accent ${i % 2 ? "bg-slate-200" : "bg-slate-50"}`}
          style={{ top, height, overflowWrap: "anywhere" }}
        >
          <span className="block">{zone.name}</span>
        </button>
      ))}
    </div>
  );
}

const round = (v: number, step: number) => Math.round(v / step) * step;
const limit = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const nothing = () => {};

export function LogPlot({
  well,
  computed,
  scales,
  mode = "full",
  selected = null,
  onSelect,
  onParams,
  onEditScale,
  onAddTop = nothing,
  onEditZone = nothing,
  onMoveTop = nothing,
}: {
  well: Well;
  computed: Computed;
  scales: Scales;
  mode?: Mode;
  selected?: number | null;
  onSelect?: (index: number) => void;
  onParams: (zoneId: string, patch: Partial<Params>) => void;
  onEditScale: (key: ScaleKey) => void;
  onAddTop?: (depth: number) => void;
  onEditZone?: (zoneId: string) => void;
  onMoveTop?: (zoneId: string, depth: number) => void;
}) {
  const full = mode === "full";
  const layout = LAYOUT[mode];
  const height = (well.base - well.top) * PX_PER_FT;
  const y = (depth: number) => (depth - well.top) * PX_PER_FT;

  const ys = useMemo(
    () => well.curves.depth.map((d) => (d - well.top) * PX_PER_FT),
    [well.curves.depth, well.top],
  );

  // Shapes of the input curves. They change with the well or a scale.
  const raw = useMemo(() => {
    const c = well.curves;
    const at = (key: ScaleKey, values: Num[] | null) =>
      positions(values, (v) => toFrac(key, scales[key], v));
    const cali = at("hole", c.cali);
    const bs = at("hole", c.bs);
    const rhob = at("rhob", c.rhob);
    const nphi = at("nphi", c.nphi);
    return {
      cali: linePath(cali, ys),
      bs: linePath(bs, ys),
      washout: fillPath(bs, cali, ys, "a<b"), // caliper bigger than the bit
      mudcake: fillPath(bs, cali, ys, "a>b"), // caliper smaller than the bit
      gr: linePath(at("gr", c.gr), ys),
      kth: linePath(at("gr", c.kth), ys),
      rt: linePath(at("rt", c.rt), ys),
      rm: linePath(at("rt", c.rm), ys),
      rs: linePath(at("rt", c.rs), ys),
      rhob: linePath(rhob, ys),
      nphi: linePath(nphi, ys),
      ndShale: fillPath(nphi, rhob, ys, "a<b"), // neutron left of density
      ndSand: fillPath(nphi, rhob, ys, "a>b"), // density left of neutron
      dt: linePath(at("dt", c.dt), ys),
    };
  }, [well.curves, scales, ys]);

  // Shapes of the calculated curves. They also change with a parameter.
  const calc = useMemo(() => {
    const { vsh, phit, phie, sw, rock, gas } = computed;
    const hasSw = (i: number) => sw[i] !== null;
    const isGas = (i: number) => hasSw(i) && gas[i];
    const isOil = (i: number) => hasSw(i) && !gas[i];

    // --- Lithology track: always 0 to 1 across, left to right ---
    const zero = ys.map(() => 0);
    const hundred = ys.map(() => 100);
    const shaleEnd = positions(vsh, (v) => v);
    // Right edge of the rock: 1 - PHIE.
    const rockEnd = vsh.map((v, i) => (v === null ? null : Math.max(v, 1 - (phie[i] ?? 0)) * 100));
    // Right edge of the hydrocarbon: the rest of the pore space is water.
    const hcEnd = rockEnd.map((x, i) =>
      x === null ? null : Math.min(100, x + (phie[i] ?? 0) * (1 - (sw[i] ?? 1)) * 100),
    );
    // One fill per rock type. Sandstone, limestone and dolomite sit between
    // the shale and the pore space; salt and anhydrite fill the whole track.
    const rocks = ROCK_LIST.map((type) => {
      const here = (i: number) => rock[i] === type;
      const evaporite = type === "salt" || type === "anhydrite";
      return {
        type,
        d: evaporite
          ? fillPath(only(zero, here), only(hundred, here), ys)
          : fillPath(only(shaleEnd, here), only(rockEnd, here), ys),
      };
    });

    // --- Vsh, PHIE and Sw tracks, on their own scales ---
    const vshX = positions(vsh, (v) => toFrac("vsh", scales.vsh, v));
    const vshZero = positions(
      vsh.map((v) => (v === null ? null : 0)),
      (v) => toFrac("vsh", scales.vsh, v),
    );
    const phieFrac = (v: number) => toFrac("phie", scales.phie, v);
    const phieX = positions(phie, phieFrac);
    const phitX = positions(phit, phieFrac);
    // Bulk volume of water: PHIE x Sw.
    const bvw = phie.map((p, i) => (p === null || sw[i] === null ? null : p * sw[i]!));
    const bvwX = positions(bvw, phieFrac);
    const phieZero = positions(
      bvw.map((v) => (v === null ? null : 0)),
      phieFrac,
    );

    return {
      shale: fillPath(zero, shaleEnd, ys),
      rocks,
      oil: fillPath(only(rockEnd, isOil), only(hcEnd, isOil), ys),
      gas: fillPath(only(rockEnd, isGas), only(hcEnd, isGas), ys),
      water: fillPath(only(hcEnd, hasSw), only(hundred, hasSw), ys),
      unknownPore: fillPath(
        only(rockEnd, (i) => !hasSw(i)),
        only(hundred, (i) => !hasSw(i)),
        ys,
      ),
      vsh: linePath(vshX, ys),
      vshFill: fillPath(vshZero, vshX, ys),
      phie: linePath(phieX, ys),
      phit: linePath(phitX, ys),
      bound: fillPath(phitX, phieX, ys),
      bvw: linePath(bvwX, ys),
      phieOil: fillPath(only(phieX, isOil), only(bvwX, isOil), ys),
      phieGas: fillPath(only(phieX, isGas), only(bvwX, isGas), ys),
      phieWater: fillPath(bvwX, phieZero, ys),
      sw: linePath(
        positions(sw, (v) => toFrac("sw", scales.sw, v)),
        ys,
      ),
    };
  }, [computed, scales, ys]);

  const lightMarks: number[] = [];
  const labelMarks: number[] = [];
  for (let d = Math.ceil(well.top / 10) * 10; d <= well.base; d += 10) {
    (d % 50 === 0 ? labelMarks : lightMarks).push(d);
  }

  const zones = well.zones.map((zone, i) => {
    const top = Math.max(zone.top, well.top);
    const base = i + 1 < well.zones.length ? well.zones[i + 1].top : well.base;
    return { zone, y: y(top), height: y(base) - y(top) };
  });

  function pick(event: MouseEvent<HTMLDivElement>) {
    if (!onSelect) return;
    const box = event.currentTarget.getBoundingClientRect();
    const depth = well.top + (event.clientY - box.top) / PX_PER_FT;
    const index = Math.round((depth - well.top) / well.step);
    onSelect(limit(index, 0, well.curves.depth.length - 1));
  }

  const linearGrid = [25, 50, 75];
  // A log track has a grid line at each power of ten inside the scale.
  const logGrid: number[] = [];
  const rtLow = Math.min(scales.rt.left, scales.rt.right);
  const rtHigh = Math.max(scales.rt.left, scales.rt.right);
  for (let e = Math.ceil(Math.log10(rtLow)); e <= Math.floor(Math.log10(rtHigh)); e++) {
    const x = toFrac("rt", scales.rt, Math.pow(10, e)) * 100;
    if (x > 0.5 && x < 99.5) logGrid.push(x);
  }

  const hLine = (d: number, stroke: string) => (
    <line
      key={d}
      x1={0}
      x2={100}
      y1={y(d)}
      y2={y(d)}
      stroke={stroke}
      strokeWidth={1}
      vectorEffect="non-scaling-stroke"
    />
  );

  // dash: true for the standard dashes, or a custom dash pattern.
  const curve = (d: string, color: string, dash: boolean | string = false) => (
    <path
      d={d}
      fill="none"
      stroke={color}
      strokeWidth={1.5}
      strokeDasharray={dash === true ? "5 3" : dash || undefined}
      strokeLinejoin="round"
      vectorEffect="non-scaling-stroke"
    />
  );

  const fill = (d: string, color: string, opacity = 0.85) => (
    <path d={d} fill={color} fillOpacity={opacity} stroke="none" />
  );

  // One track: pay shading, then fills, then grid, then curves, then cutoff lines.
  const track = (
    grid: number[],
    fills: ReactNode,
    curves: ReactNode,
    lines: ReactNode = null,
    showPay = true,
  ) => (
    <div data-track className="relative border-l border-slate-500">
      <svg
        className="absolute inset-0 h-full w-full"
        viewBox={`0 0 100 ${height}`}
        preserveAspectRatio="none"
        aria-hidden
      >
        {showPay
          ? computed.intervals.map((p) => (
              <rect
                key={p.top}
                x={0}
                width={100}
                y={y(p.top)}
                height={y(p.base) - y(p.top)}
                fill={COLOR.pay}
              />
            ))
          : null}
        {fills}
        {lightMarks.map((d) => hLine(d, "#e2e8f0"))}
        {labelMarks.map((d) => hLine(d, "#94a3b8"))}
        {grid.map((x) => (
          <line
            key={x}
            x1={x}
            x2={x}
            y1={0}
            y2={height}
            stroke="#cbd5e1"
            strokeWidth={1}
            vectorEffect="non-scaling-stroke"
          />
        ))}
        {curves}
      </svg>
      {lines}
    </div>
  );

  // Draggable lines, one set per formation. Handles in neighbouring tracks
  // sit at different heights so they do not cover each other on a phone. A handle moves the value to
  // wherever it is dropped on the track's current scale.
  const grLines = zones.map(({ zone, y: top, height: h }) => {
    const p = zone.params;
    const sign = scales.gr.right >= scales.gr.left ? 1 : -1;
    const setClean = (v: number) =>
      onParams(zone.id, { grClean: limit(round(v, 1), 1, p.grShale - 5) });
    const setShale = (v: number) =>
      onParams(zone.id, { grShale: Math.max(p.grClean + 5, round(v, 1)) });
    return (
      <div key={zone.id}>
        <CutLine
          top={top}
          height={h}
          frac={toFrac("gr", scales.gr, p.grClean)}
          at={0.3}
          label={`GRcl ${p.grClean.toFixed(0)}`}
          name={`GR clean for ${zone.name}`}
          onDrag={(f) => setClean(fromFrac("gr", scales.gr, f))}
          onNudge={(dir) => setClean(p.grClean + dir * sign)}
        />
        <CutLine
          top={top}
          height={h}
          frac={toFrac("gr", scales.gr, p.grShale)}
          at={0.7}
          label={`GRsh ${p.grShale.toFixed(0)}`}
          name={`GR shale for ${zone.name}`}
          onDrag={(f) => setShale(fromFrac("gr", scales.gr, f))}
          onNudge={(dir) => setShale(p.grShale + dir * sign)}
        />
      </div>
    );
  });

  const cutLines = (
    key: "vshCut" | "phiCut" | "swCut",
    scaleKey: "vsh" | "phie" | "sw",
    symbol: string,
    lo: number,
    hi: number,
    at: number, // how far down the formation the handle sits (0 to 1)
  ) =>
    zones.map(({ zone, y: top, height: h }) => {
      const value = zone.params[key];
      const scale = scales[scaleKey];
      const sign = scale.right >= scale.left ? 1 : -1;
      const set = (v: number) => onParams(zone.id, { [key]: limit(round(v, 0.01), lo, hi) });
      return (
        <CutLine
          key={zone.id}
          top={top}
          height={h}
          frac={toFrac(scaleKey, scale, value)}
          at={at}
          label={`${symbol}${value.toFixed(2)}`}
          name={`${SCALE_META[scaleKey].label} cutoff for ${zone.name}`}
          onDrag={(f) => set(fromFrac(scaleKey, scale, f))}
          onNudge={(dir) => set(value + dir * sign * 0.01)}
        />
      );
    });

  // A header row for one curve; tapping it opens the scale editor.
  const scaleRow = (
    name: string,
    key: ScaleKey,
    color: string,
    line: "solid" | "dashed" | "dotted" = "solid",
  ) => (
    <ScaleRow
      name={name}
      left={scaleText(scales[key].left)}
      unit={SCALE_META[key].unit}
      right={scaleText(scales[key].right)}
      color={color}
      line={line}
      onEdit={() => onEditScale(key)}
    />
  );

  const selectedDepth = selected === null ? null : well.curves.depth[selected];

  const lithologyHeader = (
    <TrackHeader>
      <ScaleRow name="LITHOLOGY" left="0" unit="v/v" right="1" color="#0f172a" />
      <p className="text-center text-[10px] leading-4">shale | rock | fluid</p>
    </TrackHeader>
  );
  const lithologyTrack = track(
    [],
    <>
      {fill(calc.shale, SHALE_COLOR, 1)}
      {calc.rocks.map(({ type, d }) => (
        <path key={type} d={d} fill={ROCK[type].color} stroke="none" />
      ))}
      {fill(calc.unknownPore, PORE_COLOR, 1)}
      {fill(calc.water, FLUID.water.color, 1)}
      {fill(calc.oil, FLUID.oil.color, 1)}
      {fill(calc.gas, FLUID.gas.color, 1)}
    </>,
    null,
    null,
    false,
  );

  const vshHeader = <TrackHeader>{scaleRow("VSH", "vsh", COLOR.vsh)}</TrackHeader>;
  const vshTrack = track(
    linearGrid,
    fill(calc.vshFill, SHALE_COLOR, 0.7),
    curve(calc.vsh, COLOR.vsh),
    cutLines("vshCut", "vsh", "Vsh≤", 0.05, 1, 0.3),
  );

  const phieHeader = (
    <TrackHeader>
      {scaleRow("PHIT", "phie", COLOR.phit, "dashed")}
      {scaleRow("PHIE", "phie", COLOR.phie)}
      <p className="flex flex-wrap justify-between gap-x-1 text-[10px] leading-4">
        <Swatch color={COLOR.bound} label="bound" />
        <Swatch color={FLUID.gas.color} label="gas" />
        <Swatch color={FLUID.oil.color} label="oil" />
        <Swatch color={FLUID.water.color} label="wtr" />
      </p>
    </TrackHeader>
  );
  const phieTrack = track(
    linearGrid,
    <>
      {fill(calc.bound, COLOR.bound, 0.8)}
      {fill(calc.phieWater, FLUID.water.color, 1)}
      {fill(calc.phieOil, FLUID.oil.color, 1)}
      {fill(calc.phieGas, FLUID.gas.color, 1)}
    </>,
    <>
      {curve(calc.bvw, COLOR.sw, "3 2")}
      {curve(calc.phit, COLOR.phit, true)}
      {curve(calc.phie, COLOR.phie)}
    </>,
    cutLines("phiCut", "phie", "φ≥", 0.01, 0.4, 0.5),
  );

  const swHeader = <TrackHeader>{scaleRow("SW", "sw", COLOR.sw)}</TrackHeader>;
  const swTrack = track(
    linearGrid,
    null,
    curve(calc.sw, COLOR.sw),
    cutLines("swCut", "sw", "Sw≤", 0.05, 1, 0.7),
  );

  return (
    <div className="max-h-[72dvh] overflow-auto rounded-xl border-4 border-accent bg-white">
      <div style={{ minWidth: layout.minWidth }}>
        {/* Track headers stay visible while the log scrolls. */}
        <div
          className="sticky top-0 z-20 grid border-b border-slate-500 bg-white"
          style={{ gridTemplateColumns: layout.columns }}
        >
          <div className="sticky left-0 z-10 flex flex-col justify-end bg-white px-1 py-1 text-center">
            <p className="text-xs font-bold">Depth</p>
            <p className="font-mono text-[10px] leading-4">ft</p>
          </div>
          {full ? (
            <>
              <div className="flex flex-col justify-end border-l border-slate-500 px-1 py-1 text-center">
                <p className="text-xs font-bold">FORMATION</p>
                <p className="text-[10px] leading-4">tap to add a top</p>
              </div>
              <TrackHeader>
                {scaleRow("BS", "hole", COLOR.bs, "dashed")}
                {scaleRow("CALI", "hole", COLOR.cali)}
                <p className="flex justify-between text-[10px] leading-4">
                  <Swatch color={COLOR.washout} label="washout" />
                  <Swatch color={COLOR.mudcake} label="cake" />
                </p>
              </TrackHeader>
              <TrackHeader>
                {well.curves.kth ? scaleRow("KTH", "gr", COLOR.kth, "dashed") : null}
                {scaleRow("GR", "gr", COLOR.gr)}
              </TrackHeader>
            </>
          ) : (
            <div className="flex flex-col justify-end border-l border-slate-500 px-1 py-1 text-center">
              <p className="text-[11px] font-bold">FORMATION</p>
            </div>
          )}
          {lithologyHeader}
          {vshHeader}
          {full ? (
            <>
              <TrackHeader>
                {scaleRow("RS shallow", "rt", COLOR.rs, "dotted")}
                {scaleRow("RM medium", "rt", COLOR.rm, "dashed")}
                {scaleRow("RT deep", "rt", COLOR.rt)}
              </TrackHeader>
              <TrackHeader>
                {scaleRow("RHOB", "rhob", COLOR.rhob)}
                {scaleRow("NPHI", "nphi", COLOR.nphi, "dashed")}
                <p className="flex justify-between text-[10px] leading-4">
                  <Swatch color={SHALE_COLOR} label="shale" />
                  <Swatch color={COLOR.sand} label="sand" />
                </p>
              </TrackHeader>
              <TrackHeader>{scaleRow("DT", "dt", COLOR.dt)}</TrackHeader>
            </>
          ) : null}
          {phieHeader}
          {swHeader}
        </div>

        <div
          data-body
          className={`relative grid ${onSelect ? "cursor-crosshair" : ""}`}
          style={{ gridTemplateColumns: layout.columns, height }}
          onClick={pick}
          role="group"
          aria-label={`Well log for ${well.name}, ${well.top} to ${well.base} feet.`}
        >
          <div className="sticky left-0 z-10 bg-white">
            {labelMarks.map((d) => (
              <span
                key={d}
                className="absolute right-1 font-mono text-[11px] leading-none"
                style={{
                  top: y(d),
                  transform:
                    d === well.top
                      ? "translateY(2px)"
                      : d === well.base
                        ? "translateY(calc(-100% - 2px))"
                        : "translateY(-50%)",
                }}
              >
                {d}
              </span>
            ))}
          </div>

          {full ? (
            <>
              <FormationTrack
                zones={zones}
                wellTop={well.top}
                step={well.step}
                onAddTop={onAddTop}
                onEditZone={onEditZone}
                onMoveTop={onMoveTop}
              />
              {track(
                linearGrid,
                <>
                  {fill(raw.washout, COLOR.washout)}
                  {fill(raw.mudcake, COLOR.mudcake)}
                </>,
                <>
                  {curve(raw.bs, COLOR.bs, true)}
                  {curve(raw.cali, COLOR.cali)}
                </>,
              )}
              {track(
                linearGrid,
                null,
                <>
                  {curve(raw.gr, COLOR.gr)}
                  {well.curves.kth ? curve(raw.kth, COLOR.kth, true) : null}
                </>,
                grLines,
              )}
            </>
          ) : (
            <FormationNames zones={zones} onPick={onEditZone} />
          )}
          {lithologyTrack}
          {vshTrack}
          {full ? (
            <>
              {track(
                logGrid,
                null,
                <>
                  {curve(raw.rs, COLOR.rs, "2 3")}
                  {curve(raw.rm, COLOR.rm, "6 3")}
                  {curve(raw.rt, COLOR.rt)}
                </>,
              )}
              {track(
                linearGrid,
                <>
                  {fill(raw.ndShale, SHALE_COLOR)}
                  {fill(raw.ndSand, COLOR.sand)}
                </>,
                <>
                  {curve(raw.rhob, COLOR.rhob)}
                  {curve(raw.nphi, COLOR.nphi, true)}
                </>,
              )}
              {track(linearGrid, null, curve(raw.dt, COLOR.dt))}
            </>
          ) : null}
          {phieTrack}
          {swTrack}

          {/* Formation tops across all tracks */}
          {zones.slice(1).map(({ zone, y: top }) => (
            <div
              key={zone.id}
              className="pointer-events-none absolute inset-x-0 border-t-2 border-slate-900"
              style={{ top: top - 1 }}
            />
          ))}

          {selectedDepth !== null ? (
            <div
              className="pointer-events-none absolute inset-x-0 border-t-2 border-red-600"
              style={{ top: y(selectedDepth) - 1 }}
            />
          ) : null}
        </div>
      </div>
    </div>
  );
}
