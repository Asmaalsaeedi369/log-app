"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useState } from "react";
import { ExportButtons } from "@/components/ExportButtons";
import { LogPlot } from "@/components/LogPlot";
import { ColourKey, ScaleEditor } from "@/components/ScaleEditor";
import { btn, Notice, SaveState, Shell } from "@/components/ui";
import { MATRIX, MATRIX_LIST } from "@/lib/lithology";
import { getComputed } from "@/lib/quicklook";
import type { ScaleKey } from "@/lib/scales";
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
    <div className="panel px-2 py-2">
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
  const {
    wells,
    status,
    scales,
    saving,
    deleteWell,
    setParams,
    setMatrix,
    addFormationTop,
    renameZone,
    removeZone,
    moveTop,
  } = useWells();
  const well = wells.find((w) => w.id === id);
  const [selected, setSelected] = useState<number | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [deleteFailed, setDeleteFailed] = useState(false);
  const [editingZone, setEditingZone] = useState<string | null>(null);
  const [editingScale, setEditingScale] = useState<ScaleKey | null>(null);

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
          <p>It may have been deleted, or it belongs to another account.</p>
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

  // What the pore space holds at the selected depth.
  const fluid =
    i === null || computed.sw[i] === null || !computed.phie[i]
      ? ""
      : computed.sw[i]! >= 0.995
        ? "Water"
        : computed.gas[i]
          ? "Gas"
          : "Oil";

  const editing = well.zones.find((z) => z.id === editingZone);
  const editingIsFirst = editing?.id === well.zones[0].id;

  async function remove() {
    setDeleting(true);
    setDeleteFailed(false);
    try {
      await deleteWell(well!.id);
      router.push("/wells");
    } catch {
      setDeleteFailed(true);
      setDeleting(false);
    }
  }

  return (
    <Shell title={well.name} backHref="/wells" wide>
      <p className="font-mono text-sm text-slate-700">
        {fmt(well.top, 0)}–{fmt(well.base, 0)} ft · {well.fileName}
      </p>

      <SaveState state={saving} />

      <div className="mt-3 grid grid-cols-2 gap-3">
        <Link href={`/wells/${well.id}/results`} className={btn.primary}>
          Results
        </Link>
        <button type="button" onClick={() => setConfirming(true)} className={btn.danger}>
          Delete well
        </button>
      </div>

      <div className="mt-3">
        <ExportButtons well={well} />
      </div>

      <div className="mt-3 grid grid-cols-4 gap-2">
        <MiniStat label="Net pay" value={fmt(computed.netPay, 1)} unit="ft" />
        <MiniStat label="Avg PHIE" value={fmt(computed.avgPhi, 2)} unit="v/v" />
        <MiniStat label="Avg Sw" value={fmt(computed.avgSw, 2)} unit="v/v" />
        <MiniStat label="Avg Vsh" value={fmt(computed.avgVsh, 2)} unit="v/v" />
      </div>

      <div className="mt-3">
        <ColourKey />
      </div>

      <p className="mt-2 text-sm text-slate-700">
        Drag an amber handle sideways to change that formation&apos;s
        GR clean, GR shale or cutoff. Tap the Formation track to add a top;
        drag a top to move it. Tap a scale in a track header to change its
        numbers. Tap the log to read values. Scroll sideways for more tracks.
      </p>

      <div className="mt-2 pb-40">
        <LogPlot
          well={well}
          computed={computed}
          scales={scales}
          onEditScale={setEditingScale}
          selected={selected}
          onSelect={setSelected}
          onParams={(zoneId, patch) => setParams(well.id, zoneId, patch)}
          onAddTop={(depth) => setEditingZone(addFormationTop(well.id, depth))}
          onEditZone={setEditingZone}
          onMoveTop={(zoneId, depth) => moveTop(well.id, zoneId, depth)}
        />
      </div>

      {i !== null ? (
        <div className="fixed inset-x-0 bottom-0 z-20 border-t-4 border-accent bg-white">
          <div className="mx-auto max-w-5xl px-4 py-2">
            <div className="flex items-center gap-2">
              <p className="min-w-0 flex-1 truncate text-sm font-bold">
                {fmt(c.depth[i], 1)} ft · {zoneName}
                {fluid ? <span className="ml-2 font-semibold">· {fluid}</span> : null}
              {computed.pay[i] ? (
                  <span className="ml-2 rounded-full bg-accent px-2 py-0.5 text-xs text-white">
                    Pay
                  </span>
                ) : null}
              </p>
              <button
                type="button"
                aria-label="Close readout"
                onClick={() => setSelected(null)}
                className="inline-flex size-11 shrink-0 items-center justify-center rounded-lg border-2 border-clay text-xl"
              >
                ×
              </button>
            </div>
            <div className="mt-1 grid grid-cols-6 gap-x-2 gap-y-1 sm:grid-cols-12">
              <Reading label="GR" value={fmt(c.gr[i], 0)} unit="API" />
              {c.kth ? <Reading label="KTH" value={fmt(c.kth[i], 0)} unit="API" /> : null}
              <Reading label="RS" value={fmt(c.rs?.[i], 1)} unit="ohm.m" />
              <Reading label="RM" value={fmt(c.rm?.[i], 1)} unit="ohm.m" />
              <Reading label="RT" value={fmt(c.rt[i], 1)} unit="ohm.m" />
              <Reading label="RHOB" value={fmt(c.rhob[i], 2)} unit="g/cc" />
              <Reading label="NPHI" value={fmt(c.nphi[i], 2)} unit="v/v" />
              <Reading label="DT" value={fmt(c.dt?.[i], 0)} unit="us/ft" />
              <Reading label="CALI" value={fmt(c.cali?.[i], 1)} unit="in" />
              <Reading label="BS" value={fmt(c.bs?.[i], 1)} unit="in" />
              <Reading label="Vsh" value={fmt(computed.vsh[i], 2)} unit="v/v" />
              <Reading label="PHIT" value={fmt(computed.phit[i], 2)} unit="v/v" />
              <Reading label="PHIE" value={fmt(computed.phie[i], 2)} unit="v/v" />
              <Reading label="Sw" value={fmt(computed.sw[i], 2)} unit="v/v" />
            </div>
          </div>
        </div>
      ) : null}

      {editing ? (
        <div className="fixed inset-0 z-30 flex items-end justify-center bg-slate-900/60 p-4 sm:items-center">
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="formation-title"
            className="w-full max-w-sm rounded-lg bg-white p-4"
          >
            <h2 id="formation-title" className="text-lg font-bold">
              Formation
            </h2>
            <p className="mt-1 font-mono text-sm text-slate-700">
              Top at {fmt(editing.top, 1)} ft
              {editingIsFirst ? " (top of the log)" : ""}
            </p>
            <label className="mt-3 block text-sm font-semibold">
              Name
              <input
                value={editing.name}
                onChange={(e) => renameZone(well.id, editing.id, e.target.value)}
                className="mt-1 block min-h-12 w-full rounded-lg border-2 border-clay bg-white px-3 text-base focus:border-accent focus:outline-none"
              />
            </label>
            <p className="mt-3 text-sm font-semibold">Rock (matrix)</p>
            <div role="group" aria-label="Rock" className="mt-1 grid grid-cols-3 gap-2">
              {MATRIX_LIST.map((matrix) => (
                <button
                  key={matrix}
                  type="button"
                  aria-pressed={editing.matrix === matrix}
                  onClick={() => setMatrix(well.id, editing.id, matrix)}
                  className={`min-h-11 rounded-lg border-2 px-1 text-sm font-semibold ${
                    editing.matrix === matrix
                      ? "border-accent bg-accent text-white"
                      : "border-clay bg-white text-slate-900 hover:bg-hi-soft"
                  }`}
                >
                  {MATRIX[matrix].label}
                </button>
              ))}
            </div>
            <p className="mt-1 text-sm text-slate-600">
              Sets the matrix density. Salt and anhydrite are found
              automatically.
            </p>
            <div className="mt-4 grid grid-cols-2 gap-3">
              <button
                type="button"
                disabled={editingIsFirst}
                onClick={() => {
                  removeZone(well.id, editing.id);
                  setEditingZone(null);
                }}
                className={btn.danger}
              >
                Remove top
              </button>
              <button type="button" onClick={() => setEditingZone(null)} className={btn.primary}>
                Done
              </button>
            </div>
            <p className="mt-3 text-sm text-slate-600">
              Removing a top merges this formation into the one above it.
            </p>
          </div>
        </div>
      ) : null}

      {editingScale ? (
        <ScaleEditor
          key={editingScale}
          scaleKey={editingScale}
          onClose={() => setEditingScale(null)}
        />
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
            {deleteFailed ? (
              <p role="alert" className="mt-2 font-semibold text-red-800">
                Could not delete the well. Check your connection and try again.
              </p>
            ) : null}
            <div className="mt-4 grid grid-cols-2 gap-3">
              <button
                type="button"
                disabled={deleting}
                onClick={() => setConfirming(false)}
                className={btn.plain}
              >
                Cancel
              </button>
              <button type="button" disabled={deleting} onClick={remove} className={btn.dangerSolid}>
                {deleting ? "Deleting…" : "Delete"}
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </Shell>
  );
}
