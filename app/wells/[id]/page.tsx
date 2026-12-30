"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useState } from "react";
import { LogPlot } from "@/components/LogPlot";
import { btn, Notice, Shell } from "@/components/ui";
import { getComputed } from "@/lib/quicklook";
import { useWells } from "@/lib/store";
import { fmt } from "@/lib/well";

function Reading({ label, value, unit }: { label: string; value: string; unit: string }) {
  return (
    <div className="min-w-0">
      <p className="text-[11px] font-semibold text-slate-600">{label}</p>
      <p className="font-mono text-sm font-bold leading-tight">{value}</p>
      <p className="font-mono text-[11px] text-slate-600">{unit}</p>
    </div>
  );
}

function MiniStat({ label, value, unit }: { label: string; value: string; unit: string }) {
  return (
    <div className="rounded-lg border border-slate-300 bg-white px-2 py-2">
      <p className="text-xs font-semibold text-slate-700">{label}</p>
      <p className="font-mono text-lg font-bold leading-tight">
        {value}
        <span className="ml-1 text-xs font-semibold text-slate-600">{unit}</span>
      </p>
    </div>
  );
}

export default function WellViewPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const { wells, status, deleteWell, setParams, addFormationTop } = useWells();
  const well = wells.find((w) => w.id === id);
  const [selected, setSelected] = useState<number | null>(null);
  const [confirming, setConfirming] = useState(false);

  if (!well) {
    if (status === "loading") {
      return (
        <Shell title="Loading well…" backHref="/wells">
          <p role="status" className="py-8 text-center font-semibold text-slate-700">
            Loading well…
          </p>
        </Shell>
      );
    }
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

  const computed = getComputed(well);
  const c = well.curves;
  const i = selected;
  const zoneName = i === null ? "" : well.zones[computed.zoneIndex[i]].name;

  function remove() {
    deleteWell(well!.id);
    router.push("/wells");
  }

  return (
    <Shell title={well.name} backHref="/wells" wide>
      <p className="font-mono text-sm text-slate-700">
        {fmt(well.top, 0)}–{fmt(well.base, 0)} ft · {well.fileName}
      </p>

      <div className="mt-3 grid grid-cols-2 gap-3">
        <Link href={`/wells/${well.id}/results`} className={btn.primary}>
          Results
        </Link>
        <button type="button" onClick={() => setConfirming(true)} className={btn.danger}>
          Delete well
        </button>
      </div>

      <div className="mt-3 grid grid-cols-4 gap-2">
        <MiniStat label="Net pay" value={fmt(computed.netPay, 1)} unit="ft" />
        <MiniStat label="Avg PHIE" value={fmt(computed.avgPhi, 2)} unit="v/v" />
        <MiniStat label="Avg Sw" value={fmt(computed.avgSw, 2)} unit="v/v" />
        <MiniStat label="Avg Vsh" value={fmt(computed.avgVsh, 2)} unit="v/v" />
      </div>

      <p className="mt-3 text-sm text-slate-700">
        <span className="mr-1 inline-block h-3 w-5 border border-slate-500 bg-[#99f6e4] align-middle" />
        Pay. Drag a green handle sideways to change that formation&apos;s
        GR clean, GR shale or cutoff. Tap the log to read values. Scroll
        sideways for more tracks.
      </p>

      <div className="mt-2 pb-40">
        <LogPlot
          well={well}
          computed={computed}
          selected={selected}
          onSelect={setSelected}
          onParams={(zoneId, patch) => setParams(well.id, zoneId, patch)}
        />
      </div>

      {i !== null ? (
        <div className="fixed inset-x-0 bottom-0 z-20 border-t-2 border-slate-900 bg-white">
          <div className="mx-auto max-w-5xl px-4 py-2">
            <div className="flex flex-wrap items-center justify-end gap-x-2">
              <p className="min-w-0 basis-full truncate text-sm font-bold sm:flex-1 sm:basis-0">
                {fmt(c.depth[i], 1)} ft · {zoneName}
                {computed.pay[i] ? (
                  <span className="ml-2 rounded-full bg-accent px-2 py-0.5 text-xs text-white">
                    Pay
                  </span>
                ) : null}
              </p>
              <button
                type="button"
                onClick={() => addFormationTop(well.id, c.depth[i])}
                className={`${btn.plain} min-h-11 px-3 text-sm`}
              >
                Add formation top here
              </button>
              <button
                type="button"
                aria-label="Close readout"
                onClick={() => setSelected(null)}
                className="inline-flex size-11 shrink-0 items-center justify-center rounded-lg border-2 border-slate-400 text-xl"
              >
                ×
              </button>
            </div>
            <div className="mt-1 grid grid-cols-5 gap-x-2 gap-y-1 sm:grid-cols-10">
              <Reading label="GR" value={fmt(c.gr[i], 0)} unit="API" />
              <Reading label="RT" value={fmt(c.rt[i], 1)} unit="ohm.m" />
              <Reading label="RHOB" value={fmt(c.rhob[i], 2)} unit="g/cc" />
              <Reading label="NPHI" value={fmt(c.nphi[i], 2)} unit="v/v" />
              <Reading label="DT" value={fmt(c.dt?.[i], 0)} unit="us/ft" />
              <Reading label="CALI" value={fmt(c.cali?.[i], 1)} unit="in" />
              <Reading label="BS" value={fmt(c.bs?.[i], 1)} unit="in" />
              <Reading label="Vsh" value={fmt(computed.vsh[i], 2)} unit="v/v" />
              <Reading label="PHIE" value={fmt(computed.phie[i], 2)} unit="v/v" />
              <Reading label="Sw" value={fmt(computed.sw[i], 2)} unit="v/v" />
            </div>
          </div>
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
