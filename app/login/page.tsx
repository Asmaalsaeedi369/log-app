"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { Hero } from "@/components/Hero";
import { btn, DemoStates, Notice, Spinner, Strata } from "@/components/ui";

const DEMO = [
  "normal",
  "loading",
  "wrong password",
  "email already used",
] as const;
type Demo = (typeof DEMO)[number];
type Mode = "login" | "signup" | "reset";

function KeyIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      aria-hidden
      className="size-5"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <circle cx="8" cy="15" r="4" />
      <path d="M11 12 L20 3 M16 7 l3 3 M14 9 l2 2" />
    </svg>
  );
}

export default function LoginPage() {
  const router = useRouter();
  const [mode, setMode] = useState<Mode>("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [fieldError, setFieldError] = useState<string | null>(null);
  const [resetSent, setResetSent] = useState(false);
  const [demo, setDemo] = useState<Demo>("normal");

  const loading = busy || demo === "loading";

  function go(next: Mode) {
    setMode(next);
    setDemo("normal");
    setFieldError(null);
    setResetSent(false);
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    if (!email.includes("@")) {
      setFieldError("Enter a valid email address.");
      return;
    }
    if (mode !== "reset" && password.length < 6) {
      setFieldError("Password must be at least 6 characters.");
      return;
    }
    setFieldError(null);
    setDemo("normal");
    setBusy(true);
    if (mode === "reset") {
      // Stage 1: no email is sent yet.
      setTimeout(() => {
        setBusy(false);
        setResetSent(true);
      }, 700);
      return;
    }
    // Stage 1: no real login. Any email and password goes through.
    setTimeout(() => router.push("/wells"), 700);
  }

  function showDemo(next: Demo) {
    setDemo(next);
    setFieldError(null);
    setResetSent(false);
    if (next === "wrong password") setMode("login");
    if (next === "email already used") setMode("signup");
  }

  const inputClass =
    "mt-1 block min-h-12 w-full rounded-lg border-2 border-clay bg-white px-3 text-base focus:border-accent focus:outline-none";
  const linkClass =
    "inline-flex min-h-11 items-center gap-2 text-base font-semibold text-accent underline disabled:opacity-50";

  const heading =
    mode === "login"
      ? "Log in"
      : mode === "signup"
        ? "Create your account"
        : "Reset your password";
  const action =
    mode === "login"
      ? "Log in"
      : mode === "signup"
        ? "Sign up"
        : "Send reset link";
  const working =
    mode === "login"
      ? "Logging in…"
      : mode === "signup"
        ? "Creating account…"
        : "Sending…";

  return (
    <main className="mx-auto grid min-h-dvh w-full max-w-md content-center gap-6 px-4 py-6 lg:max-w-5xl lg:grid-cols-[3fr_2fr] lg:items-center">
      <div>
        <Hero />
        <p className="mt-4 text-3xl font-extrabold uppercase tracking-wider text-accent">
          QuickLook
        </p>
        <p className="mt-1 text-slate-700">A fast first look at a well.</p>
      </div>

      <div>
        <div className="overflow-hidden rounded-xl border border-clay bg-white">
          <div className="bg-accent px-4 py-3 text-white">
            <h1 className="text-base font-extrabold uppercase tracking-wider">
              {heading}
            </h1>
          </div>
          <Strata />
          <div className="p-4">
            <form onSubmit={submit} noValidate className="space-y-4">
              {demo === "wrong password" ? (
                <Notice tone="error" title="Wrong email or password">
                  Check both and try again, or reset your password.
                </Notice>
              ) : null}
              {demo === "email already used" ? (
                <Notice tone="error" title="This email already has an account">
                  Log in instead, or use a different email.
                </Notice>
              ) : null}
              {fieldError ? <Notice tone="error" title={fieldError} /> : null}
              {resetSent ? (
                <Notice tone="success" title="Check your email">
                  If this email has an account, a reset link is on its way.
                  (Stage 1: no email is really sent yet.)
                </Notice>
              ) : null}

              {mode === "reset" ? (
                <p className="text-slate-700">
                  Enter your email and we will send you a link to choose a new
                  password.
                </p>
              ) : null}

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

              {mode !== "reset" ? (
                <label className="block text-sm font-semibold">
                  Password
                  <input
                    type="password"
                    autoComplete={
                      mode === "login" ? "current-password" : "new-password"
                    }
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    disabled={loading}
                    className={inputClass}
                  />
                </label>
              ) : null}

              {mode === "login" ? (
                <button
                  type="button"
                  onClick={() => go("reset")}
                  disabled={loading}
                  className={linkClass}
                >
                  <KeyIcon />
                  Forgot password?
                </button>
              ) : null}

              <button
                type="submit"
                disabled={loading}
                className={`${btn.primary} w-full`}
              >
                {loading ? <Spinner /> : null}
                {loading ? working : action}
              </button>
            </form>

            <button
              type="button"
              onClick={() => go(mode === "login" ? "signup" : "login")}
              disabled={loading}
              className={`${linkClass} mt-2 justify-center`}
            >
              {mode === "login"
                ? "New here? Create an account"
                : mode === "signup"
                  ? "Already have an account? Log in"
                  : "Back to log in"}
            </button>
          </div>
        </div>

        <p className="mt-4 text-sm text-slate-600">
          Stage 1: there is no real login yet. Any email and a password of 6 or
          more characters will let you in.
        </p>

        <DemoStates options={DEMO} value={demo} onChange={showDemo} />
      </div>
    </main>
  );
}
