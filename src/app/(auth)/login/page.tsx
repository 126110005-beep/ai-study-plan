import { Suspense } from "react";
import { AuthForm } from "@/components/auth-form";

export default function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string; error?: string; configuration?: string }>;
}) {
  return (
    <Suspense
      fallback={
        <p className="text-sm text-slate-500" role="status">
          Preparing sign in…
        </p>
      }
    >
      <LoginContent searchParams={searchParams} />
    </Suspense>
  );
}

async function LoginContent({
  searchParams,
}: {
  searchParams: Promise<{ next?: string; error?: string; configuration?: string }>;
}) {
  const params = await searchParams;
  const nextPath =
    params.next?.startsWith("/") && !params.next.startsWith("//")
      ? params.next
      : "/dashboard";
  const initialError =
    params.configuration === "missing"
      ? "StudyPilot needs Supabase configuration before you can sign in. Ask the administrator to configure the project."
      : params.error === "session"
        ? "Your session could not be verified. Please log in again."
        : params.error === "callback"
          ? "Sign-in could not be completed. Please try again."
        : undefined;

  return (
    <AuthForm mode="login" nextPath={nextPath} initialError={initialError} />
  );
}
