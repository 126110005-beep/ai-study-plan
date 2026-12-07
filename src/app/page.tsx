import Link from "next/link";

const features = [
  {
    number: "01",
    title: "Start with your syllabus",
    detail:
      "Upload a PDF or paste your course outline. StudyPilot turns it into topics you can review and adjust.",
  },
  {
    number: "02",
    title: "Get a realistic daily plan",
    detail:
      "Set your exam date, available hours, and days off. Your plan makes room for practice and revision.",
  },
  {
    number: "03",
    title: "Adapt as life happens",
    detail:
      "Mark completed work and rebalance missed tasks across the time you have left.",
  },
];

export default function Home() {
  return (
    <main className="min-h-screen">
      <header className="mx-auto flex max-w-7xl items-center justify-between px-6 py-6 lg:px-10">
        <Link href="/" className="flex items-center gap-3" aria-label="StudyPilot home">
          <span className="grid size-10 place-items-center rounded-2xl bg-indigo-600 text-lg font-bold text-white">
            S
          </span>
          <span className="text-lg font-semibold tracking-tight">StudyPilot</span>
        </Link>
        <nav className="flex items-center gap-3" aria-label="Main navigation">
          <Link
            href="/login"
            className="rounded-full px-4 py-2 text-sm font-medium hover:bg-black/5 dark:hover:bg-white/10"
          >
            Log in
          </Link>
          <Link
            href="/signup"
            className="rounded-full bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-indigo-500 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600"
          >
            Get started
          </Link>
        </nav>
      </header>

      <section className="mx-auto grid max-w-7xl gap-14 px-6 pb-24 pt-16 lg:grid-cols-[1.1fr_0.9fr] lg:items-center lg:px-10 lg:pb-32 lg:pt-24">
        <div>
          <p className="mb-6 inline-flex items-center gap-2 rounded-full border border-indigo-200 bg-indigo-50 px-4 py-2 text-sm font-medium text-indigo-800 dark:border-indigo-400/20 dark:bg-indigo-400/10 dark:text-indigo-200">
            <span className="size-2 rounded-full bg-emerald-500" />
            A calmer way to prepare
          </p>
          <h1 className="max-w-3xl text-5xl font-semibold leading-[1.08] tracking-[-0.045em] sm:text-6xl lg:text-7xl">
            Make a plan.
            <br />
            <span className="text-indigo-600 dark:text-indigo-400">
              Keep your focus.
            </span>
          </h1>
          <p className="mt-7 max-w-xl text-lg leading-8 text-slate-600 dark:text-slate-300">
            Turn your syllabus and exam date into a day-by-day study plan that
            adjusts when your week does.
          </p>
          <div className="mt-9 flex flex-wrap items-center gap-4">
            <Link
              href="/signup"
              className="rounded-full bg-indigo-600 px-6 py-3.5 text-sm font-semibold text-white shadow-lg shadow-indigo-600/20 transition hover:-translate-y-0.5 hover:bg-indigo-500 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600"
            >
              Build my study plan <span aria-hidden="true">→</span>
            </Link>
            <p className="text-sm text-slate-500 dark:text-slate-400">
              Free to get started
            </p>
          </div>
        </div>

        <div className="relative overflow-hidden rounded-[2rem] border border-indigo-100 bg-white p-7 shadow-2xl shadow-indigo-950/10 dark:border-white/10 dark:bg-slate-900 sm:p-10">
          <div
            aria-hidden="true"
            className="absolute -right-20 -top-20 size-64 rounded-full bg-indigo-100/70 blur-3xl dark:bg-indigo-500/10"
          />
          <div className="relative">
            <p className="text-sm font-semibold uppercase tracking-[0.18em] text-indigo-600 dark:text-indigo-300">
              From syllabus to exam day
            </p>
            <h2 className="mt-3 max-w-md text-3xl font-semibold leading-tight tracking-tight">
              One clear next step at a time.
            </h2>
            <ol className="mt-9 space-y-4">
              {[
                ["Bring your course outline", "PDF upload or pasted text"],
                ["Review your topics", "Adjust what matters to you"],
                ["Follow an adaptive schedule", "Make progress day by day"],
              ].map(([title, detail], index) => (
                <li
                  key={title}
                  className="flex items-center gap-4 rounded-2xl border border-slate-100 bg-white/80 p-4 dark:border-white/10 dark:bg-slate-800/70"
                >
                  <span className="grid size-10 shrink-0 place-items-center rounded-full bg-indigo-50 text-sm font-semibold text-indigo-700 dark:bg-indigo-400/10 dark:text-indigo-300">
                    {index + 1}
                  </span>
                  <span>
                    <span className="block font-medium">{title}</span>
                    <span className="mt-1 block text-sm text-slate-500 dark:text-slate-400">
                      {detail}
                    </span>
                  </span>
                </li>
              ))}
            </ol>
            <p className="mt-6 text-sm text-slate-500 dark:text-slate-400">
              Your topics, your availability, one practical plan.
            </p>
          </div>
        </div>
      </section>

      <section className="border-y border-slate-200 bg-white/70 py-16 dark:border-white/10 dark:bg-slate-900/40">
        <div className="mx-auto grid max-w-7xl gap-10 px-6 sm:grid-cols-3 lg:px-10">
          {features.map((feature) => (
            <article key={feature.number}>
              <p className="text-sm font-semibold text-indigo-600 dark:text-indigo-400">
                {feature.number}
              </p>
              <h2 className="mt-3 text-xl font-semibold">{feature.title}</h2>
              <p className="mt-3 leading-7 text-slate-600 dark:text-slate-300">
                {feature.detail}
              </p>
            </article>
          ))}
        </div>
      </section>
    </main>
  );
}
