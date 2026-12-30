"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { btn, Notice, Shell, Spinner } from "@/components/ui";
import { createClient } from "@/lib/supabase/client";

const MIN_PASSWORD = 8;

// Reached from the link in the "reset your password" email. The link signs
// the user in, and this page lets them choose a new password.
export default function ResetPage() {
  const router = useRouter();
  const [password, setPassword] = useState("");
  const [again, setAgain] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (password.length < MIN_PASSWORD) {
      setError(`Password must be at least ${MIN_PASSWORD} characters.`);
      return;
    }
    if (password !== again) {
      setError("The two passwords are not the same.");
      return;
    }
    setError(null);
    setBusy(true);
    try {
      const { error: failed } = await createClient().auth.updateUser({ password });
      if (failed) {
        setError(
          failed.code === "same_password"
            ? "Choose a password you have not used before."
            : failed.code === "weak_password"
              ? `Choose a stronger password of at least ${MIN_PASSWORD} characters.`
              : "Could not change the password. Ask for a new reset link and try again.",
        );
        return;
      }
      setDone(true);
    } catch {
      setError("Could not reach the server. Check your connection and try again.");
    } finally {
      setBusy(false);
    }
  }

  const inputClass =
    "mt-1 block min-h-12 w-full rounded-lg border-2 border-clay bg-white px-3 text-base focus:border-accent focus:outline-none";

  return (
    <Shell title="New password">
      {done ? (
        <Notice tone="success" title="Password changed">
          <button
            type="button"
            onClick={() => router.replace("/wells")}
            className={`${btn.primary} mt-2`}
          >
            Go to my wells
          </button>
        </Notice>
      ) : (
        <form onSubmit={submit} noValidate className="panel space-y-4 p-4">
          {error ? <Notice tone="error" title={error} /> : null}
          <label className="block text-sm font-semibold">
            New password
            <input
              type="password"
              autoComplete="new-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              disabled={busy}
              className={inputClass}
            />
            <span className="mt-1 block font-normal text-slate-600">
              At least {MIN_PASSWORD} characters.
            </span>
          </label>
          <label className="block text-sm font-semibold">
            Repeat new password
            <input
              type="password"
              autoComplete="new-password"
              value={again}
              onChange={(e) => setAgain(e.target.value)}
              disabled={busy}
              className={inputClass}
            />
          </label>
          <button type="submit" disabled={busy} className={`${btn.primary} w-full`}>
            {busy ? <Spinner /> : null}
            {busy ? "Saving…" : "Save new password"}
          </button>
        </form>
      )}
    </Shell>
  );
}
