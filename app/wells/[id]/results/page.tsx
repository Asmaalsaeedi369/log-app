"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useState } from "react";
import { btn, DemoStates, Notice, Shell, Spinner } from "@/components/ui";
import { fmt, type Results } from "@/lib/sample-data";
import { useWells } from "@/lib/store";

type ParamKey =
  | "grClean"
  | "grShale"
  | "rhoMa"
  | "rhoFl"
  | "a"
  | "m"
  | "n"
  | "rw"
  | "vshCut"
  | "phiCut"
  | "swCut";

const PARAMS: {
  key: ParamKey;
  label: string;
  unit: string;
  step: number;
  decimals: number;
  initial: number;
}[] = [
  { key: "vshCut", label: "Vsh cutoff (max)", unit: "v/v", step: 0.05, decimals: 2, initial: 0.4 },
  { key: "phiCut", label: "Porosity cutoff (min)", unit: "v/v", step: 0.01, decimals: 2, initial: 0.1 },
  { key: "swCut", label: "Sw cutoff (max)", unit: "v/v", step: 0.05, decimals: 2, initial: 0.5 },
  { key: "grClean", label: "GR clean", unit: "API", step: 5, decimals: 0, initial: 20 },
  { key: "grShale", label: "GR shale", unit: "API", step: 5, decimals: 0, initial: 120 },
  { key: "rhoMa", label: "Matrix density", unit: "g/cc", step: 0.01, decimals: 2, initial: 2.65 },
  { key: "rhoFl", label: "Fluid density", unit: "g/cc", step: 0.01, decimals: 2, initial: 1.0 },
  { key: "rw", label: "Rw", unit: "ohm.m", step: 0.01, decimals: 2, initial: 0.05 },
  { key: "a", label: "a", unit: "no unit", step: 0.1, decimals: 1, initial: 1 },
  { key: "m", label: "m", unit: "no unit", step: 0.1, decimals: 1, initial: 2 },
  { key: "n", label: "n", unit: "no unit", step: 0.1, decimals: 1, initial: 2 },
];

type Values = Record<ParamKey, string>;

const DEFAULTS = Object.fromEntries(
  PARAMS.map((p) => [p.key, p.initial.toFixed(p.decimals)]),
) as Values;

function validate(values: Values): Partial<Record<ParamKey, string>> {
  const errors: Partial<Record<ParamKey, string>> = {};
  const num = {} as Record<ParamKey, number>;
  for (const p of PARAMS) {
    const text = values[p.key].trim();
    const n = Number(text);
    num[p.key] = n;
    if (text === "" || !Number.isFinite(n)) errors[p.key] = "Enter a number.";
    else if (n <= 0) errors[p.key] = "Must be greater than 0.";
  }
  for (const key of ["vshCut", "phiCut", "swCut"] as const) {
    if (!errors[key] && num[key] > 1) errors[key] = "Must be between 0 and 1.";
  }
  if (!errors.grShale && !errors.grClean && num.grShale <= num.grClean) {
    errors.grShale = "Must be greater than GR clean.";
  }
  if (!errors.rhoMa && !errors.rhoFl && num.rhoMa <= num.rhoFl) {
    errors.rhoMa = "Must be greater than fluid density.";
  }
  return errors;
}

function StatCard({ label, value, unit }: { label: string; value: string; unit: string }) {
  return (
    <div className="rounded-lg border border-slate-300 bg-white p-4">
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

function AiSummary({ wellName, results }: { wellName: string; results: Results }) {
  const [state, setState] = useState<AiState>("ready");

  function explain() {
    setState("loading");
    // Stage 1: no AI call yet. Sample text appears after a short wait.
    setTimeout(() => setState("done"), 1200);
  }

  const sampleText =
    results.netPay > 0
      ? `${wellName} shows ${fmt(results.netPay, 1)} m of net pay in ${results.intervals.length} ${results.intervals.length === 1 ? "interval" : "intervals"}. Average porosity is ${fmt(results.avgPhi, 2)} v/v and average water saturation is ${fmt(results.avgSw, 2)} v/v, with low shale volume (${fmt(results.avgVsh, 2)} v/v). These are quick-look values and depend on the chosen parameters, especially Rw and the cutoffs.`
      : `${wellName} shows no net pay with the current cutoffs. Either the clean intervals are water-bearing or the rock is too shaly. Check Rw and the cutoffs before drawing a conclusion.`;

  return (
    <section className="rounded-lg border border-slate-300 bg-white p-4">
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
  const { wells } = useWells();
  const well = wells.find((w) => w.id === id);
  const [values, setValues] = useState<Values>(DEFAULTS);

  if (!well) {
    return (
      <Shell title="Well not found" backHref="/wells">
        <Notice tone="error" title="This well does not exist">
          <Link href="/wells" className={`${btn.plain} mt-3`}>
            Back to My Wells
          </Link>
        </Notice>
      </Shell>
    );
  }

  const results = well.results;
  const errors = validate(values);
  const invalid = Object.keys(errors).length > 0;
  const noPay = results.netPay === 0;

  function setValue(key: ParamKey, text: string) {
    setValues((current) => ({ ...current, [key]: text }));
  }

  function stepValue(key: ParamKey, direction: 1 | -1) {
    const p = PARAMS.find((x) => x.key === key)!;
    const current = Number(values[key]);
    const start = Number.isFinite(current) ? current : p.initial;
    setValue(key, (start + direction * p.step).toFixed(p.decimals));
  }

  return (
    <Shell title={`${well.name} results`} backHref={`/wells/${well.id}`} wide>
      <div className="grid gap-4 lg:grid-cols-2 lg:items-start">
        <div className="space-y-4">
          {invalid ? (
            <Notice tone="error" title="A parameter is not valid">
              Fix the highlighted parameter. The results below use the last
              valid values.
            </Notice>
          ) : null}
          {noPay ? (
            <Notice tone="info" title="No pay found">
              No depth passes all three cutoffs. You can relax a cutoff in
              Parameters.
            </Notice>
          ) : null}

          <div className="grid grid-cols-2 gap-3">
            <StatCard label="Net pay" value={fmt(results.netPay, 1)} unit="m" />
            <StatCard label="Average porosity" value={fmt(results.avgPhi, 2)} unit="v/v" />
            <StatCard label="Average Sw" value={fmt(results.avgSw, 2)} unit="v/v" />
            <StatCard label="Average Vsh" value={fmt(results.avgVsh, 2)} unit="v/v" />
          </div>
          <p className="text-sm text-slate-600">Averages are over pay samples only.</p>

          <section className="rounded-lg border border-slate-300 bg-white p-4">
            <h2 className="text-lg font-bold">Pay intervals</h2>
            {noPay ? (
              <p className="mt-2 text-slate-700">None.</p>
            ) : (
              <ul className="mt-2 divide-y divide-slate-300">
                {results.intervals.map((p) => (
                  <li key={p.top} className="flex items-baseline justify-between gap-3 py-3">
                    <div>
                      <p className="font-mono font-bold">
                        {fmt(p.top, 1)}–{fmt(p.base, 1)} m
                      </p>
                      <p className="font-mono text-sm text-slate-700">
                        PHIE {fmt(p.phi, 2)} · Sw {fmt(p.sw, 2)} · Vsh {fmt(p.vsh, 2)} v/v
                      </p>
                    </div>
                    <p className="shrink-0 font-mono text-lg font-bold text-accent">
                      {fmt(p.thickness, 1)} m
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <AiSummary key={well.id} wellName={well.name} results={results} />
        </div>

        <section className="rounded-lg border border-slate-300 bg-white p-4">
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-lg font-bold">Parameters</h2>
            <button
              type="button"
              onClick={() => setValues(DEFAULTS)}
              className={`${btn.plain} px-3 text-sm`}
            >
              Reset
            </button>
          </div>
          <p className="mt-1 text-sm text-slate-600">
            Stage 1: the steppers work and are checked, but the numbers are
            fixed samples. Live recalculation arrives in Stage 2.
          </p>

          <ul className="mt-2 divide-y divide-slate-300">
            {PARAMS.map((p) => {
              const error = errors[p.key];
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
                        className="inline-flex size-11 items-center justify-center rounded-lg border-2 border-slate-400 text-2xl font-bold hover:bg-slate-100"
                      >
                        −
                      </button>
                      <input
                        id={`param-${p.key}`}
                        inputMode="decimal"
                        value={values[p.key]}
                        onChange={(e) => setValue(p.key, e.target.value)}
                        aria-invalid={Boolean(error)}
                        className={`h-11 w-20 rounded-lg border-2 bg-white text-center font-mono text-base font-bold focus:outline-none ${
                          error
                            ? "border-red-700 text-red-800"
                            : "border-slate-400 focus:border-accent"
                        }`}
                      />
                      <button
                        type="button"
                        aria-label={`Increase ${p.label}`}
                        onClick={() => stepValue(p.key, 1)}
                        className="inline-flex size-11 items-center justify-center rounded-lg border-2 border-slate-400 text-2xl font-bold hover:bg-slate-100"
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
    </Shell>
  );
}
