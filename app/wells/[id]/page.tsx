"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useState } from "react";
import { LogPlot } from "@/components/LogPlot";
import { btn, Notice, Shell } from "@/components/ui";
import { fmt, type Sample } from "@/lib/sample-data";
import { useWells } from "@/lib/store";

function Reading({ label, value, unit }: { label: string; value: string; unit: string }) {
  return (
    <div className="min-w-0">
      <p className="text-xs font-semibold text-slate-600">{label}</p>
      <p className="font-mono text-base font-bold leading-tight">{value}</p>
      <p className="font-mono text-xs text-slate-600">{unit}</p>
    </div>
  );
}

export default function WellViewPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const { wells, deleteWell } = useWells();
  const well = wells.find((w) => w.id === id);
  const [selected, setSelected] = useState<Sample | null>(null);
  const [confirming, setConfirming] = useState(false);

  if (!well) {
    return (
      <Shell title="Well not found" backHref="/wells">
        <Notice tone="error" title="This well does not exist">
          <p>It may have been deleted. In Stage 1, wells also reset when the page is refreshed.</p>
          <Link href="/wells" className={`${btn.plain} mt-3`}>
            Back to My Wells
          </Link>
        </Notice>
      </Shell>
    );
  }

  function remove() {
    deleteWell(well!.id);
    router.push("/wells");
  }

  return (
    <Shell title={well.name} backHref="/wells">
      <p className="font-mono text-sm text-slate-700">
        {fmt(well.top, 0)}–{fmt(well.base, 0)} m · {well.fileName}
      </p>

      <div className="mt-3 grid grid-cols-2 gap-3">
        <Link href={`/wells/${well.id}/results`} className={btn.primary}>
          Results
        </Link>
        <button type="button" onClick={() => setConfirming(true)} className={btn.danger}>
          Delete well
        </button>
      </div>

      <p className="mt-4 flex items-center gap-2 text-sm text-slate-700">
        <span className="inline-block h-4 w-6 rounded-sm border border-slate-500 bg-[#99f6e4]" />
        Shaded = pay interval. Tap the log to read values at a depth.
      </p>

      <div className="mt-2 pb-28">
        <LogPlot well={well} selected={selected} onSelect={setSelected} />
      </div>

      {selected ? (
        <div className="fixed inset-x-0 bottom-0 z-20 border-t-2 border-slate-900 bg-white">
          <div className="mx-auto flex max-w-3xl items-center gap-2 px-4 py-2">
            <div className="grid flex-1 grid-cols-5 gap-1">
              <Reading label="Depth" value={fmt(selected.depth, 1)} unit="m" />
              <Reading label="GR" value={fmt(selected.gr, 0)} unit="API" />
              <Reading label="RT" value={fmt(selected.rt, 1)} unit="ohm.m" />
              <Reading label="RHOB" value={fmt(selected.rhob, 2)} unit="g/cc" />
              <Reading label="NPHI" value={fmt(selected.nphi, 2)} unit="v/v" />
            </div>
            <button
              type="button"
              aria-label="Close readout"
              onClick={() => setSelected(null)}
              className="inline-flex size-11 shrink-0 items-center justify-center rounded-lg border-2 border-slate-400 text-xl"
            >
              ×
            </button>
          </div>
          {selected.pay ? (
            <p className="bg-accent px-4 py-1 text-center text-sm font-semibold text-white">
              Pay at this depth
            </p>
          ) : null}
        </div>
      ) : null}

      {confirming ? (
        <div className="fixed inset-0 z-30 flex items-end justify-center bg-slate-900/60 p-4 sm:items-center">
          <div
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="delete-title"
            className="w-full max-w-sm rounded-lg bg-white p-4"
          >
            <h2 id="delete-title" className="text-lg font-bold">
              Delete {well.name}?
            </h2>
            <p className="mt-1 text-slate-700">
              The well and its file will be removed. This cannot be undone.
            </p>
            <div className="mt-4 grid grid-cols-2 gap-3">
              <button type="button" onClick={() => setConfirming(false)} className={btn.plain}>
                Cancel
              </button>
              <button type="button" onClick={remove} className={btn.dangerSolid}>
                Delete
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </Shell>
  );
}
