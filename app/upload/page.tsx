"use client";

import Link from "next/link";
import { useRef, useState, type ChangeEvent } from "react";
import { btn, Notice, Shell, Spinner } from "@/components/ui";
import { LasError, parseLas, type ParsedLas } from "@/lib/las";
import { BAD_TEST_FILES, SAMPLE_FILES, useWells } from "@/lib/store";

const MAX_BYTES = 5 * 1024 * 1024;

type Item = {
  fileName: string;
  text: string;
  parsed: ParsedLas | null;
  error: { title: string; help: string } | null;
};

async function check(file: File): Promise<Item> {
  const fail = (title: string, help: string): Item => ({
    fileName: file.name,
    text: "",
    parsed: null,
    error: { title, help },
  });
  if (!/\.las$/i.test(file.name)) {
    return fail("Not a LAS file", "Choose a file that ends in .las.");
  }
  if (file.size > MAX_BYTES) {
    return fail("File is over 5 MB", "Choose a smaller LAS file. The limit is 5 MB.");
  }
  try {
    const text = await file.text();
    return { fileName: file.name, text, parsed: parseLas(text, file.name), error: null };
  } catch (error) {
    if (error instanceof LasError) {
      if (error.kind === "missing-curve") {
        return fail(error.message, "QuickLook needs DEPT, GR, RT, RHOB and NPHI.");
      }
      if (error.kind === "not-las") {
        return fail("Not a LAS file", "The file content is not in LAS format.");
      }
      return fail(error.message, "Use an unwrapped LAS 2.0 file.");
    }
    return fail("Could not read this file", "Try exporting the LAS file again.");
  }
}

export default function UploadPage() {
  const { addParsedWells } = useWells();
  const input = useRef<HTMLInputElement>(null);
  const [items, setItems] = useState<Item[]>([]);
  const [busy, setBusy] = useState<"reading" | "saving" | null>(null);
  const [savedIds, setSavedIds] = useState<string[] | null>(null);
  const [failed, setFailed] = useState<string[]>([]);

  async function choose(event: ChangeEvent<HTMLInputElement>) {
    const files = Array.from(event.target.files ?? []);
    event.target.value = ""; // so the same files can be chosen again
    if (files.length === 0) return;
    setSavedIds(null);
    setFailed([]);
    setBusy("reading");
    const checked = await Promise.all(files.map(check));
    // Keep earlier files, replacing any with the same name.
    setItems((current) => [
      ...current.filter((old) => !checked.some((c) => c.fileName === old.fileName)),
      ...checked,
    ]);
    setBusy(null);
  }

  function remove(fileName: string) {
    setItems((current) => current.filter((item) => item.fileName !== fileName));
  }

  const good = items.filter((item) => item.parsed);
  const bad = items.length - good.length;

  async function save() {
    setBusy("saving");
    setFailed([]);
    try {
      // Each file goes to your private storage, and a row is added for it.
      const result = await addParsedWells(
        good.map((item) => ({ parsed: item.parsed!, fileName: item.fileName, text: item.text })),
      );
      if (result.ids.length > 0) setSavedIds(result.ids);
      setFailed(result.failed);
      // Keep the files that failed so they can be tried again.
      setItems((current) => current.filter((item) => result.failed.includes(item.fileName)));
    } catch {
      setFailed(good.map((item) => item.fileName));
    } finally {
      setBusy(null);
    }
  }

  return (
    <Shell title="Upload wells" backHref="/wells">
      <div className="space-y-4">
        <div className="panel p-4">
          <p className="font-semibold">LAS files</p>
          <p className="mt-1 text-sm text-slate-700">
            You can choose several files at once. LAS 2.0, unwrapped, depth in
            feet, up to 5 MB each.
          </p>
          <input
            ref={input}
            id="las-files"
            type="file"
            accept=".las"
            multiple
            onChange={choose}
            className="sr-only"
          />
          <button
            type="button"
            disabled={busy !== null}
            onClick={() => input.current?.click()}
            className={`${btn.secondary} mt-3 w-full`}
          >
            {busy === "reading" ? <Spinner /> : null}
            {busy === "reading"
              ? "Reading files…"
              : items.length > 0
                ? "Add more files"
                : "Choose LAS files"}
          </button>
        </div>

        {items.length > 0 ? (
          <ul className="space-y-3">
            {items.map((item) => (
              <li
                key={item.fileName}
                className={`rounded-lg border bg-white p-4 ${
                  item.error ? "border-l-4 border-red-700" : "border-clay"
                }`}
              >
                <div className="flex items-start gap-2">
                  <p className="min-w-0 flex-1 break-all font-mono text-sm font-bold">
                    {item.fileName}
                  </p>
                  <button
                    type="button"
                    aria-label={`Remove ${item.fileName}`}
                    disabled={busy !== null}
                    onClick={() => remove(item.fileName)}
                    className="-mr-2 -mt-2 inline-flex size-11 shrink-0 items-center justify-center rounded-lg text-xl text-slate-700 hover:bg-hi-soft"
                  >
                    ×
                  </button>
                </div>
                {item.parsed ? (
                  <>
                    <p className="font-mono text-sm text-slate-700">
                      {item.parsed.name} · {item.parsed.top.toFixed(0)}–
                      {item.parsed.base.toFixed(0)} ft ·{" "}
                      {item.parsed.formations.length || 1} formation
                      {item.parsed.formations.length > 1 ? "s" : ""}
                    </p>
                    <ul aria-label="Detected curves" className="mt-2 flex flex-wrap gap-2">
                      {item.parsed.found.map((curve) => (
                        <li
                          key={curve}
                          className="rounded-full bg-slate-900 px-3 py-1 font-mono text-sm font-semibold text-white"
                        >
                          {curve}
                        </li>
                      ))}
                    </ul>
                  </>
                ) : (
                  <div role="alert" className="text-red-900">
                    <p className="font-semibold">{item.error!.title}</p>
                    <p className="text-sm">{item.error!.help}</p>
                  </div>
                )}
              </li>
            ))}
          </ul>
        ) : null}

        {failed.length > 0 ? (
          <Notice
            tone="error"
            title={failed.length === 1 ? "1 file was not saved" : `${failed.length} files were not saved`}
          >
            Check your connection and press Save again.
          </Notice>
        ) : null}

        {savedIds ? (
          <Notice
            tone="success"
            title={savedIds.length === 1 ? "Well saved" : `${savedIds.length} wells saved`}
          >
            <Link
              href={savedIds.length === 1 ? `/wells/${savedIds[0]}` : "/wells"}
              className={`${btn.primary} mt-2`}
            >
              {savedIds.length === 1 ? "View well" : "View my wells"}
            </Link>
          </Notice>
        ) : null}

        {items.length > 0 ? (
          <>
            {bad > 0 ? (
              <p className="text-sm font-semibold text-red-800">
                {bad} file{bad > 1 ? "s" : ""} cannot be saved and will be skipped.
              </p>
            ) : null}
            <button
              type="button"
              onClick={save}
              disabled={good.length === 0 || busy !== null}
              className={`${btn.primary} w-full`}
            >
              {busy === "saving" ? <Spinner /> : null}
              {busy === "saving"
                ? "Uploading…"
                : good.length === 1
                  ? "Save well"
                  : `Save ${good.length} wells`}
            </button>
          </>
        ) : null}

        <details className="panel p-4">
          <summary className="min-h-11 cursor-pointer py-2 font-semibold">
            Test files (synthetic)
          </summary>
          <p className="mt-1 text-sm text-slate-700">
            Download these, then choose them above. All data is made up.
          </p>
          <p className="mt-3 text-sm font-semibold">Good wells</p>
          <ul>
            {SAMPLE_FILES.map((name) => (
              <li key={name}>
                <a
                  href={`/samples/${name}`}
                  download
                  className="flex min-h-11 items-center font-mono text-sm text-accent underline"
                >
                  {name}
                </a>
              </li>
            ))}
          </ul>
          <p className="mt-3 text-sm font-semibold">Files that should be rejected</p>
          <ul>
            {BAD_TEST_FILES.map((name) => (
              <li key={name}>
                <a
                  href={`/samples/${name}`}
                  download
                  className="flex min-h-11 items-center font-mono text-sm text-accent underline"
                >
                  {name}
                </a>
              </li>
            ))}
          </ul>
        </details>
      </div>
    </Shell>
  );
}
