"use client";

import { useState } from "react";
import { btn } from "@/components/ui";
import { FLUID, PAY_COLOR, ROCK, ROCK_LIST, SHALE_COLOR } from "@/lib/lithology";
import {
  DEFAULT_SCALES,
  scaleText,
  SCALE_META,
  validateScale,
  type ScaleKey,
} from "@/lib/scales";
import { useWells } from "@/lib/store";

// The colours used on the log, shown above it.
export function ColourKey() {
  const items = [
    { label: "Pay", color: PAY_COLOR },
    { label: "Shale", color: SHALE_COLOR },
    ...ROCK_LIST.map((rock) => ROCK[rock]),
    FLUID.gas,
    FLUID.oil,
    FLUID.water,
  ];
  return (
    <ul aria-label="Colour key" className="flex flex-wrap gap-x-3 gap-y-1 text-sm">
      {items.map((item) => (
        <li key={item.label} className="inline-flex items-center gap-1">
          <span
            className="inline-block h-3 w-5 border border-slate-600"
            style={{ background: item.color }}
          />
          {item.label}
        </li>
      ))}
    </ul>
  );
}

// A dialog to change the left and right value of one track scale.
// Give it a key of the scale name so it starts fresh for each scale.
export function ScaleEditor({ scaleKey, onClose }: { scaleKey: ScaleKey; onClose: () => void }) {
  const { scales, setScale } = useWells();
  const meta = SCALE_META[scaleKey];
  const [left, setLeft] = useState(scaleText(scales[scaleKey].left));
  const [right, setRight] = useState(scaleText(scales[scaleKey].right));

  const number = (text: string) => (text.trim() === "" ? NaN : Number(text));
  const error = validateScale(scaleKey, number(left), number(right));

  function apply() {
    if (error) return;
    setScale(scaleKey, { left: number(left), right: number(right) });
    onClose();
  }

  function useDefault() {
    setLeft(scaleText(DEFAULT_SCALES[scaleKey].left));
    setRight(scaleText(DEFAULT_SCALES[scaleKey].right));
  }

  const field =
    "mt-1 block h-12 w-full rounded-lg border-2 border-slate-400 bg-white px-3 font-mono text-base font-bold focus:border-accent focus:outline-none";

  return (
    <div className="fixed inset-0 z-30 flex items-end justify-center bg-slate-900/60 p-4 sm:items-center">
      <form
        role="dialog"
        aria-modal="true"
        aria-labelledby="scale-title"
        className="w-full max-w-sm rounded-lg bg-white p-4"
        onSubmit={(e) => {
          e.preventDefault();
          apply();
        }}
      >
        <h2 id="scale-title" className="text-lg font-bold">
          {meta.label} scale
        </h2>
        <p className="mt-1 text-sm text-slate-700">
          {meta.log ? "Logarithmic scale. " : ""}
          The scale is used for every well. Swap the two numbers to reverse
          the track.
        </p>
        <div className="mt-3 grid grid-cols-2 gap-3">
          <label className="block text-sm font-semibold">
            Left ({meta.unit})
            <input
              inputMode="decimal"
              value={left}
              onChange={(e) => setLeft(e.target.value)}
              aria-invalid={Boolean(error)}
              className={field}
            />
          </label>
          <label className="block text-sm font-semibold">
            Right ({meta.unit})
            <input
              inputMode="decimal"
              value={right}
              onChange={(e) => setRight(e.target.value)}
              aria-invalid={Boolean(error)}
              className={field}
            />
          </label>
        </div>
        {error ? (
          <p role="alert" className="mt-2 text-sm font-semibold text-red-800">
            {error}
          </p>
        ) : null}
        <button type="button" onClick={useDefault} className={`${btn.plain} mt-3 w-full`}>
          Use default ({scaleText(DEFAULT_SCALES[scaleKey].left)} to{" "}
          {scaleText(DEFAULT_SCALES[scaleKey].right)})
        </button>
        <div className="mt-3 grid grid-cols-2 gap-3">
          <button type="button" onClick={onClose} className={btn.plain}>
            Cancel
          </button>
          <button type="submit" disabled={Boolean(error)} className={btn.primary}>
            Apply
          </button>
        </div>
      </form>
    </div>
  );
}
