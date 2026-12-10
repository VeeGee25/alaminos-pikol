# Alaminos Pikol – Setup

## Requirements

- Node 24+, pnpm 12+
- Docker Desktop, which the local Supabase stack needs

## Local development

```bash
pnpm install
pnpm db:start                 # starts local Supabase (first run pulls Docker images)
cp .env.example .env.local
pnpm supabase status -o env   # copy API_URL, ANON_KEY, SERVICE_ROLE_KEY into .env.local
pnpm dev                      # http://localhost:3000
```

This project uses the **554xx** port range. That way it can run alongside another local Supabase project on the default 543xx ports.

| Service | URL |
|---|---|
| App | http://localhost:3000 |
| Supabase API | http://127.0.0.1:55421 |
| Studio (DB UI) | http://127.0.0.1:55423 |
| Mailpit (local inbox, catches every auth email) | http://127.0.0.1:55424 |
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
