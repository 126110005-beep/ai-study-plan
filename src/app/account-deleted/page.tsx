import Link from "next/link";

export default function AccountDeletedPage() {
  return (
    <main className="mx-auto flex min-h-screen max-w-xl flex-col justify-center px-6 py-16">
      <p className="text-sm font-semibold tracking-wide text-indigo-600 dark:text-indigo-300">
        STUDYPILOT
      </p>
      <h1 className="mt-3 text-3xl font-semibold tracking-tight">
        Your account has been deleted
      </h1>
      <p className="mt-3 leading-7 text-slate-600 dark:text-slate-300">
        Your profile and study data have been removed. Any private PDF files
        still awaiting removal are queued for the nightly cleanup job.
      </p>
      <Link
        href="/"
        className="mt-8 inline-flex min-h-11 w-fit items-center rounded-full bg-indigo-600 px-5 text-sm font-semibold text-white hover:bg-indigo-500"
      >
        Back to StudyPilot
      </Link>
    </main>
  );
}
