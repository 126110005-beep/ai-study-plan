"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { z } from "zod";
import { createClient } from "@/lib/supabase/client";

type AuthMode = "login" | "signup" | "forgot-password" | "reset-password";

const emailSchema = z.string().email("Enter a valid email address.");
const passwordSchema = z
  .string()
  .min(8, "Password must be at least 8 characters.");

const authSchemas = {
  login: z.object({ email: emailSchema, password: z.string().min(1) }),
  signup: z.object({
    name: z.string().trim().min(1, "Enter your name.").max(100),
    email: emailSchema,
    password: passwordSchema,
  }),
  "forgot-password": z.object({ email: emailSchema }),
  "reset-password": z.object({
    password: passwordSchema,
    confirmPassword: z.string().min(1, "Confirm your password."),
  }),
};

const copy: Record<AuthMode, { title: string; description: string; action: string }> = {
  login: {
    title: "Welcome back",
    description: "Log in to pick up where you left off.",
    action: "Log in",
  },
  signup: {
    title: "Create your account",
    description: "A clear study plan starts with your syllabus.",
    action: "Create account",
  },
  "forgot-password": {
    title: "Reset your password",
    description: "We’ll send a secure password reset link to your email.",
    action: "Send reset link",
  },
  "reset-password": {
    title: "Choose a new password",
    description: "Use at least 8 characters for your new password.",
    action: "Update password",
  },
};

export function AuthForm({
  mode,
  nextPath = "/dashboard",
  initialError,
}: {
  mode: AuthMode;
  nextPath?: string;
  initialError?: string;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(initialError ?? "");
  const [message, setMessage] = useState("");

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setMessage("");

    const formData = new FormData(event.currentTarget);
    const raw = Object.fromEntries(formData.entries());
    const parsed = authSchemas[mode].safeParse(raw);
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "Check the form and try again.");
      return;
    }
    const value = (name: string) => {
      const field = formData.get(name);
      return typeof field === "string" ? field : "";
    };

    setBusy(true);
    try {
      const supabase = createClient();
      const origin = window.location.origin;

      if (mode === "login") {
        const result = await supabase.auth.signInWithPassword({
          email: value("email"),
          password: value("password"),
        });
        if (result.error) throw result.error;
        router.replace(nextPath);
        router.refresh();
      } else if (mode === "signup") {
        const result = await supabase.auth.signUp({
          email: value("email"),
          password: value("password"),
          options: {
            data: { full_name: value("name") },
            emailRedirectTo: `${origin}/auth/callback?next=/dashboard`,
          },
        });
        if (result.error) throw result.error;
        if (result.data.session) {
          router.replace("/dashboard");
          router.refresh();
        } else {
          setMessage("Check your inbox to confirm your email and finish signing up.");
        }
      } else if (mode === "forgot-password") {
        const result = await supabase.auth.resetPasswordForEmail(
          value("email"),
          { redirectTo: `${origin}/reset-password` },
        );
        if (result.error) throw result.error;
        setMessage(
          "If an account exists for that email, a password reset link is on its way.",
        );
      } else {
        if (value("password") !== value("confirmPassword")) {
          setError("Passwords do not match.");
          return;
        }
        const result = await supabase.auth.updateUser({
          password: value("password"),
        });
        if (result.error) throw result.error;
        setMessage("Password updated. You can now continue to your dashboard.");
        router.replace("/dashboard");
        router.refresh();
      }
    } catch (caught) {
      setError(
        caught instanceof Error
          ? caught.message
          : "We couldn’t complete that request. Please try again.",
      );
    } finally {
      setBusy(false);
    }
  }

  async function signInWithGoogle() {
    setError("");
    setBusy(true);
    try {
      const supabase = createClient();
      const callback = new URL("/auth/callback", window.location.origin);
      callback.searchParams.set("next", nextPath);
      const { error: oauthError } = await supabase.auth.signInWithOAuth({
        provider: "google",
        options: { redirectTo: callback.toString() },
      });
      if (oauthError) throw oauthError;
    } catch (caught) {
      setError(
        caught instanceof Error
          ? caught.message
          : "Google sign-in is unavailable. Please try again.",
      );
      setBusy(false);
    }
  }

  const showGoogle = mode === "login" || mode === "signup";
  const labels = copy[mode];

  return (
    <section className="w-full max-w-md rounded-3xl border border-slate-200 bg-white p-6 shadow-xl shadow-slate-900/5 dark:border-white/10 dark:bg-slate-900 sm:p-8">
      <Link href="/" className="inline-flex items-center gap-2 font-semibold">
        <span className="grid size-9 place-items-center rounded-xl bg-indigo-600 text-white">
          S
        </span>
        StudyPilot
      </Link>
      <h1 className="mt-8 text-3xl font-semibold tracking-tight">{labels.title}</h1>
      <p className="mt-2 text-sm leading-6 text-slate-600 dark:text-slate-300">
        {labels.description}
      </p>

      {showGoogle && (
        <>
          <button
            type="button"
            onClick={signInWithGoogle}
            disabled={busy}
            className="mt-7 flex min-h-12 w-full items-center justify-center gap-3 rounded-xl border border-slate-300 px-4 text-sm font-semibold transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-60 dark:border-slate-600 dark:hover:bg-slate-800"
          >
            <GoogleMark />
            Continue with Google
          </button>
          <div className="my-6 flex items-center gap-4 text-xs text-slate-400">
            <span className="h-px flex-1 bg-slate-200 dark:bg-slate-700" />
            OR CONTINUE WITH EMAIL
            <span className="h-px flex-1 bg-slate-200 dark:bg-slate-700" />
          </div>
        </>
      )}

      <form onSubmit={onSubmit} className="space-y-4" noValidate>
        {mode === "signup" && (
          <Field label="Name" name="name" autoComplete="name" required />
        )}
        {(mode === "login" || mode === "signup" || mode === "forgot-password") && (
          <Field
            label="Email"
            name="email"
            type="email"
            autoComplete="email"
            required
          />
        )}
        {(mode === "login" || mode === "signup" || mode === "reset-password") && (
          <Field
            label="Password"
            name="password"
            type="password"
            autoComplete={mode === "login" ? "current-password" : "new-password"}
            minLength={8}
            required
          />
        )}
        {mode === "reset-password" && (
          <Field
            label="Confirm password"
            name="confirmPassword"
            type="password"
            autoComplete="new-password"
            minLength={8}
            required
          />
        )}

        {error && (
          <p
            className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-800 dark:bg-red-400/10 dark:text-red-200"
            role="alert"
          >
            {error}
          </p>
        )}
        {message && (
          <p
            className="rounded-xl bg-emerald-50 px-4 py-3 text-sm text-emerald-800 dark:bg-emerald-400/10 dark:text-emerald-200"
            role="status"
          >
            {message}
          </p>
        )}

        <button
          type="submit"
          disabled={busy}
          className="flex min-h-12 w-full items-center justify-center rounded-xl bg-indigo-600 px-4 font-semibold text-white transition hover:bg-indigo-500 disabled:cursor-wait disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600"
        >
          {busy ? "Please wait…" : labels.action}
        </button>
      </form>

      <div className="mt-6 flex flex-col gap-3 text-center text-sm text-slate-600 dark:text-slate-300">
        {mode === "login" && (
          <>
            <Link href="/forgot-password" className="font-medium text-indigo-600 hover:underline dark:text-indigo-300">
              Forgot password?
            </Link>
            <p>
              New to StudyPilot?{" "}
              <Link href="/signup" className="font-semibold text-indigo-600 hover:underline dark:text-indigo-300">
                Create an account
              </Link>
            </p>
          </>
        )}
        {mode === "signup" && (
          <p>
            Already have an account?{" "}
            <Link href="/login" className="font-semibold text-indigo-600 hover:underline dark:text-indigo-300">
              Log in
            </Link>
          </p>
        )}
        {(mode === "forgot-password" || mode === "reset-password") && (
          <Link href="/login" className="font-semibold text-indigo-600 hover:underline dark:text-indigo-300">
            Back to log in
          </Link>
        )}
      </div>
    </section>
  );
}

function Field({
  label,
  ...props
}: React.InputHTMLAttributes<HTMLInputElement> & { label: string }) {
  const id = `auth-${props.name}`;
  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block text-sm font-medium">
        {label}
      </label>
      <input
        {...props}
        id={id}
        className="min-h-12 w-full rounded-xl border border-slate-300 bg-white px-3.5 text-base outline-none transition placeholder:text-slate-400 focus:border-indigo-500 focus:ring-4 focus:ring-indigo-500/10 dark:border-slate-600 dark:bg-slate-950"
      />
    </div>
  );
}

function GoogleMark() {
  return (
    <svg aria-hidden="true" viewBox="0 0 48 48" className="size-5">
      <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5Z" transform="translate(0 5)" />
      <path fill="#4285F4" d="M46.98 24.55c0-1.57-.14-3.09-.4-4.55H24v9.02h12.94a11.05 11.05 0 0 1-4.8 7.24l7.73 6c4.51-4.16 7.11-10.3 7.11-17.71Z" transform="translate(0 5)" />
      <path fill="#FBBC05" d="M10.53 28.59a14.4 14.4 0 0 1-.76-4.59c0-1.59.27-3.13.76-4.59l-7.98-6.19A23.9 23.9 0 0 0 0 24c0 3.89.93 7.57 2.56 10.78l7.97-6.19Z" transform="translate(0 5)" />
      <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.9-5.8l-7.73-6c-2.14 1.44-4.89 2.3-8.17 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48Z" transform="translate(0 -5)" />
    </svg>
  );
}
