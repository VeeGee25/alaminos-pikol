# Alaminos Pikol – Setup

## Requirements

- Node 24+, pnpm 12+
- Docker Desktop, which the local Supabase stack needs

## Local development

```bash
pnpm install
pnpm db:start                 # starts local Supabase (first run pulls Docker images)
cp .env.example .env.local
cp supabase/functions/.env.example supabase/functions/.env
pnpm supabase status -o env   # copy API_URL, ANON_KEY, SERVICE_ROLE_KEY into .env.local
pnpm dev                      # http://localhost:3000
```

This project uses the **554xx** port range. That way it can run alongside another local Supabase project on the default 543xx ports.

| Service | URL |
|---|---|
| App | http://localhost:3000 |
| Supabase API | http://127.0.0.1:55421 |
| Studio (DB UI) | http://127.0.0.1:55423 |
| Mailpit (local inbox, catches auth and notification emails) | http://127.0.0.1:55424 |
| Postgres | `postgresql://postgres:postgres@127.0.0.1:55422/postgres` |

Use `http://localhost:3000`, not `127.0.0.1:3000`. Auth emails link to `site_url`, and that is `localhost`.

### Scripts

| Script | What it does |
|---|---|
| `pnpm db:reset` | Recreate the local DB from `supabase/migrations` (+ `seed.sql`) |
| `pnpm db:types` | Regenerate `lib/supabase/database.types.ts` after a migration |
| `pnpm db:test` | Run the pgTAP tests in `supabase/tests` |
| `pnpm test` | Run the unit tests (vitest) |
| `pnpm typecheck` / `pnpm lint` / `pnpm build` | Static checks and production build |

After editing `supabase/config.jsonc` or the email templates, restart Supabase with `pnpm db:stop && pnpm db:start`.

## Sample data

`pnpm db:reset` loads `supabase/seed.sql`: 8 published venues around Alaminos with courts, hours and rates. The seed covers a 24/7 venue (Poblacion Pickle Hub), day and night rates (Lucap, Tangcarang), weekday and weekend hours (Pangapisan), and Friday and Saturday hours past midnight (San Jose). Two approved owners can log in:

| Email | Password | Venues |
| --- | --- | --- |
| owner1@example.com | pikol-owner-123 | Poblacion, Lucap, Bolaney, Palamis |
| owner2@example.com | pikol-owner-123 | Pangapisan, Tangcarang, San Jose, Bued |

These accounts exist only in the local database. Never run the seed against a cloud project.

## Owners and venues

1. A signed-in player applies at `/owner/apply`. Attaching a document is optional.
2. An admin approves or rejects the application at `/admin/applications`. Approval switches the user to the owner role.
3. The owner adds a venue at `/owner/venues/new`, then adds courts and sets the venue's hours, rates and booking window once on the venue page. Every court shares them, and a new court copies them.
4. The owner activates a court once every open hour has a rate. The database enforces this too.
5. The owner pins the venue on the map and publishes it. Publishing requires a map pin and at least one active court.

## Bookings

- Players book on a court's page (`/venues/<slug>/courts/<id>`). Prices, statuses and every rule are decided in the database (`create_booking`), never by the browser.
- A booking that starts in less than 30 minutes is confirmed right away. Otherwise it waits up to 5 minutes for the owner at `/owner` or `/owner/bookings`, then a `pg_cron` job (`auto-accept-bookings`, every minute) confirms it.
- Calendars update live through the public Realtime topic `court:<court id>`, which carries only the court id. Booking pages and the owner dashboard use Realtime row changes, which RLS limits to the booker and the venue owner.
- To try it locally, open the owner dashboard (owner1@example.com) in one browser and book a Bolaney or Poblacion court as a player in another (or a private window).
- Courts with bookings can't be deleted. Make them inactive instead.
- Players cancel confirmed bookings in the app until the venue's cutoff (`cancellation_cutoff_hours`); a request the owner hasn't answered can be cancelled any time before it starts. Owners cancel confirmed bookings with a reason.
- Closures (`/owner/closures`) close one court or a whole venue for a time range. Creating one cancels every booking in that time, after the owner confirms how many. Removing a closure reopens the hours but doesn't restore cancelled bookings.

## Payments

There's no payment gateway. Players pay the venue directly, after the game starts.

- **GCash / QR Ph:** once the booking starts, the player's booking page shows the venue's GCash name, number and QR. The player uploads a screenshot to the private `payment-proofs` bucket (`<booking id>/…`), enters the reference number and sends. The owner reviews it at `/owner/payments` or on the booking page, then confirms it or rejects it with a note. A rejected proof goes back to unpaid, and the player can send it again.
- **Pay at the venue:** the owner uses **Mark as paid** after collecting the cash. Owners can do this for GCash bookings too.
- **No-shows:** after a booking ends, the owner can mark it a no-show, or undo that. A paid booking can't be a no-show. The owner's booking page shows each player's no-shows and unpaid past bookings across all venues.
- Payment proofs are never deleted or changed by users. Only the booker, the venue owner and admins can read them, through short-lived signed URLs.

## Open Play

- **Players** open a confirmed, upcoming booking from its page (`/bookings/<id>` → **Host Open Play**). They set a title, max players (including themselves), a price per person (0 for free), a skill level and a description.
- **Owners** host from `/owner/open-play`. This books their own court right away as `accepted`, with payment status `not_applicable`, so there's no approval step and no booking notifications to themselves.
- Anyone signed in with a completed profile can join at `/open-play/<id>` until the session is full or starts. `join_open_play` locks the session row, so concurrent joins never overfill it. People can leave before the start, and leaving reopens a full session. The host can't leave; they cancel the booking instead.
- Participants pay the host directly; the app doesn't track it. The public sees only the host's first name. People who joined see the host's mobile number, and the host and venue owner see the roster with mobile numbers.
- If the booking is cancelled (by the player, the owner or a closure) or rejected, the session is cancelled and everyone in it is notified. The host gets join, leave and full notifications, and participants get the 2-hour reminder too.
- Calendars show Open Play hours as **Join · N** (spots left); tapping one opens the session. `pg_cron` runs `complete-open-play` every 10 minutes to mark finished sessions.

## Reviews

- After a booking ends, the player's booking page asks them to rate the venue: 1–5 stars and an optional comment. Only confirmed bookings that weren't marked a no-show qualify, one review per booking. Owners can't review their own venue (including their own Open Play bookings).
- Reviews are public with the author's first name and the court played. The owner is notified and replies at `/owner/reviews` ("Needs reply" tab). One reply per review; posting again replaces it.
- Admins hide or show reviews at `/admin/reviews`. Hidden reviews leave the venue page and don't count toward the rating. The author still sees theirs, marked as hidden.
- Ratings (average to one decimal, and count) appear on venue cards, venue pages and search results. Search can sort by **Best rated**: highest average first, more reviews breaks ties, unrated venues last.

## Notifications

Every booking and owner-application event adds a row to `notifications`, written by database triggers (`bookings_notify`, `owner_applications_notify`). The header bell shows the unread count live (Realtime). `/notifications` lists them. Users choose email and push in `/settings`.

Sending email and push:

1. The `notifications_dispatch` trigger (a database webhook through `pg_net`) posts the new row's id to the `dispatch-notification` Edge Function. It reads the URL and a shared secret from Vault: `notification_dispatch_url` and `notification_dispatch_secret`. Without the URL, notifications stay in-app only.
2. The function checks the recipient's preferences. It sends web push to each browser they turned on, then email through Resend. Without `RESEND_API_KEY`, local mail goes to Mailpit; with neither, email is skipped. Settings shows the email option only when `NEXT_PUBLIC_EMAIL_NOTIFICATIONS=true`. Each channel is sent at most once per notification. Browsers the push service reports as gone are removed.
3. `pg_cron` runs `booking-reminders` every 5 minutes. It reminds players 2 hours before a confirmed booking, unless they booked less than 2 hours ahead.

### Try it locally

- `seed.sql` stores the local function URL and secret in Vault. `supabase/functions/.env` holds the function's settings. Copy it from the example and add a VAPID key pair (`npx web-push generate-vapid-keys`). Put the same public key in `NEXT_PUBLIC_VAPID_PUBLIC_KEY` in `.env.local`. Restart Supabase after editing that file.
- Sign in and use **Settings → Send a test notification**. The email shows up in Mailpit.
- Push works on `http://localhost` in Chrome, Edge and Firefox. Turn it on in Settings or from the prompt on the owner dashboard. Other devices on your network need HTTPS (`next dev --experimental-https`). iPhones get push only from the Home Screen app (iOS 16.4+).
- Signing out turns push off for that browser.
- Function logs: `docker logs -f supabase_edge_runtime_alaminos-pikol`.

## Owner calendar

`/owner/calendar` shows the owner's whole schedule with the player's name on each booking:

- **Day · all courts:** every court of one venue side by side for a day.
- **Week · one court:** seven days of one court.

Booked hours link to the booking page, where the owner accepts, cancels or records payment. Requests waiting for an answer are amber, Open Play is lime green, and closures show their reason. The grid refreshes live when bookings change. Hour states come from the same `get_court_week` function players see, so both calendars always agree.

## Admin panel

Admins see everything under `/admin`:

- **Overview:** pending applications, bookings this week, live and suspended venues, users and hidden reviews.
- **Applications:** approve or reject owner applications with a note.
- **Venues:** suspend or restore any venue, with an optional note. A suspended venue disappears from search, the map and its public page, and takes no new bookings. Bookings already made stay, and the owner can still cancel them. The owner is notified both ways (`venue_suspended` / `venue_restored`). Admins can also **delete** a venue: one that was never booked is removed with its courts and photos; one with bookings is archived instead (hidden for good, upcoming bookings cancelled with the players notified, past bookings kept for history and stats). The owner gets a `venue_deleted` notice.
- **Users:** search by name, email or mobile, and filter by role or suspension. Each user shows their bookings, no-shows and venues. Admins suspend or restore accounts (suspended users can browse but can't book, join Open Play or review) and change roles. Admins can't change their own role or suspend themselves, and an owner who still has venues can't be made a player. **Deleting** an account anonymizes it: upcoming bookings are cancelled (venues notified), Open Play spots are given up, the login, email, phone, photo and owner documents are erased, and past bookings and reviews stay under "Deleted user". Delete an owner's venues first. Signing in again with the same Google or Facebook account creates a fresh account.
- **Reviews:** hide or show reviews, or delete one for good.
- **Stats:** bookings per venue per week (Monday to Sunday, Manila time) for the last 4, 8 or 12 weeks, with hours, cancellations, no-shows and confirmed payments.

User search and stats go through `admin_list_users` and `admin_booking_stats`. These are admin-only database functions, because emails live in `auth.users`.

## Installable app (PWA)

- `app/manifest.ts` makes the site installable, with shortcuts to Search, My bookings, Open Play and the owner dashboard. Installing it is also what gives iPhones push notifications (iOS 16.4+).
- `public/sw.js` is registered on every page by `components/pwa/ServiceWorkerRegister.tsx`. It shows push notifications, and it serves `public/offline.html` when a page can't load. It caches nothing else, so pages and data are never stale and nothing private stays on the device.
- To test offline locally, run a production build (`pnpm build && pnpm start`), open the site once, then tick *Offline* in DevTools → Application → Service Workers and reload.

## Make yourself admin

Sign up in the app first. Then run this in Studio's SQL editor, or with psql:

```sql
update public.profiles
set role = 'admin'
where id = (select id from auth.users where email = 'you@example.com');
```

This only works as the database owner. App users can't change `role` or `is_suspended`: column privileges block it, and role changes for other users go through the `admin_set_user_role` / `admin_set_suspended` RPCs.

## Google and Facebook sign-in

The buttons stay disabled ("not set up yet") until you list the provider in `NEXT_PUBLIC_OAUTH_PROVIDERS`.

**Callback URL to register with both providers:**

- Local: `http://127.0.0.1:55421/auth/v1/callback`
- Cloud: `https://<project-ref>.supabase.co/auth/v1/callback`

### Google

1. Google Cloud Console → APIs & Services → Credentials → *Create OAuth client ID*. Choose the *Web application* type.
2. Authorized redirect URI: the callback URL above.
3. OAuth consent screen: add the app name **Alaminos Pikol** and the scopes `email` and `profile`.

### Facebook

1. Meta for Developers → *Create app* → use case *Authenticate and request data from users with Facebook Login*.
2. Facebook Login → Settings → Valid OAuth Redirect URIs: the cloud callback URL above. Facebook rejects plain `http` redirects except `localhost` in Development mode, so local sign-in uses `http://localhost:55421/auth/v1/callback` (set as `redirect_uri` in `supabase/config.jsonc`). Add that URL too if Facebook asks for it.
3. Ask for the `email` and `public_profile` permissions.

### Wire it up locally

Put the credentials in `supabase/.env`. That file is gitignored; `supabase/.env.example` shows the variable names.

```
SUPABASE_AUTH_EXTERNAL_GOOGLE_CLIENT_ID=...
SUPABASE_AUTH_EXTERNAL_GOOGLE_SECRET=...
SUPABASE_AUTH_EXTERNAL_FACEBOOK_CLIENT_ID=...
SUPABASE_AUTH_EXTERNAL_FACEBOOK_SECRET=...
```

Then set `NEXT_PUBLIC_OAUTH_PROVIDERS=google,facebook` in `.env.local` and restart both Supabase and `pnpm dev`.

## Deploying to production

The app runs on **Vercel**; the database, auth, storage, cron jobs and the notification function run on **Supabase cloud**. Do the steps in this order: Vercel needs the Supabase keys, and Supabase auth needs the Vercel URL.

### 1. Supabase project

1. Create a project at supabase.com. Pick **Southeast Asia (Singapore)**; it's closest to Alaminos. Save the database password somewhere safe.
2. Link it and push the schema. This applies every file in `supabase/migrations`: tables, RLS, storage buckets, and the `pg_cron` jobs (`auto-accept-bookings`, `booking-reminders`, `complete-open-play`).
   ```bash
   pnpm supabase login
   pnpm supabase link --project-ref <project-ref>
   pnpm supabase db push --remote -p "<database password>"
   ```
   Without `--remote`, the CLI pushes to the **local** database and prints "Local database is up to date". Pass the password with `-p` so the push runs as `postgres`. Otherwise the cron jobs belong to the CLI's temporary login role, and the dashboard's SQL editor can't see them.
   **Never** run `seed.sql` or `pnpm db:reset` against the cloud project. The seed creates owner accounts with known passwords.
3. Check that the cron jobs exist. In the SQL editor, `select jobname, schedule from cron.job;` should list all three.

### 2. Vercel project

1. Import the Git repository in Vercel. The framework preset is Next.js; keep the default build command (`next build`). Vercel uses pnpm because of `pnpm-lock.yaml`.
2. Environment variables (Production, and Preview if you use preview deploys):

   | Variable | Value |
   |---|---|
   | `NEXT_PUBLIC_SUPABASE_URL` | `https://<project-ref>.supabase.co` |
   | `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Project Settings → API → anon / publishable key |
   | `NEXT_PUBLIC_SITE_URL` | your production URL, e.g. `https://alaminospikol.com` (no trailing slash) |
   | `NEXT_PUBLIC_OAUTH_PROVIDERS` | `google,facebook` once those are set up (step 3), else empty |
   | `NEXT_PUBLIC_VAPID_PUBLIC_KEY` | the public VAPID key (step 4) |
   | `NEXT_PUBLIC_EMAIL_NOTIFICATIONS` | `true` once Resend is set up (step 4), else leave it out. It shows the email option in Settings. |

   `SUPABASE_SERVICE_ROLE_KEY` (Project Settings → API, server-only, never `NEXT_PUBLIC_`) is needed to create court owner accounts (invites and claim links) and for Google Sheets import.
3. Deploy, then add your domain (Settings → Domains) if you have one. `NEXT_PUBLIC_*` values are baked in at build time, so **redeploy after changing any of them**.

### 3. Supabase auth

Dashboard → Authentication:

- **URL Configuration:** Site URL = your production URL. Redirect URLs: `https://<your-domain>/**`, plus `http://localhost:3000/**` if you'll sign in from local dev against this project.
- **Providers:** Email with *Confirm email* and *Secure email change* on. Google and Facebook with their client IDs and secrets (see "Google and Facebook sign-in"). Register `https://<project-ref>.supabase.co/auth/v1/callback` as the redirect URI with both providers.
- **Email Templates:** paste `supabase/templates/confirmation.html` into *Confirm signup*, `supabase/templates/recovery.html` into *Reset password* `supabase/templates/email_change.html` into *Change email address* and `supabase/templates/invite.html` into *Invite user* (owner invites and claim links). `db push` does not upload them.
- **SMTP:** the built-in sender is heavily rate-limited. Under Project Settings → Authentication → SMTP, use Resend's SMTP (`smtp.resend.com`, port 465, user `resend`, the API key as password) with the same verified domain as step 4.

### 4. Notifications (email and push)

1. Resend: verify a sending domain and create an API key.
2. Make a VAPID key pair: `npx web-push generate-vapid-keys`. The public key also goes in Vercel (step 2).
3. Deploy the function and set its secrets. Use a long random `NOTIFY_DISPATCH_SECRET` (e.g. `openssl rand -hex 32`).
   ```bash
   pnpm supabase functions deploy dispatch-notification --no-verify-jwt
   pnpm supabase secrets set NOTIFY_DISPATCH_SECRET=... SITE_URL=https://<your-domain> \
     RESEND_API_KEY=... EMAIL_FROM="Alaminos Pikol <notifications@<your-domain>>" \
     VAPID_PUBLIC_KEY=... VAPID_PRIVATE_KEY=... VAPID_SUBJECT=mailto:<you@your-domain>
   ```
   Leave out `MAILPIT_URL`; it's for local dev only. To run with push only, leave out `RESEND_API_KEY` and `EMAIL_FROM` too: the function skips email, and Settings hides the email option until you set `NEXT_PUBLIC_EMAIL_NOTIFICATIONS=true` in Vercel and redeploy.
4. In the SQL editor, point the database webhook at the function:
   ```sql
   select vault.create_secret('https://<project-ref>.supabase.co/functions/v1/dispatch-notification', 'notification_dispatch_url');
   select vault.create_secret('<the same NOTIFY_DISPATCH_SECRET>', 'notification_dispatch_secret');
   ```
   Without these two secrets, notifications still appear in the app but no email or push is sent.

### 5. First admin

Sign up on the live site with your own account, then run this in the SQL editor:

```sql
update public.profiles set role = 'admin'
where id = (select id from auth.users where email = 'you@example.com');
```

Every other role change happens in the app at `/admin/users`.

### 6. Smoke test

Run through this after the first deploy, and after any deploy that changes migrations:

- [ ] Sign up with email; the confirmation email arrives and its link opens the live site (not localhost).
- [ ] Google and Facebook sign-in, if enabled.
- [ ] As a second account, apply at `/owner/apply`; approve it at `/admin/applications`; the applicant gets the notification.
- [ ] As the owner: add a venue, a court, hours and rates, pin it on the map, publish. It shows on `/`, `/search` and `/map`.
- [ ] As a player: book an hour more than 30 minutes ahead. The owner gets push and email, and the request shows on `/owner` with a countdown and a chime.
- [ ] Leave one request unanswered for 5 minutes; it auto-accepts (proves `pg_cron` runs).
- [ ] **Settings → Send a test notification** delivers email and push.
- [ ] `/owner/calendar` shows the booking with the player's name.
- [ ] Install the app (browser menu → *Install*, or *Add to Home Screen* on iPhone). Turn on airplane mode and open a page: the offline page appears, and it reloads when you're back online.
- [ ] `/admin/stats` counts the test bookings.

### Updating

- **Code only:** push to the main branch; Vercel builds and deploys it.
- **Schema changes:** add a new migration file (never edit one that's already pushed), test it locally with `pnpm db:reset && pnpm db:test`, then `pnpm supabase db push` **before** the app code that needs it goes live.
- **Function changes:** `pnpm supabase functions deploy dispatch-notification --no-verify-jwt`.
- **Service worker changes:** `public/sw.js` is served with `no-cache`, so browsers pick up a new version on their next visit. Bump `CACHE` in it when `public/offline.html` changes.

## Google Sheets import

Owners can connect a sheet to a venue and import its reservations. The section on the venue page stays hidden until this is set up.

1. Google Cloud Console: create or pick a project, then APIs & Services, Library, enable the **Google Sheets API**.
2. IAM & Admin, Service Accounts: create a service account. It needs no project roles.
3. Open it, then Keys, Add key, JSON. Keep the downloaded file out of the repository.
4. Base64-encode it onto one line (PowerShell): `[Convert]::ToBase64String([IO.File]::ReadAllBytes("key.json"))`
5. Put the result in `GOOGLE_SERVICE_ACCOUNT_KEY` in `.env.local` (and in the hosting settings for production), and restart `pnpm dev`. `SUPABASE_SERVICE_ROLE_KEY` must be set too.

### Keeping sheets in step (two-way sync)

Connected sheets sync both ways: app bookings and cancellations are written to the `Reservations` tab, and rows added, edited or deleted there change the reservations in the app. The database wins when both sides changed. Without the steps below, sync only runs when an owner presses **Sync now**.

1. Choose a random secret of 16+ characters and set it as `SHEET_SYNC_SECRET` in `.env.local` and the hosting settings.
2. Push the migration `20270102000001_sheet_sync.sql` (`pnpm supabase db push --remote -p <db password>`) **before** deploying the app code.
3. In the Supabase SQL editor, store the endpoint and the same secret in Vault, so the database can reach the app:

   ```sql
   select vault.create_secret('https://YOUR-SITE/api/sheets/sync', 'sheet_sync_url');
   select vault.create_secret('THE-SAME-SECRET', 'sheet_sync_secret');
   ```

   The URL must be reachable from Supabase's servers (not `localhost`). A booking change then syncs within seconds, and a check of every sheet runs every 5 minutes to pick up edits made in the sheet.
5. **Instant sheet edits (optional but recommended):** enable the **Google Drive API** in the same Google Cloud project, push the migrations `20270103000001_sheet_watch.sql` and `20270103000002_sheet_watch_privacy.sql`, and make sure `NEXT_PUBLIC_SITE_URL` is the site's `https://` address. The app then asks Drive to call `/api/sheets/drive-hook` whenever a connected sheet is edited, so edits reach the app in seconds. Drive channels expire daily; the 5-minute check renews them. If any of this is missing, edits still arrive with the 5-minute check.
6. **Convert any layout (optional):** set `ANTHROPIC_API_KEY` (a Claude API key from console.anthropic.com, in `.env.local` and the hosting settings; optionally `SHEET_AI_MODEL`). Owners then see **Convert my existing schedule** on a connected venue: Claude reads their other tabs, maps the bookings onto the venue's courts and appends them to the Reservations tab. It's billed per use by Anthropic.
4. Google's per-minute Sheets API limits are shared by all venues (one service account). Check the current limits before connecting many venues; the 5-minute check handles 40 venues per run, oldest first.

