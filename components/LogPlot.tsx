"use client";

import { useMemo, type MouseEvent, type ReactNode } from "react";
import type { Sample, Well } from "@/lib/sample-data";

const PX_PER_M = 5;
const COLS = "grid grid-cols-[44px_1fr_1fr_1fr]";

// Printed-log colours for the curves.
const COLOR = {
  gr: "#15803d",
  rt: "#0f172a",
  rhob: "#b91c1c",
  nphi: "#1d4ed8",
};

const LOG_MIN = Math.log10(0.2);
const LOG_MAX = Math.log10(2000);

// Each function turns a curve value into a 0-1 position across its track.
const SCALE = {
  gr: (v: number) => v / 150, // 0-150 API
  rt: (v: number) => (Math.log10(v) - LOG_MIN) / (LOG_MAX - LOG_MIN), // 0.2-2000 ohm.m, log
  rhob: (v: number) => (v - 1.95) / (2.95 - 1.95), // 1.95-2.95 g/cc
  nphi: (v: number) => (0.45 - v) / (0.45 - -0.15), // 0.45 to -0.15 v/v
};

type CurveKey = keyof typeof SCALE;

function curvePath(samples: Sample[], top: number, key: CurveKey): string {
  let d = "";
  let penDown = false;
  for (const s of samples) {
    const v = s[key];
    if (v === null || (key === "rt" && v <= 0)) {
      penDown = false; // a gap in the curve
      continue;
    }
    const x = Math.min(1, Math.max(0, SCALE[key](v))) * 100;
    const y = (s.depth - top) * PX_PER_M;
    d += `${penDown ? "L" : "M"}${x.toFixed(1)} ${y.toFixed(1)}`;
    penDown = true;
  }
  return d;
}

function TrackHeader({ children }: { children: ReactNode }) {
  return (
    <div className="flex flex-col justify-end border-l border-slate-500 px-1 py-1">
      {children}
    </div>
  );
}

function ScaleRow({
  name,
  left,
  unit,
  right,
  color,
  dashed = false,
}: {
  name: string;
  left: string;
  unit: string;
  right: string;
  color: string;
  dashed?: boolean;
}) {
  return (
    <div style={{ color }}>
      <p className="text-center text-xs font-bold">{name}</p>
      <div
        className="border-t-2"
        style={{ borderColor: color, borderTopStyle: dashed ? "dashed" : "solid" }}
      />
      <p className="flex justify-between font-mono text-[11px] leading-4">
        <span>{left}</span>
        <span>{unit}</span>
        <span>{right}</span>
      </p>
    </div>
  );
}

export function LogPlot({
  well,
  selected,
  onSelect,
}: {
  well: Well;
  selected: Sample | null;
  onSelect: (sample: Sample) => void;
}) {
  const height = (well.base - well.top) * PX_PER_M;
  const y = (depth: number) => (depth - well.top) * PX_PER_M;

  const paths = useMemo(
    () => ({
      gr: curvePath(well.samples, well.top, "gr"),
      rt: curvePath(well.samples, well.top, "rt"),
      rhob: curvePath(well.samples, well.top, "rhob"),
      nphi: curvePath(well.samples, well.top, "nphi"),
    }),
    [well],
  );

  const depthMarks: number[] = [];
  for (let d = Math.ceil(well.top / 10) * 10; d <= well.base; d += 10) {
    depthMarks.push(d);
  }

  function pick(event: MouseEvent<HTMLDivElement>) {
    const box = event.currentTarget.getBoundingClientRect();
    const depth = well.top + (event.clientY - box.top) / PX_PER_M;
    const index = Math.round((depth - well.top) / well.step);
    const sample = well.samples[Math.min(well.samples.length - 1, Math.max(0, index))];
    if (sample) onSelect(sample);
  }

  const linearGrid = [25, 50, 75];
  const logGrid = [1, 10, 100, 1000].map((v) => SCALE.rt(v) * 100);

  const track = (grid: number[], children: ReactNode) => (
      <div className="relative border-l border-slate-500">
        <svg
          className="absolute inset-0 h-full w-full"
          viewBox={`0 0 100 ${height}`}
          preserveAspectRatio="none"
          aria-hidden
        >
          {well.results.intervals.map((p) => (
            <rect
              key={p.top}
              x={0}
              width={100}
              y={y(p.top)}
              height={y(p.base) - y(p.top)}
              fill="#99f6e4"
            />
          ))}
          {depthMarks.map((d) => (
            <line
              key={d}
              x1={0}
              x2={100}
              y1={y(d)}
              y2={y(d)}
              stroke="#cbd5e1"
              strokeWidth={1}
              vectorEffect="non-scaling-stroke"
            />
          ))}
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
          {children}
        </svg>
      </div>
  );

  const curve = (key: CurveKey, dashed = false) => (
    <path
      d={paths[key]}
      fill="none"
      stroke={COLOR[key]}
      strokeWidth={1.5}
      strokeDasharray={dashed ? "5 3" : undefined}
      strokeLinejoin="round"
      vectorEffect="non-scaling-stroke"
    />
  );

  return (
    <div className="rounded-lg border border-slate-500 bg-white">
      {/* Track headers stay visible while the log scrolls. */}
      <div className={`${COLS} sticky top-14 z-10 rounded-t-lg border-b border-slate-500 bg-white`}>
        <div className="flex flex-col justify-end px-1 py-1 text-center">
          <p className="text-xs font-bold">Depth</p>
          <p className="font-mono text-[11px] leading-4">m</p>
        </div>
        <TrackHeader>
          <ScaleRow name="GR" left="0" unit="API" right="150" color={COLOR.gr} />
        </TrackHeader>
        <TrackHeader>
          <ScaleRow name="RT" left="0.2" unit="ohm.m" right="2000" color={COLOR.rt} />
        </TrackHeader>
        <TrackHeader>
          <ScaleRow name="RHOB" left="1.95" unit="g/cc" right="2.95" color={COLOR.rhob} />
          <ScaleRow
            name="NPHI"
            left="0.45"
            unit="v/v"
            right="-0.15"
            color={COLOR.nphi}
            dashed
          />
        </TrackHeader>
      </div>

      <div
        className={`${COLS} relative cursor-crosshair`}
        style={{ height }}
        onClick={pick}
        role="img"
        aria-label={`Well log for ${well.name}, ${well.top} to ${well.base} metres. Tap to read values at a depth.`}
      >
        <div className="relative">
          {depthMarks.map((d) => (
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
        {track(linearGrid, curve("gr"))}
        {track(logGrid, curve("rt"))}
        {track(
          linearGrid,
          <>
            {curve("rhob")}
            {curve("nphi", true)}
          </>,
        )}

        {selected ? (
          <div
            className="pointer-events-none absolute inset-x-0 border-t-2 border-slate-900"
            style={{ top: y(selected.depth) - 1 }}
          />
        ) : null}
      </div>
    </div>
  );
}
