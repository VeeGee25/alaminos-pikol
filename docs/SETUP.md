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
3. The owner adds a venue at `/owner/venues/new`, then adds courts and sets each court's hours, rates and booking window.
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
2. The function checks the recipient's preferences. It sends web push to each browser they turned on, then email through Resend. Without `RESEND_API_KEY`, local mail goes to Mailpit. Each channel is sent at most once per notification. Browsers the push service reports as gone are removed.
3. `pg_cron` runs `booking-reminders` every 5 minutes. It reminds players 2 hours before a confirmed booking, unless they booked less than 2 hours ahead.

### Try it locally

- `seed.sql` stores the local function URL and secret in Vault. `supabase/functions/.env` holds the function's settings. Copy it from the example and add a VAPID key pair (`npx web-push generate-vapid-keys`). Put the same public key in `NEXT_PUBLIC_VAPID_PUBLIC_KEY` in `.env.local`. Restart Supabase after editing that file.
- Sign in and use **Settings → Send a test notification**. The email shows up in Mailpit.
- Push works on `http://localhost` in Chrome, Edge and Firefox. Turn it on in Settings or from the prompt on the owner dashboard. Other devices on your network need HTTPS (`next dev --experimental-https`). iPhones get push only from the Home Screen app (iOS 16.4+).
- Signing out turns push off for that browser.
- Function logs: `docker logs -f supabase_edge_runtime_alaminos-pikol`.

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
2. Facebook Login → Settings → Valid OAuth Redirect URIs: the callback URL above.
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

## Supabase cloud (later)

1. Create a project at supabase.com. Pick the Southeast Asia (Singapore) region; it's closest to Alaminos.
2. Link it and push the schema:
   ```bash
   pnpm supabase login
   pnpm supabase link --project-ref <project-ref>
   pnpm supabase db push
   ```
3. Dashboard → Authentication:
   - **URL Configuration:** Site URL = your production URL. Add `https://<your-domain>/**` and `http://localhost:3000/**` to Redirect URLs.
   - **Providers:** enable Email with *Confirm email* on, and enable Google and Facebook with the same client IDs and secrets.
   - **Email Templates:** paste in `supabase/templates/confirmation.html` (*Confirm signup*) and `supabase/templates/recovery.html` (*Reset password*). The local config does not upload these.
4. In Vercel, set the env vars from `.env.example`, using the cloud URL and keys.
5. Notifications:
   - Resend: verify a sending domain and create an API key.
   - Deploy the function and set its secrets. Use the values from `supabase/functions/.env.example`, but leave out `MAILPIT_URL`. Use a long random `NOTIFY_DISPATCH_SECRET`.
     ```bash
     pnpm supabase functions deploy dispatch-notification --no-verify-jwt
     pnpm supabase secrets set NOTIFY_DISPATCH_SECRET=... SITE_URL=https://<your-domain> \
       RESEND_API_KEY=... EMAIL_FROM="Alaminos Pikol <notifications@<your-domain>>" \
       VAPID_PUBLIC_KEY=... VAPID_PRIVATE_KEY=... VAPID_SUBJECT=mailto:<you@your-domain>
     ```
   - In Studio's SQL editor, point the webhook at the function:
     ```sql
     select vault.create_secret('https://<project-ref>.supabase.co/functions/v1/dispatch-notification', 'notification_dispatch_url');
     select vault.create_secret('<the same NOTIFY_DISPATCH_SECRET>', 'notification_dispatch_secret');
     ```
   - Set `NEXT_PUBLIC_VAPID_PUBLIC_KEY` in Vercel to the same public key.
