"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { btn, Notice, Shell } from "@/components/ui";
import { getComputed } from "@/lib/quicklook";
import { useWells } from "@/lib/store";
import { fmt } from "@/lib/well";

export default function WellsPage() {
  const router = useRouter();
  const { wells, status, email, skipped, reload, signOut, addSampleWell } = useWells();
  const [leaving, setLeaving] = useState(false);
  const [adding, setAdding] = useState(false);
  const [sampleFailed, setSampleFailed] = useState(false);

  const loading = status === "loading";
  const failed = status === "error";
  const list = wells;

  async function logOut() {
    setLeaving(true);
    try {
      await signOut();
    } finally {
      // The store has already cleared this user's wells from memory.
      router.replace("/login");
      router.refresh();
    }
  }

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
        <button
          type="button"
          onClick={logOut}
          disabled={leaving}
          className={`${btn.plain} px-3 text-sm`}
        >
          {leaving ? "Logging out…" : "Log out"}
        </button>
      }
    >
      {email ? (
        <p className="mb-3 truncate text-sm text-slate-700">
          Signed in as <span className="font-semibold">{email}</span>
        </p>
      ) : null}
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
          <Notice tone="error" title="Could not save the sample well">
            Check your connection and try again.
          </Notice>
        </div>
      ) : null}

      {skipped > 0 && !loading && !failed ? (
        <div className="mt-3">
          <Notice
            tone="error"
            title={skipped === 1 ? "1 well could not be opened" : `${skipped} wells could not be opened`}
          >
            Its file could not be read from storage. The other wells are shown.
          </Notice>
        </div>
      ) : null}

      <div className="mt-5">
        {loading ? (
          <ul aria-label="Loading wells" className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {[0, 1, 2].map((i) => (
              <li
                key={i}
                className="h-28 animate-pulse rounded-lg border border-clay bg-slate-200"
              />
            ))}
          </ul>
        ) : failed ? (
          <Notice tone="error" title="Could not load your wells">
            <p>Check your connection and try again.</p>
            <button
              type="button"
              onClick={reload}
              className={`${btn.plain} mt-3`}
            >
              Try again
            </button>
          </Notice>
        ) : list.length === 0 ? (
          <div className="rounded-lg border-2 border-dashed border-clay bg-white px-4 py-10 text-center">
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
                    className="panel block p-4 focus-visible:outline-2 focus-visible:outline-accent"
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

    </Shell>
  );
}
