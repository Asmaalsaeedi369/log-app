"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { btn, DemoStates, Notice, Shell } from "@/components/ui";
import { fmt } from "@/lib/sample-data";
import { useWells } from "@/lib/store";

const DEMO = ["normal", "loading", "empty", "error"] as const;
type Demo = (typeof DEMO)[number];

export default function WellsPage() {
  const router = useRouter();
  const { wells, addSampleWell } = useWells();
  const [firstLoad, setFirstLoad] = useState(true);
  const [demo, setDemo] = useState<Demo>("normal");

  // Stage 1: a short pretend load, so the loading state is visible.
  useEffect(() => {
    const timer = setTimeout(() => setFirstLoad(false), 500);
    return () => clearTimeout(timer);
  }, []);

  const loading = firstLoad || demo === "loading";
  const list = demo === "empty" ? [] : wells;

  function trySample() {
    const id = addSampleWell();
    router.push(`/wells/${id}`);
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
          Upload well
        </Link>
        <button type="button" onClick={trySample} className={btn.secondary}>
          Try a sample well
        </button>
      </div>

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
        ) : demo === "error" ? (
          <Notice tone="error" title="Could not load your wells">
            <p>Check your connection and try again.</p>
            <button
              type="button"
              onClick={() => setDemo("normal")}
              className={`${btn.plain} mt-3`}
            >
              Try again
            </button>
          </Notice>
        ) : list.length === 0 ? (
          <div className="rounded-lg border-2 border-dashed border-slate-400 bg-white px-4 py-10 text-center">
            <p className="text-lg font-bold">No wells yet</p>
            <p className="mt-1 text-slate-700">
              Upload a LAS file, or try a sample well to see how it works.
            </p>
          </div>
        ) : (
          <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {list.map((well) => (
              <li key={well.id}>
                <Link
                  href={`/wells/${well.id}`}
                  className="block rounded-lg border border-slate-300 bg-white p-4 hover:border-accent focus-visible:outline-2 focus-visible:outline-accent"
                >
                  <p className="truncate text-lg font-bold">{well.name}</p>
                  <p className="mt-1 font-mono text-sm text-slate-700">
                    {fmt(well.top, 0)}–{fmt(well.base, 0)} m
                  </p>
                  {well.results.netPay > 0 ? (
                    <span className="mt-3 inline-block rounded-full bg-accent px-3 py-1 text-sm font-semibold text-white">
                      Net pay {fmt(well.results.netPay, 1)} m
                    </span>
                  ) : (
                    <span className="mt-3 inline-block rounded-full border border-slate-500 px-3 py-1 text-sm font-semibold text-slate-700">
                      No pay
                    </span>
                  )}
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>

      <DemoStates options={DEMO} value={demo} onChange={setDemo} />
    </Shell>
  );
}
