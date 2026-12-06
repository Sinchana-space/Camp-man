# Camp-Man

Multi-camp worker accommodation manager: camps in different time zones, rooms, beds, worker check-in, transfer and check-out, live local camp clocks, repair alerts, analytics and a full audit trail.

**Stack:** Next.js 16 (App Router, strict TypeScript) · Tailwind CSS v4 · Supabase Postgres, Auth, Realtime and Storage · Drizzle ORM · Zod · Vitest.

## Features

| Area | What you get |
| --- | --- |
| Sign-in and roles | Supabase Auth (password or magic link), or a demo mode that lets you pick a seeded user. Three roles: **admin** (everything), **camp manager** (moves workers, bed status and alerts in their own camp), **maintenance** (bed status and alerts in any camp). Every page and server action checks the role. |
| Overview | KPIs, a live clock per camp in its own time zone, a priority-sorted alerts feed, and quick-action modals. |
| Camp workspace | Bed grid with status filters, assign / transfer / check-out / bed-status modals, worker directory, recent activity. |
| Live updates | Supabase Realtime when Supabase is configured, otherwise a light 15-second change check. Every open screen refreshes itself. |
| Alerts | Alerts center with URL filters, a cascading camp → room → bed picker, and status changes. |
| Notifications | Critical alerts notify immediately. Overdue alerts (critical 4 h, high 24 h, medium 72 h, low 7 days) are checked by a cron route. Channels are email (Resend) and WhatsApp (Twilio). With no keys, messages go to the server console. Each alert notifies each channel only once. |
| Worker profiles | Housing history (every check-in, transfer and check-out), activity, and ID / visa / permit uploads with expiry dates. Files are checked by their actual content, and kept in a private Supabase Storage bucket, or on local disk when no service key is set. |
| Import and export | Bulk CSV import (all-or-nothing, matched on employee code), worker CSV export, and occupancy reports as Excel or PDF. |
| QR codes | Printable QR labels for every room and bed. Scanning opens a phone page to check a worker in, check them out, or report a repair. |
| Analytics | Occupancy over time, repair speed by category and camp (median and average), and alerts per camp by category. Every chart has a table view. |
| Audit log | Searchable, filterable, paginated log of every change, with who made it. |
| Installable app and dark mode | Web app manifest, service worker with an offline page, and light / dark / system themes. |
| Tests | Vitest suite on an in-memory Postgres (PGlite) covering the assign, transfer and check-out rules, permissions, notifications, time formatting and CSV. |

## Setup

1. Install dependencies (Node 20.9+):
   ```bash
   npm install
   ```
2. Create your env file. Only `DATABASE_URL` is needed to start; every other setting is explained in the file.
   ```bash
   cp .env.example .env
   ```
3. Create the tables:
   ```bash
   npm run db:migrate          # applies ./drizzle SQL migrations
   # or: npm run db:push       # sync the schema directly (dev)
   ```
4. Load demo data: 3 camps (Tokyo, Kolkata, Dubai), 100 beds, about 150 workers including past residents, 5 months of housing history and resolved alerts for the charts, and 5 sign-in users. **This wipes all Camp-Man tables first.**
   ```bash
   npm run db:seed
   ```
5. Run it:
   ```bash
   npm run dev                 # http://localhost:3000
   npm run build && npm start  # production (set AUTH_SECRET)
   ```

### Sign-in

- **Demo mode** (default when Supabase keys are empty): the login page lists the seeded users. Pick one to see the app as that role.

  | User | Role |
  | --- | --- |
  | Priya Raman | Admin |
  | Kenta Mori | Camp manager, Tokyo |
  | Sourav Ghosh | Camp manager, Kolkata |
  | Fatima Al Zaabi | Camp manager, Dubai |
  | Joseph Mathew | Maintenance |

- **Supabase mode:** set `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY` (and optionally `AUTH_MODE=supabase`). In Supabase → Authentication → URL configuration, add `<your-url>/auth/callback` as a redirect URL. People sign in with their email. A Camp-Man profile with the same email (Admin → Users) links to them on first sign-in. Emails in `ADMIN_EMAILS` become admins automatically.
- Then run [`supabase/setup.sql`](supabase/setup.sql) in the Supabase SQL editor. It turns on Row Level Security, allows Realtime for signed-in users, and creates the private `worker-documents` bucket. Set `SUPABASE_SERVICE_ROLE_KEY` so uploads go to that bucket.

### Notifications and the overdue check

- Without any provider keys, notifications print to the server console and show in **Admin → Notifications**. Add `RESEND_*` / `NOTIFY_EMAIL_*` for email, or `TWILIO_*` / `NOTIFY_WHATSAPP_TO` for WhatsApp.
- `GET /api/cron/overdue-alerts` with `Authorization: Bearer $CRON_SECRET` runs the overdue check. `vercel.json` schedules it daily, which is the most often the Vercel Hobby plan allows. On Pro, change it to `*/30 * * * *`. Admins can also run it from Admin → Notifications.

### Scripts

| Command | What it does |
| --- | --- |
| `npm test` | Runs the Vitest suite (no database needed) |
| `npm run typecheck` | `tsc --noEmit` |
| `npm run db:generate` | Writes a new SQL migration after schema changes |
| `npm run db:migrate` / `db:push` | Applies migrations / syncs schema |
| `npm run db:studio` | Drizzle Studio |

## What's where

| Path | Purpose |
| --- | --- |
| `src/db/schema.ts` | Tables, enums, FKs, indexes, check constraints, relations |
| `src/db/queries.ts` | Server-only read queries, including analytics |
| `src/db/seed.ts` | Deterministic demo seed |
| `src/server/services/` | Business rules (placement, alerts, audit). Pure functions of `(db, actor, input)`, used by actions and tests |
| `src/server/auth.ts`, `src/lib/permissions.ts` | Current user, roles, `can(actor, permission, campId)` |
| `src/server/notify.ts` | Notification channels, dedupe, overdue check |
| `src/server/storage.ts` | Document storage (Supabase Storage or local disk) |
| `src/server/reports.ts` | Excel and PDF occupancy reports |
| `src/actions/` | Server actions. Each returns `{ ok, error?, data? }` |
| `src/proxy.ts` | Session refresh and sign-in redirect (Next 16 "proxy", formerly middleware) |
| `src/i18n/dictionaries/en.ts` | All user-facing copy in one file |
| `src/app/` | Pages: overview, camps, QR sheet, scan pages, alerts, workers, profile, import, analytics, audit, admin |
| `tests/` | Vitest suites on PGlite |
| `supabase/setup.sql` | RLS, Realtime publication, storage bucket |

## Design notes

- **Integrity.** Every placement change runs in a transaction and locks the rows it touches (`SELECT … FOR UPDATE`). It then re-checks the camp → room → bed chain, the bed status and the current occupant. `workers.current_bed_id` is `UNIQUE`, and a partial unique index allows only one open stay per worker, so two workers never share a bed even under a race.
- **History.** Each check-in opens a `worker_stays` row, and each transfer or check-out closes it. Occupancy analytics are computed from these rows, so they stay exact over time.
- **Time zones.** An invalid IANA zone falls back to UTC with a visible "Invalid time zone" badge. Times are built from numeric `Intl` parts, so the server and the browser render identical text and there are no hydration mismatches.
- **Security.** Server actions re-check permissions on every call. Uploads are limited to 5 MB and checked against their file signatures. CSV exports escape spreadsheet formulas. Document downloads are permission-checked and served with `nosniff`.

## Illustrations

All artwork is bundled locally. Licenses are in `public/illustrations/CREDITS.md`: 3dicons (CC0), unDraw (unDraw license, free for commercial use), and Open Peeps through `@dicebear/open-peeps` (CC0 artwork).

## Author

Built by Sinchana S Naik.
