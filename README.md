# StudyPilot

StudyPilot turns a course syllabus and exam date into a day-by-day study plan.
This project is being built in staged checkpoints; features are added and
verified incrementally.

## Stack

- Next.js App Router, React, TypeScript, and Tailwind CSS
- Supabase Auth, Postgres, and Storage
- Zod for runtime input validation

## Local setup

1. Install Node.js 20.9 or newer and npm.
2. Copy `.env.example` to `.env.local`.
3. Create a Supabase project and set `NEXT_PUBLIC_SUPABASE_URL` and
   `NEXT_PUBLIC_SUPABASE_ANON_KEY` in `.env.local`.
4. Install dependencies and start the development server:

   ```sh
   npm install
   npm run dev
   ```

5. Open <http://localhost:3000>.

Do not expose `SUPABASE_SERVICE_ROLE_KEY` in browser code or commit `.env.local`.
Database migrations and feature-specific configuration are documented as those
parts of the application are implemented.

## Checks

```sh
npm run lint
npm run typecheck
npm run build
```
