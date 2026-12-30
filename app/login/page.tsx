"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { Hero } from "@/components/Hero";
import { btn, Notice, Spinner, Strata } from "@/components/ui";
import { createClient } from "@/lib/supabase/client";
import { supabaseConfigured } from "@/lib/supabase/config";

type Mode = "login" | "signup" | "reset";
type Message = { tone: "error" | "success"; title: string; body?: string };

const MIN_PASSWORD = 8;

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

const NETWORK: Message = {
  tone: "error",
  title: "Could not reach the server",
  body: "Check your connection and try again.",
};

export default function LoginPage() {
  const router = useRouter();
  const [mode, setMode] = useState<Mode>("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<Message | null>(null);

  function go(next: Mode) {
    setMode(next);
    setMessage(null);
    setPassword("");
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    const address = email.trim();
    if (!/^\S+@\S+\.\S+$/.test(address)) {
      setMessage({ tone: "error", title: "Enter a valid email address." });
      return;
    }
    if (mode === "login" && password === "") {
      setMessage({ tone: "error", title: "Enter your password." });
      return;
    }
    if (mode === "signup" && password.length < MIN_PASSWORD) {
      setMessage({
        tone: "error",
        title: `Password must be at least ${MIN_PASSWORD} characters.`,
      });
      return;
    }
    if (!supabaseConfigured) return;

    setMessage(null);
    setBusy(true);
    const supabase = createClient();
    const origin = window.location.origin;
    try {
      if (mode === "login") {
        const { error } = await supabase.auth.signInWithPassword({ email: address, password });
        if (error) {
          setMessage(
            error.code === "email_not_confirmed"
              ? {
                  tone: "error",
                  title: "Confirm your email first",
                  body: "Open the link in the email we sent when you signed up.",
                }
              : error.code === "invalid_credentials"
                ? {
                    tone: "error",
                    title: "Wrong email or password",
                    body: "Check both and try again, or reset your password.",
                  }
                : error.status === 429
                  ? {
                      tone: "error",
                      title: "Too many tries",
                      body: "Wait a minute, then try again.",
                    }
                  : NETWORK,
          );
          return;
        }
        router.replace("/wells");
        router.refresh();
        return;
      }

      if (mode === "signup") {
        const { data, error } = await supabase.auth.signUp({
          email: address,
          password,
          options: { emailRedirectTo: `${origin}/auth/confirm` },
        });
        if (error) {
          setMessage(
            error.code === "weak_password"
              ? {
                  tone: "error",
                  title: "Choose a stronger password",
                  body: `Use at least ${MIN_PASSWORD} characters.`,
                }
              : error.code === "user_already_exists"
                ? {
                    tone: "error",
                    title: "This email already has an account",
                    body: "Log in instead, or reset your password.",
                  }
                : error.status === 429
                  ? {
                      tone: "error",
                      title: "Too many tries",
                      body: "Wait a few minutes, then try again.",
                    }
                  : NETWORK,
          );
          return;
        }
        if (data.session) {
          router.replace("/wells");
          router.refresh();
          return;
        }
        // The same message whether or not the email already has an account,
        // so this form cannot be used to find out who has one.
        setMessage({
          tone: "success",
          title: "Check your email",
          body: "Open the link we sent to finish creating your account. If you already have an account, log in instead.",
        });
        setPassword("");
        return;
      }

      const { error } = await supabase.auth.resetPasswordForEmail(address, {
        redirectTo: `${origin}/auth/confirm?next=/reset`,
      });
      if (error && error.status === 429) {
        setMessage({
          tone: "error",
          title: "Too many tries",
          body: "Wait a few minutes, then try again.",
        });
        return;
      }
      setMessage({
        tone: "success",
        title: "Check your email",
        body: "If this email has an account, a link to choose a new password is on its way.",
      });
    } catch {
      setMessage(NETWORK);
    } finally {
      setBusy(false);
    }
  }

  const inputClass =
    "mt-1 block min-h-12 w-full rounded-lg border-2 border-clay bg-white px-3 text-base focus:border-accent focus:outline-none";
  const linkClass =
    "inline-flex min-h-11 items-center gap-2 text-base font-semibold text-accent underline disabled:opacity-50";

  const heading =
    mode === "login" ? "Log in" : mode === "signup" ? "Create your account" : "Reset your password";
  const action =
    mode === "login" ? "Log in" : mode === "signup" ? "Sign up" : "Send reset link";
  const working =
    mode === "login" ? "Logging in…" : mode === "signup" ? "Creating account…" : "Sending…";

  return (
    <main className="mx-auto grid min-h-dvh w-full max-w-md content-center gap-6 px-4 py-6 lg:max-w-5xl lg:grid-cols-[3fr_2fr] lg:items-center">
      <div>
        <Hero />
        <p className="mt-4 text-3xl font-extrabold uppercase tracking-wider text-accent">
          QuickLook
        </p>
        <p className="mt-1 text-slate-700">A fast first look at a well.</p>
      </div>

      <div className="overflow-hidden rounded-xl border border-clay bg-white">
        <div className="bg-accent px-4 py-3 text-white">
          <h1 className="text-base font-extrabold uppercase tracking-wider">{heading}</h1>
        </div>
        <Strata />
        <div className="p-4">
          <form onSubmit={submit} noValidate className="space-y-4">
            {!supabaseConfigured ? (
              <Notice tone="error" title="Login is not connected yet">
                This copy of the app has no Supabase project set. Add the two
                values from .env.example to .env.local and restart.
              </Notice>
            ) : null}
            {message ? (
              <Notice tone={message.tone} title={message.title}>
                {message.body}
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
                disabled={busy}
                className={inputClass}
              />
            </label>

            {mode !== "reset" ? (
              <label className="block text-sm font-semibold">
                Password
                <input
                  type="password"
                  autoComplete={mode === "login" ? "current-password" : "new-password"}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  disabled={busy}
                  className={inputClass}
                />
                {mode === "signup" ? (
                  <span className="mt-1 block font-normal text-slate-600">
                    At least {MIN_PASSWORD} characters.
                  </span>
                ) : null}
              </label>
            ) : null}

            {mode === "login" ? (
              <button
                type="button"
                onClick={() => go("reset")}
                disabled={busy}
                className={linkClass}
              >
                <KeyIcon />
                Forgot password?
              </button>
            ) : null}

            <button
              type="submit"
              disabled={busy || !supabaseConfigured}
              className={`${btn.primary} w-full`}
            >
              {busy ? <Spinner /> : null}
              {busy ? working : action}
            </button>
          </form>

          <button
            type="button"
            onClick={() => go(mode === "login" ? "signup" : "login")}
            disabled={busy}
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
    </main>
  );
}
