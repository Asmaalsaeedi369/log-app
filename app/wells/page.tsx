"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { btn, DemoStates, Notice, Shell } from "@/components/ui";
import { getComputed } from "@/lib/quicklook";
import { useWells } from "@/lib/store";
import { fmt } from "@/lib/well";

const DEMO = ["normal", "loading", "empty", "error"] as const;
type Demo = (typeof DEMO)[number];

export default function WellsPage() {
  const router = useRouter();
  const { wells, status, addSampleWell } = useWells();
  const [adding, setAdding] = useState(false);
  const [sampleFailed, setSampleFailed] = useState(false);
  const [demo, setDemo] = useState<Demo>("normal");

  const loading = status === "loading" || demo === "loading";
  const failed = status === "error" || demo === "error";
  const list = demo === "empty" ? [] : wells;

  async function trySample() {
    setAdding(true);
    setSampleFailed(false);
    try {
      const id = await addSampleWell();
      router.push(`/wells/${id}`);
    } catch {
      setSampleFailed(true);
    } finally {
      setAdding(false);
    }
  }

  return (
    <Shell
      title="My Wells"
      wide
      action={
        <Link href="/login" className={`${btn.plain} px-3 text-sm`}>
          Log out
        </Link>
      }
    >
      <div className="grid gap-3 sm:grid-cols-2">
        <Link href="/upload" className={btn.primary}>
          Upload wells
        </Link>
        <button type="button" onClick={trySample} disabled={adding} className={btn.secondary}>
          {adding ? "Loading sample…" : "Try a sample well"}
        </button>
      </div>

      {sampleFailed ? (
        <div className="mt-3">
          <Notice tone="error" title="Could not load the sample well">
            Check your connection and try again.
          </Notice>
        </div>
      ) : null}

      <div className="mt-5">
        {loading ? (
          <ul aria-label="Loading wells" className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {[0, 1, 2].map((i) => (
              <li
                key={i}
                className="h-28 animate-pulse rounded-lg border border-slate-300 bg-slate-200"
              />
            ))}
          </ul>
        ) : failed ? (
          <Notice tone="error" title="Could not load your wells">
            <p>Check your connection and try again.</p>
            <button
              type="button"
              onClick={() => (demo === "error" ? setDemo("normal") : window.location.reload())}
              className={`${btn.plain} mt-3`}
            >
              Try again
            </button>
          </Notice>
        ) : list.length === 0 ? (
          <div className="rounded-lg border-2 border-dashed border-slate-400 bg-white px-4 py-10 text-center">
            <p className="text-lg font-bold">No wells yet</p>
            <p className="mt-1 text-slate-700">
              Upload LAS files, or try a sample well to see how it works.
            </p>
          </div>
        ) : (
          <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {list.map((well) => {
              const netPay = getComputed(well).netPay;
              return (
                <li key={well.id}>
                  <Link
                    href={`/wells/${well.id}`}
                    className="block rounded-lg border border-slate-300 bg-white p-4 hover:border-accent focus-visible:outline-2 focus-visible:outline-accent"
                  >
                    <p className="truncate text-lg font-bold">{well.name}</p>
                    <p className="mt-1 font-mono text-sm text-slate-700">
                      {fmt(well.top, 0)}–{fmt(well.base, 0)} ft
                    </p>
                    {netPay > 0 ? (
                      <span className="mt-3 inline-block rounded-full bg-accent px-3 py-1 text-sm font-semibold text-white">
                        Net pay {fmt(netPay, 1)} ft
                      </span>
                    ) : (
                      <span className="mt-3 inline-block rounded-full border border-slate-500 px-3 py-1 text-sm font-semibold text-slate-700">
                        No pay
                      </span>
                    )}
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      <DemoStates options={DEMO} value={demo} onChange={setDemo} />
    </Shell>
  );
}
