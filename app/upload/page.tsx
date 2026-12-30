"use client";

import Link from "next/link";
import { useRef, useState, type ChangeEvent } from "react";
import { btn, DemoStates, Notice, Shell, Spinner } from "@/components/ui";
import { useWells } from "@/lib/store";

const REQUIRED = ["DEPT", "GR", "RT", "RHOB", "NPHI"];
const MAX_BYTES = 5 * 1024 * 1024;

const STATES = [
  "nothing chosen",
  "ready",
  "uploading",
  "not a LAS file",
  "file over 5 MB",
  "missing curve",
  "success",
] as const;
type Status = (typeof STATES)[number];

export default function UploadPage() {
  const { addUploadedWell } = useWells();
  const input = useRef<HTMLInputElement>(null);
  const [status, setStatus] = useState<Status>("nothing chosen");
  const [fileName, setFileName] = useState<string | null>(null);
  const [savedId, setSavedId] = useState<string | null>(null);

  function choose(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;
    setFileName(file.name);
    setSavedId(null);
    if (!/\.las$/i.test(file.name)) setStatus("not a LAS file");
    else if (file.size > MAX_BYTES) setStatus("file over 5 MB");
    else setStatus("ready");
  }

  function save() {
    if (!fileName) return;
    setStatus("uploading");
    setTimeout(() => {
      setSavedId(addUploadedWell(fileName));
      setStatus("success");
    }, 900);
  }

  function showDemo(next: Status) {
    setStatus(next);
    setSavedId(null);
    if (next === "nothing chosen") setFileName(null);
    else if (next === "not a LAS file") setFileName("notes.pdf");
    else if (!fileName || !/\.las$/i.test(fileName)) setFileName("my-well.las");
  }

  const missing = status === "missing curve" ? ["NPHI"] : [];
  const showCurves =
    status === "ready" ||
    status === "uploading" ||
    status === "missing curve" ||
    status === "success";
  const uploading = status === "uploading";

  return (
    <Shell title="Upload well" backHref="/wells">
      <div className="space-y-4">
        <div className="rounded-lg border border-slate-300 bg-white p-4">
          <p className="font-semibold">LAS file</p>
          <p className="mt-1 text-sm text-slate-700">
            LAS 2.0, unwrapped, depth in metres, up to 5 MB.
          </p>
          <input
            ref={input}
            type="file"
            accept=".las"
            onChange={choose}
            className="sr-only"
            id="las-file"
          />
          <button
            type="button"
            disabled={uploading}
            onClick={() => input.current?.click()}
            className={`${btn.secondary} mt-3 w-full`}
          >
            {fileName ? "Choose a different file" : "Choose LAS file"}
          </button>
          {fileName ? (
            <p className="mt-3 break-all font-mono text-sm">
              <span className="font-sans font-semibold">File: </span>
              {fileName}
            </p>
          ) : null}
        </div>

        {status === "not a LAS file" ? (
          <Notice tone="error" title="This is not a LAS file">
            Choose a file that ends in .las.
          </Notice>
        ) : null}
        {status === "file over 5 MB" ? (
          <Notice tone="error" title="This file is over 5 MB">
            Choose a smaller LAS file. The limit is 5 MB.
          </Notice>
        ) : null}

        {showCurves ? (
          <div className="rounded-lg border border-slate-300 bg-white p-4">
            <p className="font-semibold">Detected curves</p>
            <ul className="mt-3 flex flex-wrap gap-2">
              {REQUIRED.map((curve) =>
                missing.includes(curve) ? (
                  <li
                    key={curve}
                    className="rounded-full border-2 border-dashed border-red-700 px-3 py-1 font-mono text-sm font-semibold text-red-800"
                  >
                    {curve} missing
                  </li>
                ) : (
                  <li
                    key={curve}
                    className="rounded-full bg-slate-900 px-3 py-1 font-mono text-sm font-semibold text-white"
                  >
                    {curve}
                  </li>
                ),
              )}
            </ul>
            <p className="mt-3 text-sm text-slate-600">
              Stage 1: the file is not read yet, so these chips are sample
              values.
            </p>
          </div>
        ) : null}

        {status === "missing curve" ? (
          <Notice tone="error" title={`Missing curve: ${missing.join(", ")}`}>
            QuickLook needs DEPT, GR, RT, RHOB and NPHI. Add the missing curve
            and upload again.
          </Notice>
        ) : null}

        {status === "success" ? (
          <Notice tone="success" title="Well saved">
            <Link
              href={savedId ? `/wells/${savedId}` : "/wells"}
              className={`${btn.primary} mt-2`}
            >
              {savedId ? "View well" : "Back to My Wells"}
            </Link>
          </Notice>
        ) : (
          <button
            type="button"
            onClick={save}
            disabled={status !== "ready"}
            className={`${btn.primary} w-full`}
          >
            {uploading ? <Spinner /> : null}
            {uploading ? "Uploading…" : "Save well"}
          </button>
        )}
      </div>

      <DemoStates options={STATES} value={status} onChange={showDemo} />
    </Shell>
  );
}
