"use client";

import { useState } from "react";
import { btn, Notice, Spinner } from "@/components/ui";
import { buildLas } from "@/lib/export-las";
import { getComputed } from "@/lib/quicklook";
import type { Well } from "@/lib/well";

function download(blob: Blob, fileName: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

// Downloads the calculated curves (Vsh, PHIE, Sw, lithology) for the whole
// log, as a LAS file or as a PDF report.
export function ExportButtons({ well }: { well: Well }) {
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const baseName = `${well.name.replace(/[^\w-]+/g, "_")}_quicklook`;

  function exportLas() {
    setFailed(false);
    try {
      const las = buildLas(well, getComputed(well));
      download(new Blob([las], { type: "text/plain" }), `${baseName}.las`);
    } catch {
      setFailed(true);
    }
  }

  async function exportPdf() {
    setFailed(false);
    setBusy(true);
    try {
      // Loaded only when needed, to keep the app small.
      const { buildPdf } = await import("@/lib/export-pdf");
      download(buildPdf(well, getComputed(well)).output("blob"), `${baseName}.pdf`);
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div>
      <div className="grid grid-cols-2 gap-3">
        <button type="button" onClick={exportPdf} disabled={busy} className={btn.secondary}>
          {busy ? <Spinner /> : null}
          {busy ? "Making PDF…" : "Export PDF"}
        </button>
        <button type="button" onClick={exportLas} className={btn.secondary}>
          Export LAS
        </button>
      </div>
      {failed ? (
        <div className="mt-2">
          <Notice tone="error" title="Could not create the file">
            Try again.
          </Notice>
        </div>
      ) : null}
    </div>
  );
}
