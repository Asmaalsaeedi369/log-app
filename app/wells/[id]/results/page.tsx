"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useState } from "react";
import { ExportButtons } from "@/components/ExportButtons";
import { LogPlot } from "@/components/LogPlot";
import { ColourKey, ScaleEditor } from "@/components/ScaleEditor";
import { btn, DemoStates, Notice, SaveState, Shell, Spinner } from "@/components/ui";
import { MATRIX, MATRIX_LIST } from "@/lib/lithology";
import { getComputed, type Computed } from "@/lib/quicklook";
import type { ScaleKey } from "@/lib/scales";
import { useWells } from "@/lib/store";
import {
  DEFAULT_PARAMS,
  fmt,
  PARAM_META,
  validateParams,
  type ParamKey,
} from "@/lib/well";

function StatCard({ label, value, unit }: { label: string; value: string; unit: string }) {
  return (
    <div className="panel p-4">
      <p className="text-sm font-semibold text-slate-700">{label}</p>
      <p className="mt-1 font-mono text-3xl font-bold">
        {value}
        <span className="ml-1 text-base font-semibold text-slate-600">{unit}</span>
      </p>
    </div>
  );
}

const AI_STATES = ["ready", "loading", "error", "done"] as const;
type AiState = (typeof AI_STATES)[number];

function AiSummary({ wellName, results }: { wellName: string; results: Computed }) {
  const [state, setState] = useState<AiState>("ready");

  function explain() {
    setState("loading");
    // Stage 1: no AI call yet. Sample text appears after a short wait.
    setTimeout(() => setState("done"), 1200);
  }

  const count = results.intervals.length;
  const sampleText =
    results.netPay > 0
      ? `${wellName} shows ${fmt(results.netPay, 1)} ft of net pay in ${count} ${count === 1 ? "interval" : "intervals"}. Average porosity is ${fmt(results.avgPhi, 2)} v/v and average water saturation is ${fmt(results.avgSw, 2)} v/v, with an average shale volume of ${fmt(results.avgVsh, 2)} v/v. These are quick-look values and depend on the chosen parameters, especially Rw and the cutoffs.`
      : `${wellName} shows no net pay with the current cutoffs. Either the clean intervals are water-bearing or the rock is too shaly. Check Rw, GR clean, GR shale and the cutoffs before drawing a conclusion.`;

  return (
    <section className="panel p-4">
      <h2 className="text-lg font-bold">AI summary</h2>

      {state === "ready" ? (
        <button type="button" onClick={explain} className={`${btn.secondary} mt-3 w-full`}>
          Explain these results
        </button>
      ) : null}

      {state === "loading" ? (
        <p role="status" className="mt-3 flex min-h-11 items-center gap-2 font-semibold text-slate-700">
          <Spinner /> Writing a summary…
        </p>
      ) : null}

      {state === "error" ? (
        <div className="mt-3">
          <Notice tone="error" title="Could not get a summary">
            <p>Your results are not affected.</p>
            <button type="button" onClick={explain} className={`${btn.plain} mt-3`}>
              Retry
            </button>
          </Notice>
        </div>
      ) : null}

      {state === "done" ? (
        <div className="mt-3">
          <p className="inline-block rounded-full border border-slate-500 px-3 py-1 text-sm font-semibold">
            AI-generated. Check before use.
          </p>
          <p className="mt-3 leading-relaxed">{sampleText}</p>
          <p className="mt-3 text-sm text-slate-600">
            Stage 1: this is fixed sample text. The real AI is connected in
            Stage 5.
          </p>
          <button type="button" onClick={explain} className={`${btn.plain} mt-3`}>
            Explain again
          </button>
        </div>
      ) : null}

      <DemoStates options={AI_STATES} value={state} onChange={setState} />
    </section>
  );
}

export default function ResultsPage() {
  const { id } = useParams<{ id: string }>();
  const { wells, status, scales, saving, setParams, setMatrix } = useWells();
  const [editingScale, setEditingScale] = useState<ScaleKey | null>(null);
  const well = wells.find((w) => w.id === id);
  const [zoneId, setZoneId] = useState<string | null>(null);
  // Text being typed that is not valid yet, keyed by "zone:param".
  const [drafts, setDrafts] = useState<Record<string, string>>({});

  if (!well) {
    return (
      <Shell title={status === "loading" ? "Loading…" : "Well not found"} backHref="/wells">
        {status === "loading" ? (
          <p role="status" className="py-8 text-center font-semibold text-slate-700">
            Loading well…
          </p>
        ) : (
          <Notice tone="error" title="This well does not exist">
            <Link href="/wells" className={`${btn.plain} mt-3`}>
              Back to My Wells
            </Link>
          </Notice>
        )}
      </Shell>
    );
  }

  const results = getComputed(well);
  const noPay = results.netPay === 0;
  const zone = well.zones.find((z) => z.id === zoneId) ?? well.zones[0];

  // Check each draft against the formation's other values.
  const errors: Partial<Record<ParamKey, string>> = {};
  for (const { key } of PARAM_META) {
    const text = drafts[`${zone.id}:${key}`];
    if (text === undefined) continue;
    const value = text.trim() === "" ? NaN : Number(text);
    const message = validateParams({ ...zone.params, [key]: value })[key];
    if (message) errors[key] = message;
  }
  const invalid = Object.keys(errors).length > 0;

  function commit(key: ParamKey, value: number): boolean {
    const candidate = { ...zone.params, [key]: value };
    const problems = validateParams(candidate);
    // A change to one value can only be saved if the whole set stays valid.
    if (Object.keys(problems).length > 0) return false;
    setParams(well!.id, zone.id, { [key]: value });
    return true;
  }

  function typeValue(key: ParamKey, text: string) {
    setDrafts((d) => ({ ...d, [`${zone.id}:${key}`]: text }));
    const value = text.trim() === "" ? NaN : Number(text);
    if (Number.isFinite(value)) commit(key, value);
  }

  function clearDraft(key: ParamKey) {
    setDrafts((d) => {
      const next = { ...d };
      delete next[`${zone.id}:${key}`];
      return next;
    });
  }

  function stepValue(key: ParamKey, direction: 1 | -1) {
    const meta = PARAM_META.find((p) => p.key === key)!;
    const next = Number((zone.params[key] + direction * meta.step).toFixed(meta.decimals));
    if (commit(key, next)) clearDraft(key);
    else setDrafts((d) => ({ ...d, [`${zone.id}:${key}`]: next.toFixed(meta.decimals) }));
  }

  function reset() {
    setParams(well!.id, zone.id, { ...DEFAULT_PARAMS, rhoMa: MATRIX[zone.matrix].rhoMa });
    setDrafts({});
  }

  return (
    <Shell title={`${well.name} results`} backHref={`/wells/${well.id}`} wide>
      <div className="grid gap-4 lg:grid-cols-2 lg:items-start">
        <div className="space-y-4">
          {invalid ? (
            <Notice tone="error" title="A parameter is not valid">
              Fix the highlighted parameter. The results use the last valid
              value.
            </Notice>
          ) : null}
          {noPay ? (
            <Notice tone="info" title="No pay found">
              No depth passes all three cutoffs. You can change a cutoff in
              Parameters, or drag it on the log.
            </Notice>
          ) : null}

          <p className="text-sm font-bold uppercase tracking-wide text-accent">Whole well</p>
          <div className="grid grid-cols-2 gap-3">
            <div className="col-span-2">
              <StatCard label="Net pay" value={fmt(results.netPay, 1)} unit="ft" />
            </div>
            <StatCard label="Average PHIT (total)" value={fmt(results.avgPhit, 2)} unit="v/v" />
            <StatCard label="Average PHIE (effective)" value={fmt(results.avgPhi, 2)} unit="v/v" />
            <StatCard label="Average Sw" value={fmt(results.avgSw, 2)} unit="v/v" />
            <StatCard label="Average Vsh" value={fmt(results.avgVsh, 2)} unit="v/v" />
          </div>
          <p className="text-sm text-slate-600">Averages are over pay samples only.</p>

          <section className="panel p-4">
            <h2 className="text-lg font-bold">Results by formation</h2>
            <p className="mt-1 text-sm text-slate-600">
              Each formation is calculated with its own parameters. Tap one to
              see and change them.
            </p>
            <ul className="mt-2 divide-y divide-slate-300">
              {results.zones.map((z) => (
                <li key={z.id}>
                  <button
                    type="button"
                    aria-pressed={z.id === zone.id}
                    onClick={() => setZoneId(z.id)}
                    className={`block w-full rounded-lg px-2 py-3 text-left hover:bg-hi-soft focus-visible:outline-2 focus-visible:outline-accent ${
                      z.id === zone.id ? "bg-accent-soft" : ""
                    }`}
                  >
                    <span className="flex items-baseline justify-between gap-3">
                      <span className="min-w-0 break-words font-bold">{z.name}</span>
                      <span className="shrink-0 font-mono text-lg font-bold text-accent">
                        {fmt(z.netPay, 1)} ft
                      </span>
                    </span>
                    <span className="block font-mono text-sm text-slate-700">
                      {fmt(z.top, 1)}–{fmt(z.base, 1)} ft
                    </span>
                    {z.netPay > 0 ? (
                      <span className="mt-1 grid grid-cols-4 gap-1 font-mono text-sm">
                        <span>PHIT {fmt(z.avgPhit, 2)}</span>
                        <span>PHIE {fmt(z.avgPhi, 2)}</span>
                        <span>Sw {fmt(z.avgSw, 2)}</span>
                        <span>Vsh {fmt(z.avgVsh, 2)}</span>
                      </span>
                    ) : (
                      <span className="mt-1 block text-sm text-slate-700">No pay</span>
                    )}
                  </button>
                </li>
              ))}
            </ul>
          </section>

          <section className="panel p-4">
            <h2 className="text-lg font-bold">Interpretation</h2>
            <p className="mb-2 mt-1 text-sm text-slate-600">
              Formation names, lithology with fluids, shale volume, total and
              effective porosity, and water saturation against depth. Drag an
              amber handle to change a cutoff. Tap a scale to change its
              numbers, or a formation name to see its parameters.
            </p>
            <ColourKey />
            <div className="mt-2">
              <LogPlot
                well={well}
                computed={results}
                scales={scales}
                mode="interpretation"
                onParams={(zId, patch) => setParams(well.id, zId, patch)}
                onEditScale={setEditingScale}
                onEditZone={setZoneId}
              />
            </div>
          </section>

          <section className="panel p-4">
            <h2 className="text-lg font-bold">Pay intervals</h2>
            {noPay ? (
              <p className="mt-2 text-slate-700">None.</p>
            ) : (
              <ul className="mt-2 divide-y divide-slate-300">
                {results.intervals.map((p) => (
                  <li key={p.top} className="flex items-baseline justify-between gap-3 py-3">
                    <div>
                      <p className="font-mono font-bold">
                        {fmt(p.top, 1)}–{fmt(p.base, 1)} ft
                      </p>
                      <p className="text-sm font-semibold text-slate-700">{p.zone}</p>
                      <p className="font-mono text-sm text-slate-700">
                        PHIT {fmt(p.phit, 2)} · PHIE {fmt(p.phi, 2)} · Sw {fmt(p.sw, 2)} · Vsh {fmt(p.vsh, 2)} v/v · {p.fluid}
                      </p>
                    </div>
                    <p className="shrink-0 font-mono text-lg font-bold text-accent">
                      {fmt(p.thickness, 1)} ft
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="panel p-4">
            <h2 className="text-lg font-bold">Export</h2>
            <p className="mb-3 mt-1 text-sm text-slate-600">
              Vsh, PHIT, PHIE, Sw and lithology for the whole log, with the
              formations and parameters used.
            </p>
            <ExportButtons well={well} />
          </section>

          <AiSummary key={well.id} wellName={well.name} results={results} />
        </div>

        <section className="panel p-4">
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-lg font-bold">Parameters</h2>
            <button type="button" onClick={reset} className={`${btn.plain} px-3 text-sm`}>
              Reset formation
            </button>
          </div>
          <p className="mt-1 text-sm text-slate-600">
            Each formation has its own values. Changes recalculate immediately.
          </p>
          <p className="mt-2 font-semibold">
            Showing: <span className="text-accent">{zone.name}</span>
          </p>
          <SaveState state={saving} />

          <div role="group" aria-label="Formation" className="mt-3 flex flex-wrap gap-2">
            {well.zones.map((z) => (
              <button
                key={z.id}
                type="button"
                aria-pressed={z.id === zone.id}
                onClick={() => setZoneId(z.id)}
                className={`min-h-11 rounded-full border-2 px-4 text-sm font-semibold ${
                  z.id === zone.id
                    ? "border-accent bg-accent text-white"
                    : "border-clay bg-white text-slate-900 hover:bg-hi-soft"
                }`}
              >
                {z.name}
              </button>
            ))}
          </div>

          <p className="mt-4 font-semibold">Rock (matrix)</p>
          <div role="group" aria-label="Rock" className="mt-1 grid grid-cols-3 gap-2">
            {MATRIX_LIST.map((matrix) => (
              <button
                key={matrix}
                type="button"
                aria-pressed={zone.matrix === matrix}
                onClick={() => {
                  setMatrix(well.id, zone.id, matrix);
                  setDrafts({});
                }}
                className={`min-h-11 rounded-lg border-2 px-1 text-sm font-semibold ${
                  zone.matrix === matrix
                    ? "border-accent bg-accent text-white"
                    : "border-clay bg-white text-slate-900 hover:bg-hi-soft"
                }`}
              >
                {MATRIX[matrix].label}
              </button>
            ))}
          </div>
          <p className="mt-1 text-sm text-slate-600">
            Sets the matrix density and the neutron correction. Salt and
            anhydrite are found automatically from density and neutron.
          </p>

          <ul className="mt-2 divide-y divide-slate-300">
            {PARAM_META.map((p) => {
              const error = errors[p.key];
              const draft = drafts[`${zone.id}:${p.key}`];
              return (
                <li key={p.key} className="py-3">
                  <div className="flex items-center gap-3">
                    <label htmlFor={`param-${p.key}`} className="min-w-0 flex-1">
                      <span className="block font-semibold">{p.label}</span>
                      <span className="block font-mono text-sm text-slate-600">{p.unit}</span>
                    </label>
                    <div className="flex shrink-0 items-center gap-1">
                      <button
                        type="button"
                        aria-label={`Decrease ${p.label}`}
                        onClick={() => stepValue(p.key, -1)}
                        className="inline-flex size-11 items-center justify-center rounded-lg border-2 border-clay text-2xl font-bold hover:bg-hi-soft"
                      >
                        −
                      </button>
                      <input
                        id={`param-${p.key}`}
                        inputMode="decimal"
                        value={draft ?? zone.params[p.key].toFixed(p.decimals)}
                        onChange={(e) => typeValue(p.key, e.target.value)}
                        onBlur={() => {
                          if (!error) clearDraft(p.key);
                        }}
                        aria-invalid={Boolean(error)}
                        className={`h-11 w-20 rounded-lg border-2 bg-white text-center font-mono text-base font-bold focus:outline-none ${
                          error
                            ? "border-red-700 text-red-800"
                            : "border-clay focus:border-accent"
                        }`}
                      />
                      <button
                        type="button"
                        aria-label={`Increase ${p.label}`}
                        onClick={() => stepValue(p.key, 1)}
                        className="inline-flex size-11 items-center justify-center rounded-lg border-2 border-clay text-2xl font-bold hover:bg-hi-soft"
                      >
                        +
                      </button>
                    </div>
                  </div>
                  {error ? (
                    <p role="alert" className="mt-1 text-right text-sm font-semibold text-red-800">
                      {error}
                    </p>
                  ) : null}
                </li>
              );
            })}
          </ul>
        </section>
      </div>

      {editingScale ? (
        <ScaleEditor
          key={editingScale}
          scaleKey={editingScale}
          onClose={() => setEditingScale(null)}
        />
      ) : null}
    </Shell>
  );
}
