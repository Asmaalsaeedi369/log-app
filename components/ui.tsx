import Link from "next/link";
import type { ReactNode } from "react";

const base =
  "inline-flex min-h-11 items-center justify-center gap-2 rounded-lg px-4 text-base font-bold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:cursor-not-allowed disabled:opacity-50";

export const btn = {
  primary: `${base} border-2 border-hi-dark bg-hi text-accent-dark hover:bg-hi-dark`,
  secondary: `${base} border-2 border-accent bg-white text-accent hover:bg-accent-soft`,
  danger: `${base} border-2 border-red-700 bg-white text-red-700 hover:bg-red-50`,
  dangerSolid: `${base} bg-red-700 text-white hover:bg-red-800`,
  plain: `${base} border-2 border-clay bg-white text-slate-900 hover:bg-hi-soft`,
};

// Three thin rock layers under the header.
export function Strata() {
  return (
    <div aria-hidden>
      <div className="h-1 bg-hi" />
      <div className="h-1 bg-[#c9a472]" />
      <div className="h-1 bg-[#6b4a2f]" />
    </div>
  );
}

export function Shell({
  title,
  backHref,
  action,
  wide = false,
  children,
}: {
  title: string;
  backHref?: string;
  action?: ReactNode;
  wide?: boolean;
  children: ReactNode;
}) {
  const width = wide ? "max-w-5xl" : "max-w-3xl";
  return (
    <div className="flex min-h-dvh flex-col">
      <header className="sticky top-0 z-20 bg-accent text-white">
        <div className={`mx-auto flex h-14 w-full items-center gap-2 px-4 ${width}`}>
          {backHref ? (
            <Link
              href={backHref}
              aria-label="Back"
              className="-ml-2 inline-flex size-11 items-center justify-center rounded-lg text-3xl leading-none text-white hover:bg-accent-dark"
            >
              ‹
            </Link>
          ) : null}
          <h1 className="min-w-0 flex-1 truncate text-base font-extrabold uppercase tracking-wider">
            {title}
          </h1>
          {action}
        </div>
        <Strata />
      </header>
      <main className={`mx-auto w-full flex-1 px-4 py-4 ${width}`}>{children}</main>
    </div>
  );
}

export function Notice({
  tone,
  title,
  children,
}: {
  tone: "error" | "info" | "success";
  title: string;
  children?: ReactNode;
}) {
  const styles = {
    error: "border-red-700 bg-red-50 text-red-900",
    info: "border-hi-dark bg-hi-soft text-slate-900",
    success: "border-accent bg-accent-soft text-slate-900",
  }[tone];
  return (
    <div
      role={tone === "error" ? "alert" : "status"}
      className={`rounded-lg border-l-4 px-4 py-3 ${styles}`}
    >
      <p className="font-semibold">{title}</p>
      {children ? <div className="mt-1 text-sm">{children}</div> : null}
    </div>
  );
}

// A short line that says whether changes to formations have been saved.
export function SaveState({ state }: { state: "saved" | "saving" | "error" }) {
  if (state === "error") {
    return (
      <p role="alert" className="text-sm font-semibold text-red-800">
        Could not save your last change. Check your connection; it will be
        tried again with your next change.
      </p>
    );
  }
  return (
    <p role="status" className="text-sm text-slate-600">
      {state === "saving" ? "Saving…" : "All changes saved"}
    </p>
  );
}

export function Spinner() {
  return (
    <span
      aria-hidden
      className="inline-block size-5 animate-spin rounded-full border-2 border-current border-t-transparent"
    />
  );
}

// Lets you preview each state of the AI summary until the real AI is
// connected in Stage 5.
export function DemoStates<T extends string>({
  options,
  value,
  onChange,
}: {
  options: readonly T[];
  value: T;
  onChange: (next: T) => void;
}) {
  return (
    <section className="mt-8 rounded-lg border-2 border-dashed border-clay p-3">
      <p className="text-sm font-semibold text-slate-700">
        Preview: show a state
      </p>
      <div className="mt-2 flex flex-wrap gap-2">
        {options.map((option) => (
          <button
            key={option}
            type="button"
            aria-pressed={option === value}
            onClick={() => onChange(option)}
            className={`min-h-11 rounded-full border-2 px-4 text-sm font-semibold ${
              option === value
                ? "border-slate-900 bg-slate-900 text-white"
                : "border-clay bg-white text-slate-900 hover:bg-hi-soft"
            }`}
          >
            {option}
          </button>
        ))}
      </div>
    </section>
  );
}
