"use client";

import {
  useMemo,
  type KeyboardEvent,
  type MouseEvent,
  type PointerEvent,
  type ReactNode,
} from "react";
import { PORE_COLOR, ROCK, ROCK_LIST, SHALE_COLOR } from "@/lib/lithology";
import type { Computed } from "@/lib/quicklook";
import type { Num, Params, Well, Zone } from "@/lib/well";

const PX_PER_FT = 3;
// Depth column, formation track, then 8 tracks. On a phone the log scrolls sideways.
const COLUMNS = { gridTemplateColumns: "44px 80px repeat(8, minmax(96px, 1fr))" };
const MIN_WIDTH = 44 + 80 + 8 * 96;

// Printed-log colours.
const COLOR = {
  cali: "#0f172a",
  bs: "#0f172a",
  gr: "#15803d",
  rt: "#0f172a",
  rm: "#b45309",
  rs: "#0891b2",
  rhob: "#b91c1c",
  nphi: "#1d4ed8",
  dt: "#7e22ce",
  phie: "#0369a1",
  sw: "#1d4ed8",
  shale: "#9ca3af",
  sand: "#fde047",
  pore: "#7dd3fc",
  washout: "#fdba74",
  mudcake: "#64748b",
  pay: "#99f6e4",
};

const LOG_MIN = Math.log10(0.2);
const LOG_MAX = Math.log10(2000);

// Each function turns a value into a 0-1 position across its track.
const SCALE = {
  hole: (v: number) => (v - 5) / (25 - 5), // 5-25 in
  gr: (v: number) => v / 150, // 0-150 API
  rt: (v: number) => (Math.log10(v) - LOG_MIN) / (LOG_MAX - LOG_MIN), // 0.2-2000 ohm.m, log
  rhob: (v: number) => (v - 1.95) / (2.95 - 1.95), // 1.95-2.95 g/cc
  nphi: (v: number) => (0.45 - v) / 0.6, // 0.45 to -0.15 v/v
  dt: (v: number) => (v - 28) / (108 - 28), // 28-108 us/ft
  unit: (v: number) => v, // 0-1 v/v
  phie: (v: number) => (0.5 - v) / 0.5, // 0.5 to 0 v/v
  sw: (v: number) => 1 - v, // 1 to 0 v/v
};

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));

// Positions (0-100) of a curve across its track; null where data is missing.
function positions(values: Num[] | null, scale: (v: number) => number): Num[] | null {
  if (!values) return null;
  return values.map((v) => {
    if (v === null) return null;
    const x = scale(v);
    return Number.isFinite(x) ? clamp01(x) * 100 : null;
  });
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
  when: "a<b" | "a>b" | "all",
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

function ScaleRow({
  name,
  left,
  unit,
  right,
  color,
  dashed = false,
  dotted = false,
}: {
  name: string;
  left: string;
  unit: string;
  right: string;
  color: string;
  dashed?: boolean;
  dotted?: boolean;
}) {
  return (
    <div style={{ color }}>
      <p className="text-center text-xs font-bold">{name}</p>
      <div
        className="border-t-2"
        style={{
          borderColor: color,
          borderTopStyle: dotted ? "dotted" : dashed ? "dashed" : "solid",
        }}
      />
      <p className="flex justify-between font-mono text-[10px] leading-4">
        <span>{left}</span>
        <span>{unit}</span>
        <span>{right}</span>
      </p>
    </div>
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
        <span className="whitespace-nowrap rounded-full border border-white bg-accent px-2 py-1 font-mono text-[11px] font-bold text-white">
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
          <span className="whitespace-nowrap rounded-full border border-white bg-slate-900 px-2 py-0.5 font-mono text-[11px] font-bold text-white">
            ↕ {zone.top.toFixed(1)}
          </span>
        </button>
      ))}
    </div>
  );
}

const round = (v: number, step: number) => Math.round(v / step) * step;
const limit = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

export function LogPlot({
  well,
  computed,
  selected,
  onSelect,
  onParams,
  onAddTop,
  onEditZone,
  onMoveTop,
}: {
  well: Well;
  computed: Computed;
  selected: number | null;
  onSelect: (index: number) => void;
  onParams: (zoneId: string, patch: Partial<Params>) => void;
  onAddTop: (depth: number) => void;
  onEditZone: (zoneId: string) => void;
  onMoveTop: (zoneId: string, depth: number) => void;
}) {
  const height = (well.base - well.top) * PX_PER_FT;
  const y = (depth: number) => (depth - well.top) * PX_PER_FT;

  // Curve shapes that only change when the well data changes.
  const raw = useMemo(() => {
    const c = well.curves;
    const ys = c.depth.map((d) => (d - well.top) * PX_PER_FT);
    const cali = positions(c.cali, SCALE.hole);
    const bs = positions(c.bs, SCALE.hole);
    const rhob = positions(c.rhob, SCALE.rhob);
    const nphi = positions(c.nphi, SCALE.nphi);
    return {
      ys,
      cali: linePath(cali, ys),
      bs: linePath(bs, ys),
      washout: fillPath(bs, cali, ys, "a<b"), // caliper bigger than the bit
      mudcake: fillPath(bs, cali, ys, "a>b"), // caliper smaller than the bit
      gr: linePath(positions(c.gr, SCALE.gr), ys),
      rt: linePath(positions(c.rt, SCALE.rt), ys),
      rm: linePath(positions(c.rm, SCALE.rt), ys),
      rs: linePath(positions(c.rs, SCALE.rt), ys),
      rhob: linePath(rhob, ys),
      nphi: linePath(nphi, ys),
      ndShale: fillPath(nphi, rhob, ys, "a<b"), // neutron left of density
      ndSand: fillPath(nphi, rhob, ys, "a>b"), // density left of neutron
      dt: linePath(positions(c.dt, SCALE.dt), ys),
    };
  }, [well.curves, well.top]);

  // Shapes that change when a parameter changes.
  const calc = useMemo(() => {
    const ys = raw.ys;
    const zero = ys.map(() => 0);
    const full = ys.map(() => 100);
    const vsh = positions(computed.vsh, SCALE.unit);
    // Right edge of the sand: 1 - PHIE. With no porosity value, sand fills the rest.
    const sandEnd = computed.vsh.map((v, i) => {
      if (v === null) return null;
      const phie = computed.phie[i] ?? 0;
      return Math.max(v, 1 - phie) * 100;
    });
    // One fill per rock type. Sandstone, limestone and dolomite sit between
    // the shale and the porosity; salt and anhydrite fill the whole track.
    const rocks = ROCK_LIST.map((rock) => {
      const here = (values: Num[] | null) =>
        (values ?? []).map((v, i) => (computed.rock[i] === rock ? v : null));
      const evaporite = rock === "salt" || rock === "anhydrite";
      return {
        rock,
        d: evaporite
          ? fillPath(here(zero), here(full), ys, "all")
          : fillPath(here(vsh), here(sandEnd), ys, "all"),
      };
    });
    return {
      shale: fillPath(zero, vsh, ys, "all"),
      rocks,
      pore: fillPath(sandEnd, full, ys, "all"),
      phie: linePath(positions(computed.phie, SCALE.phie), ys),
      sw: linePath(positions(computed.sw, SCALE.sw), ys),
    };
  }, [raw.ys, computed]);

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
    const box = event.currentTarget.getBoundingClientRect();
    const depth = well.top + (event.clientY - box.top) / PX_PER_FT;
    const index = Math.round((depth - well.top) / well.step);
    onSelect(limit(index, 0, well.curves.depth.length - 1));
  }

  const linearGrid = [25, 50, 75];
  const logGrid = [1, 10, 100, 1000].map((v) => SCALE.rt(v) * 100);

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

  // Draggable lines, one set per formation.
  const grLines = zones.map(({ zone, y: top, height: h }) => {
    const p = zone.params;
    return (
      <div key={zone.id}>
        <CutLine
          top={top}
          height={h}
          frac={SCALE.gr(p.grClean)}
          at={0.3}
          label={`GRcl ${p.grClean.toFixed(0)}`}
          name={`GR clean for ${zone.name}`}
          onDrag={(f) =>
            onParams(zone.id, { grClean: limit(round(f * 150, 1), 1, p.grShale - 5) })
          }
          onNudge={(dir) =>
            onParams(zone.id, { grClean: limit(p.grClean + dir, 1, p.grShale - 5) })
          }
        />
        <CutLine
          top={top}
          height={h}
          frac={SCALE.gr(p.grShale)}
          at={0.7}
          label={`GRsh ${p.grShale.toFixed(0)}`}
          name={`GR shale for ${zone.name}`}
          onDrag={(f) =>
            onParams(zone.id, { grShale: limit(round(f * 150, 1), p.grClean + 5, 150) })
          }
          onNudge={(dir) =>
            onParams(zone.id, { grShale: limit(p.grShale + dir, p.grClean + 5, 150) })
          }
        />
      </div>
    );
  });

  const cutLines = (
    key: "vshCut" | "phiCut" | "swCut",
    symbol: string,
    toFrac: (v: number) => number,
    fromFrac: (f: number) => number,
    lo: number,
    hi: number,
    towardRight: 1 | -1,
  ) =>
    zones.map(({ zone, y: top, height: h }) => {
      const value = zone.params[key];
      const set = (v: number) => onParams(zone.id, { [key]: limit(round(v, 0.01), lo, hi) });
      return (
        <CutLine
          key={zone.id}
          top={top}
          height={h}
          frac={toFrac(value)}
          at={0.5}
          label={`${symbol}${value.toFixed(2)}`}
          name={`${key === "vshCut" ? "Vsh" : key === "phiCut" ? "Porosity" : "Sw"} cutoff for ${zone.name}`}
          onDrag={(f) => set(fromFrac(f))}
          onNudge={(dir) => set(value + dir * towardRight * 0.01)}
        />
      );
    });

  const selectedDepth = selected === null ? null : well.curves.depth[selected];

  return (
    <div className="max-h-[72dvh] overflow-auto rounded-lg border border-slate-500 bg-white">
      <div style={{ minWidth: MIN_WIDTH }}>
        {/* Track headers stay visible while the log scrolls. */}
        <div
          className="sticky top-0 z-20 grid border-b border-slate-500 bg-white"
          style={COLUMNS}
        >
          <div className="sticky left-0 z-10 flex flex-col justify-end bg-white px-1 py-1 text-center">
            <p className="text-xs font-bold">Depth</p>
            <p className="font-mono text-[10px] leading-4">ft</p>
          </div>
          <div className="flex flex-col justify-end border-l border-slate-500 px-1 py-1 text-center">
            <p className="text-xs font-bold">FORMATION</p>
            <p className="text-[10px] leading-4">tap to add a top</p>
          </div>
          <TrackHeader>
            <ScaleRow name="BS" left="5" unit="in" right="25" color={COLOR.bs} dashed />
            <ScaleRow name="CALI" left="5" unit="in" right="25" color={COLOR.cali} />
            <p className="flex justify-between text-[10px] leading-4">
              <Swatch color={COLOR.washout} label="washout" />
              <Swatch color={COLOR.mudcake} label="cake" />
            </p>
          </TrackHeader>
          <TrackHeader>
            <ScaleRow name="GR" left="0" unit="API" right="150" color={COLOR.gr} />
          </TrackHeader>
          <TrackHeader>
            <ScaleRow name="LITHOLOGY" left="0" unit="v/v" right="1" color="#0f172a" />
            <p className="text-center text-[10px] leading-4">shale | rock | porosity</p>
          </TrackHeader>
          <TrackHeader>
            <ScaleRow name="RS shallow" left="0.2" unit="ohm.m" right="2000" color={COLOR.rs} dotted />
            <ScaleRow name="RM medium" left="0.2" unit="ohm.m" right="2000" color={COLOR.rm} dashed />
            <ScaleRow name="RT deep" left="0.2" unit="ohm.m" right="2000" color={COLOR.rt} />
          </TrackHeader>
          <TrackHeader>
            <ScaleRow name="RHOB" left="1.95" unit="g/cc" right="2.95" color={COLOR.rhob} />
            <ScaleRow name="NPHI" left="0.45" unit="v/v" right="-0.15" color={COLOR.nphi} dashed />
            <p className="flex justify-between text-[10px] leading-4">
              <Swatch color={COLOR.shale} label="shale" />
              <Swatch color={COLOR.sand} label="sand" />
            </p>
          </TrackHeader>
          <TrackHeader>
            <ScaleRow name="DT" left="28" unit="us/ft" right="108" color={COLOR.dt} />
          </TrackHeader>
          <TrackHeader>
            <ScaleRow name="PHIE" left="0.5" unit="v/v" right="0" color={COLOR.phie} />
          </TrackHeader>
          <TrackHeader>
            <ScaleRow name="SW" left="1" unit="v/v" right="0" color={COLOR.sw} />
          </TrackHeader>
        </div>

        <div
          data-body
          className="relative grid cursor-crosshair"
          style={{ ...COLUMNS, height }}
          onClick={pick}
          role="group"
          aria-label={`Well log for ${well.name}, ${well.top} to ${well.base} feet. Tap to read values at a depth.`}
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
          {track(linearGrid, null, curve(raw.gr, COLOR.gr), grLines)}
          {track(
            [],
            <>
              {fill(calc.shale, SHALE_COLOR, 1)}
              {calc.rocks.map(({ rock, d }) => (
                <path key={rock} d={d} fill={ROCK[rock].color} stroke="none" />
              ))}
              {fill(calc.pore, PORE_COLOR, 1)}
            </>,
            null,
            cutLines("vshCut", "Vsh≤", SCALE.unit, (f) => f, 0.05, 1, 1),
            false,
          )}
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
              {fill(raw.ndShale, COLOR.shale)}
              {fill(raw.ndSand, COLOR.sand)}
            </>,
            <>
              {curve(raw.rhob, COLOR.rhob)}
              {curve(raw.nphi, COLOR.nphi, true)}
            </>,
          )}
          {track(linearGrid, null, curve(raw.dt, COLOR.dt))}
          {track(
            linearGrid,
            null,
            curve(calc.phie, COLOR.phie),
            cutLines("phiCut", "φ≥", SCALE.phie, (f) => 0.5 - f * 0.5, 0.01, 0.4, -1),
          )}
          {track(
            linearGrid,
            null,
            curve(calc.sw, COLOR.sw),
            cutLines("swCut", "Sw≤", SCALE.sw, (f) => 1 - f, 0.05, 1, -1),
          )}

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
