# StudyPilot

StudyPilot turns a course syllabus and exam date into an editable, adaptive
day-by-day study schedule. Students can upload syllabus and past-paper PDFs or
paste syllabus text, review AI-extracted topics, and track study work through
their exam date.

## Features

- Supabase email/password and Google OAuth authentication
- Private, owner-scoped PDF storage and row-level-security protected data
- PDF text extraction and Gemini topic extraction with schema validation
- Human-editable topics and past-paper frequency weighting
- Deterministic TypeScript scheduling with revision and spaced-review sessions
- Daily checklist, progress dashboard, calendar, and manual/nightly rebalancing
- Profile, timezone, in-app reminder, plan deletion, and account deletion
- PDF and `.ics` schedule exports

Reminders are in-app only. They appear in Today after the selected local time
when the student opens StudyPilot; email and browser push notifications are not
sent. Vercel Hobby cron is limited to a daily run and is not suitable for
arbitrary per-user email delivery times.

## Stack

- Next.js App Router, React, TypeScript, and Tailwind CSS
- Supabase Auth, Postgres, and private Storage
- Google Gemini API, accessed server-side
- `pdfjs-dist` for server-side PDF text extraction
- Vitest for deterministic planner tests
- Vercel Cron for once-daily missed-task rebalancing and queued PDF cleanup

## Local setup

### Requirements

- Node.js 20.9 or newer
- npm
- A Supabase project
- A Google AI Studio API key for AI topic extraction

### Configure environment

1. Clone the repository and enter the project directory.
2. Copy `.env.example` to `.env.local`.
3. Set the Supabase project URL and publishable/anon key from **Supabase >
   Project Settings > API**.
4. Set `SUPABASE_SERVICE_ROLE_KEY` for server-side cron and account/file
   cleanup. Never use a `NEXT_PUBLIC_` prefix for this key or expose it to the
   browser.
5. Add a Google AI Studio key as `GOOGLE_GENERATIVE_AI_API_KEY`. `AI_MODEL` is
   optional and defaults to `gemini-2.0-flash`.
6. Generate a long random `CRON_SECRET`; for example, with Node:

   ```sh
   node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
   ```

7. Set `NEXT_PUBLIC_APP_URL` to `http://localhost:3000` for local development.

### Apply database migrations

In the Supabase dashboard, open **SQL Editor > New query**. Apply the following
files in order, copying each complete file into its own query and clicking
**Run**:

1. `supabase/migrations/20261207143000_initial_schema.sql`
2. `supabase/migrations/20261207143001_syllabus_and_subtopics.sql`
3. `supabase/migrations/20261207143002_plan_metrics.sql`
4. `supabase/migrations/20261207143003_rebalance_rpcs.sql`
5. `supabase/migrations/20261207143004_settings_and_storage_cleanup.sql`

The migrations create the schema, indexes, RLS policies, private
`study-documents` Storage bucket, and required database functions. Review the
SQL before applying it to an existing project. Do not drop tables to reapply
migrations.

### Configure Supabase Auth

1. In **Authentication > URL Configuration**, set the Site URL to your app
   origin and add `http://localhost:3000/auth/callback` to the redirect URLs.
2. In **Authentication > Providers > Google**, enable the provider and enter
   the OAuth client ID and secret from Google Cloud Console.
3. Add the Supabase callback URL shown on that provider page (usually
   `https://<project-ref>.supabase.co/auth/v1/callback`) as an authorized
   redirect URI in Google Cloud Console.
4. For production, add the production `https://<your-domain>/auth/callback`
   redirect URL in Supabase and update the Site URL and `NEXT_PUBLIC_APP_URL`.

### Run the app and checks

```sh
npm install
npm run dev
```

Open <http://localhost:3000>. Before deploying code, run:

```sh
npm run lint
npm run typecheck
npm test
npm run build
```

## Environment variables

| Variable | Required | Purpose |
| --- | --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | Yes | Supabase project URL |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Yes | Browser-safe Supabase publishable/anon key |
| `SUPABASE_SERVICE_ROLE_KEY` | Yes for cron/account deletion | Server-only maintenance and account deletion |
| `GOOGLE_GENERATIVE_AI_API_KEY` | Yes for AI extraction | Google AI Studio API key |
| `AI_MODEL` | No | Gemini model; defaults to `gemini-2.0-flash` |
| `CRON_SECRET` | Yes for scheduled jobs | Bearer secret used to protect the nightly endpoint |
| `NEXT_PUBLIC_APP_URL` | Yes in production | Public application origin used by auth flows |

Keep `.env.local` out of version control. The service role key bypasses RLS and
must remain server-side.

## Deployment

1. Push the repository to a GitHub repository.
2. In Vercel, choose **Add New > Project**, import the repository, and keep the
   detected Next.js build settings.
3. Add the environment variables above in **Project Settings > Environment
   Variables** for Production (and Preview if desired). Set the Vercel
   deployment URL as `NEXT_PUBLIC_APP_URL`.
4. Deploy the project. In Supabase Auth URL Configuration, set the production
   Site URL and add `https://<your-vercel-domain>/auth/callback` to redirect
   URLs.
5. Configure the Google OAuth provider and authorized redirect URI as described
   above.
6. Confirm that `vercel.json` is deployed. It runs
   `/api/cron/nightly` daily at 03:00 UTC. Vercel sends the configured
   `CRON_SECRET` as a bearer token. Hobby schedules run once daily and may
   execute within a time window rather than at an exact minute.
7. Verify the cron endpoint in Vercel deployment logs and complete the
   production checklist below.

No public URL is configured in this repository. A Supabase project, API keys,
GitHub repository, and Vercel deployment must be supplied/configured by the
operator before a live URL can be issued.

## Production checklist

- Register using email, sign in, reset a password, and test Google OAuth.
- Create a plan with a real syllabus PDF; check that extracted topics can be
  reviewed and edited before generating the schedule.
- Try a scanned PDF and confirm the paste-text fallback is clear.
- Mark Today tasks complete, use manual rebalancing, and verify completed tasks
  remain preserved.
- Check calendar status colors and download both PDF and `.ics` exports.
- Save a reminder time and visit Today after that time in the selected timezone.
- Delete a test plan and account; confirm the private files are removed or
  queued for the nightly cleanup task.
- Confirm the nightly endpoint rejects requests without the correct
  `Authorization: Bearer <CRON_SECRET>` header.

## Limits to monitor

- Gemini free-tier request quotas and model availability can change; the app
  enforces a daily per-user request limit in the database.
- Supabase free-tier database and Storage quotas depend on the current plan;
  the initial project brief estimated 500 MB of database and 1 GB of Storage,
  but confirm current limits in the Supabase dashboard.
- Vercel Hobby Cron supports daily scheduling; it cannot provide reliable,
  user-selected reminder delivery times. StudyPilot therefore uses in-app
  reminders instead of email.
