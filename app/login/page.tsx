"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { btn, DemoStates, Notice, Spinner } from "@/components/ui";

const DEMO = ["normal", "loading", "wrong password", "email already used"] as const;
type Demo = (typeof DEMO)[number];

export default function LoginPage() {
  const router = useRouter();
  const [mode, setMode] = useState<"login" | "signup">("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [fieldError, setFieldError] = useState<string | null>(null);
  const [demo, setDemo] = useState<Demo>("normal");

  const loading = busy || demo === "loading";
  const isLogin = mode === "login";

  function submit(event: FormEvent) {
    event.preventDefault();
    if (!email.includes("@")) {
      setFieldError("Enter a valid email address.");
      return;
    }
    if (password.length < 6) {
      setFieldError("Password must be at least 6 characters.");
      return;
    }
    setFieldError(null);
    setDemo("normal");
    setBusy(true);
    // Stage 1: no real login. Any email and password goes through.
    setTimeout(() => router.push("/wells"), 700);
  }

  function showDemo(next: Demo) {
    setDemo(next);
    setFieldError(null);
    if (next === "wrong password") setMode("login");
    if (next === "email already used") setMode("signup");
  }

  function switchMode() {
    setMode(isLogin ? "signup" : "login");
    setDemo("normal");
    setFieldError(null);
  }

  const inputClass =
    "mt-1 block min-h-12 w-full rounded-lg border-2 border-slate-400 bg-white px-3 text-base focus:border-accent focus:outline-none";

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-md flex-col justify-center px-4 py-8">
      <p className="text-3xl font-bold text-accent">QuickLook</p>
      <p className="mt-1 text-slate-700">A fast first look at a well.</p>

      <h1 className="mt-8 text-xl font-bold">
        {isLogin ? "Log in" : "Create your account"}
      </h1>

      <form onSubmit={submit} noValidate className="mt-4 space-y-4">
        {demo === "wrong password" ? (
          <Notice tone="error" title="Wrong email or password">
            Check both and try again.
          </Notice>
        ) : null}
        {demo === "email already used" ? (
          <Notice tone="error" title="This email already has an account">
            Log in instead, or use a different email.
          </Notice>
        ) : null}
        {fieldError ? <Notice tone="error" title={fieldError} /> : null}

        <label className="block text-sm font-semibold">
          Email
          <input
            type="email"
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            disabled={loading}
            className={inputClass}
          />
        </label>
        <label className="block text-sm font-semibold">
          Password
          <input
            type="password"
            autoComplete={isLogin ? "current-password" : "new-password"}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            disabled={loading}
            className={inputClass}
          />
        </label>

        <button type="submit" disabled={loading} className={`${btn.primary} w-full`}>
          {loading ? <Spinner /> : null}
          {loading
            ? isLogin
              ? "Logging in…"
              : "Creating account…"
            : isLogin
              ? "Log in"
              : "Sign up"}
        </button>
      </form>

      <button
        type="button"
        onClick={switchMode}
        disabled={loading}
        className="mt-2 min-h-11 text-base font-semibold text-accent underline disabled:opacity-50"
      >
        {isLogin ? "New here? Create an account" : "Already have an account? Log in"}
      </button>

      <p className="mt-4 text-sm text-slate-600">
        Stage 1: there is no real login yet. Any email and a password of 6 or
        more characters will let you in.
      </p>

      <DemoStates options={DEMO} value={demo} onChange={showDemo} />
    </main>
  );
}
