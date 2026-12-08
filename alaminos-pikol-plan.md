# Project Spec: Alaminos Pikol – Pickleball Court Reservations in Alaminos City

> **Instructions for Claude Code (plan mode):**
> Read this whole spec. Before writing any code, list anything ambiguous or contradictory and ask me. Then produce an implementation plan for **Phase 0 and Phase 1** only (see "Build Order"), with the files you will create and the migrations you will write. We will do later phases one at a time. Do not install packages or create files until I approve the plan.

---

## 1. Overview

A web app where players in **Alaminos City, Pangasinan** can find and book pickleball courts by date and time. The app is a **platform for many court owners**. Each owner manages one or more venues, and each venue has one or more courts. About 8 venues exist today, some with several courts.

- **Business model:** free for now (trial). No platform fees, no payment gateway.
- **Language:** English only.
- **Time zone:** all times are **Asia/Manila (UTC+8)**. Store `timestamptz` in the DB and always display in Asia/Manila.
- **Mobile-first:** most players will use phones.
- **App name:** **Alaminos Pikol**. Keep it in one config constant (`APP_NAME` in `lib/config.ts`) and use that everywhere (header, page titles, emails, PWA manifest, push notifications).

## 2. Tech Stack

- **Next.js** (latest stable, App Router, Server Components, Server Actions), **TypeScript** (strict)
- **Tailwind CSS**
- **Supabase**: Postgres, Auth, Storage, Realtime, `pg_cron`, Edge Functions, Database Webhooks
- `@supabase/ssr` for auth in Next.js (cookies, middleware)
- Supabase CLI for local dev and SQL migrations in `supabase/migrations`; generate TS types from the DB (`supabase gen types`)
- **Maps:** Leaflet + `react-leaflet` with OpenStreetMap tiles (free, no API key)
- **Email:** Resend (free tier) from a Supabase Edge Function
- **Browser push:** Web Push with VAPID keys (`web-push`), a service worker, and subscriptions stored in the DB
- **Forms/validation:** `zod` (+ `react-hook-form` where it helps)
- **Dates:** `date-fns` + `date-fns-tz`
- **Hosting:** Vercel (frontend) + Supabase cloud
- Everything must run on free tiers.

## 3. Roles

| Role | How they get it | Can do |
|---|---|---|
| **Player** | Default on sign-up | Search, book, cancel, upload payment proof, create/join Open Play, review venues |
| **Owner** | Applies in-app, **admin approves** | Everything a player can, plus manage own venues/courts, accept/reject bookings, closures, confirm payments, create Open Play on own courts, reply to reviews |
| **Admin** | Set manually in DB (me) | Approve/reject owner applications, suspend users/venues, hide reviews, view everything |

An owner application has status `pending | approved | rejected`. Only approved owners can create venues. Venues go live when the owner publishes them; admin can suspend any venue.

## 4. Authentication

- Supabase Auth providers: **Google**, **Facebook**, **email + password** (with email confirmation). **No phone OTP.**
- **An account is required to book** (prevents misuse and scams). Browsing, search, calendars and the map are public.
- After first login, require **profile completion** before booking: full name, mobile number (stored for owner contact, **not verified**), optional avatar.
- Suspended users can log in but cannot book, join Open Play, or review.

## 5. Core Rules (source of truth)

### 5.1 Courts, hours and pricing
- **Operating hours are set per court by the owner and can be anything up to 24/7.** Store them as one or more open ranges per weekday (`start_time`–`end_time`, whole hours, `end_time` may be `24:00`). A court open overnight (e.g., Fri 18:00 → Sat 02:00) is stored as Fri 18:00–24:00 plus Sat 00:00–02:00; the owner UI hides this split and offers "Open 24 hours" and "Closed" shortcuts per day, plus "Copy to all days".
- **Rates vary by time of day, set per court.** The owner defines rate rules: a time range on one or more weekdays with an hourly rate in PHP (e.g., 06:00–17:00 ₱200/hr, 17:00–24:00 ₱300/hr, 00:00–06:00 ₱250/hr). Rules for the same court and weekday must not overlap, and **every open hour must be covered by a rule** (block publishing the court, and show the gaps, until it is). Applying one rule to every day is the common case, so make that the default in the UI.
- Each hourly slot's price is the rate of the rule covering it. A booking's total is the **sum of its hourly slot prices**, so a 16:00–18:00 booking in the example costs ₱200 + ₱300 = ₱500.
- Rate changes apply only to new bookings; existing bookings keep the price they were booked at.
- Court attributes: name, indoor/outdoor, has lights, surface (optional), photos, active flag.
- Venue attributes: name, slug, description, address, barangay, lat/lng (picked on a map), contact number, amenities (parking, restrooms, paddle rental, ball rental, etc.), photos, payment details (GCash name, GCash number, QR Ph image), cancellation policy.

### 5.2 Booking window
- Slots are **1 hour**, starting on the hour.
- A booking is **1 or more consecutive hours** on one court. It **may cross midnight** if the court is open across midnight (e.g., 23:00–01:00). Save a per-hour price breakdown and the total on the booking at creation time.
- Each court has a **`bookable_until` date** set by the owner (e.g., the owner "opens" next month by moving it to the end of next month). Players can book any future slot up to and including that date. Nothing after it is bookable.
- No bookings in the past, outside operating hours, during closures, or on inactive/suspended courts.

### 5.3 Booking statuses and the auto-accept rule
Statuses: `pending`, `accepted`, `auto_accepted`, `rejected`, `cancelled_by_player`, `cancelled_by_owner`.

On creation:
- If the booking **starts less than 30 minutes from now** → status `auto_accepted` immediately.
- Otherwise → status `pending`, with `respond_by = created_at + 5 minutes`.
- The owner may **accept** or **reject** (reject requires a reason) while `pending`.
- If still `pending` at `respond_by`, it becomes `auto_accepted`. Run this with a `pg_cron` job **every minute**. Because cron can lag up to ~60 s, the UI and all availability logic must also treat `pending` with `respond_by < now()` as accepted.
- **A pending booking holds the slot:** nobody else can request an overlapping slot on that court. Enforce this with a Postgres **exclusion constraint** (see §7), not only app code.

### 5.4 Cancellations
- **Player cancellation:** each venue sets its own policy, stored as `cancellation_cutoff_hours` (e.g., 24) plus a free-text policy note shown at checkout. Players can cancel in-app until `starts_at - cutoff`. After that, the cancel button is disabled and the owner's contact number is shown.
- **Owner cancellation of an accepted booking:** requires a reason from an enum `rain | maintenance | private_event | emergency | other` plus an optional note. The player is notified.
- Cancelled and rejected bookings free the slot immediately.

### 5.5 Court closures
- Owners can close a court (or all courts of a venue) for a date/time range with a reason (`rain | maintenance | private_event | emergency | other`) and note.
- Creating a closure **automatically cancels every overlapping pending/accepted booking** (`cancelled_by_owner`, same reason) and notifies those players.
- Closed ranges show as "Closed – <reason>" on calendars and are excluded from search.

### 5.6 Payment (no gateway)
- Methods: **`gcash_qr`** (manual GCash / QR Ph transfer with proof upload) and **`pay_at_venue`**. The player chooses one when booking.
- **Payment happens after play.** The booking is confirmed without payment.
- Payment status per booking: `unpaid` → `proof_submitted` → `paid`. The owner can also mark `paid` directly (cash at venue).
- For `gcash_qr`, after the booking's start time the player sees the venue's GCash/QR details and uploads a **screenshot + reference number** (both required).
- The owner reviews the proof and confirms `paid`, or rejects it with a note (back to `unpaid`).
- After the booking ends, the owner can mark **no-show**. No automatic strikes or bans for now; the admin can suspend users manually. Show a player's count of no-shows and unpaid past bookings to owners on the booking detail.

### 5.7 Open Play
- **Both players and owners** can create an Open Play session.
  - **Player:** only on their own booking that is `accepted` or `auto_accepted`.
  - **Owner:** on their own court; this creates a booking owned by the owner with status `accepted` (no approval step) and payment status not applicable.
- The creator sets **max players** (including the creator), **price per person** (PHP), an optional skill level (`beginner | intermediate | advanced | all`), and a description.
- **Anyone logged in can join freely** until full or until the start time. Joins must be race-safe (lock the session row or use a constrained count) so it never overfills.
- Participants can leave before the start time.
- If the underlying booking is cancelled or rejected, the Open Play is cancelled and all participants are notified.
- **Payment for Open Play:** participants pay the **host** (creator) directly; the app shows the price and the host's contact, but does not track per-participant payments in v1. The host's booking payment to the owner follows §5.6.
- Public Open Play list: upcoming sessions with spots left, filterable by date, venue and skill level.

### 5.8 Reviews
- A player can review a **venue** once per completed booking (booking ended, status accepted/auto_accepted, not marked no-show).
- Rating 1–5 plus an optional comment. The owner can post one public reply per review. Admin can hide reviews.
- Show the average rating and count on venue cards and pages.

## 6. Features and Pages

### Public
- `/` – Home: search bar (date, start time, number of hours), plus upcoming Open Play and featured venues
- `/search` – available courts for the chosen date/time/duration; each result shows the total price for the chosen hours; filters: indoor/outdoor, lights, max total price, venue; sort by price or rating
- `/map` – Leaflet map of all venues centered on Alaminos City (~16.1556, 119.9811), with pins → venue preview card
- `/venues/[slug]` – venue page: photos, info, amenities, cancellation policy, courts, reviews, map
- `/venues/[slug]/courts/[courtId]` – **weekly schedule calendar** (see below) and booking flow
- `/open-play` and `/open-play/[id]`

### Weekly schedule calendar (key component)
- Grid: 7 days (columns) × hours (rows) for one court, with week navigation (previous/next/today) and a date picker. Rows span the earliest opening to the latest closing hour that week, up to all 24 hours for 24/7 courts. The grid scrolls vertically and opens at the current hour (or 06:00 for future weeks). On mobile, show one day at a time with swipe or tabs.
- Each available cell shows its **hourly price**. Selecting hours shows the running total, and a small rate legend for the court sits above the grid (e.g., "06:00–17:00 ₱200 · 17:00–24:00 ₱300").
- Selections can continue past midnight into the next day's column.
- Cell states with a color legend: **Available**, **Pending (held)**, **Booked**, **Open Play (spots left)**, **Closed**, **Outside hours / not yet open**, **Past**.
- Never show other players' names publicly; owners see full details in their own calendar.
- Live updates via **Supabase Realtime** on `bookings` and `court_closures` for that court.
- Select one or more consecutive available hours → confirm sheet (price, policy, payment method) → book.
- Also provide a **venue-level view**: all courts of a venue for one day side by side.

### Auth / account
- `/login`, `/signup`, `/auth/callback`, `/onboarding` (profile completion)
- `/bookings` (upcoming / past / cancelled), `/bookings/[id]` (status, countdown while pending, cancel, payment proof upload, review)
- `/notifications`, `/settings` (profile, notification preferences, push enable)

### Owner (`/owner/*`, approved owners only)
- `/owner/apply` – application form (business name, contact, venue address, optional proof document)
- `/owner` – dashboard: **pending requests with a live 5-minute countdown** and Accept/Reject buttons, today's schedule, unpaid/proof-submitted payments, recent reviews. Play a sound and show a toast for new bookings (Realtime).
- `/owner/venues`, `/owner/venues/new`, `/owner/venues/[id]` – venue CRUD, photos, map location picker, payment details and QR upload, cancellation policy, publish toggle
- `/owner/courts/[id]` – operating hours editor (per day: ranges, "Open 24 hours", "Closed", "Copy to all days"), **rate rules editor** (time range + weekdays + ₱/hr; a 24-hour timeline preview per day showing each rate band and highlighting any open hours with no rate), `bookable_until` (with a quick "Open next month" button), attributes, active toggle. Offer "Copy hours and rates from another court" for venues with several courts.
- `/owner/calendar` – all own courts, week/day view, with full booking details
- `/owner/bookings` – list and filters; booking detail with accept/reject/cancel, payment confirmation, no-show
- `/owner/closures` – create/list closures
- `/owner/open-play` – create/manage
- `/owner/reviews` – reply to reviews

### Admin (`/admin/*`)
- Owner applications (approve/reject with note), venues (suspend/unsuspend), users (suspend/unsuspend, role), reviews (hide/unhide), simple stats (bookings per venue per week)

## 7. Database Design (Supabase Postgres)

Use enums for statuses. All tables have `id uuid pk default gen_random_uuid()`, `created_at`, `updated_at` (trigger). Enable extensions: `btree_gist`, `pg_cron`.

**Tables (outline; Claude Code writes the exact SQL):**

- `profiles` – `id` (= auth.users.id), `full_name`, `mobile_number`, `avatar_url`, `role` (`player|owner|admin`), `is_suspended`, `profile_completed`
- `owner_applications` – `user_id`, `business_name`, `contact_number`, `venue_address`, `document_path`, `status`, `admin_note`, `reviewed_by`, `reviewed_at`
- `venues` – `owner_id`, `name`, `slug` (unique), `description`, `address`, `barangay`, `lat`, `lng`, `contact_number`, `amenities text[]`, `gcash_name`, `gcash_number`, `qr_image_path`, `cancellation_cutoff_hours int`, `cancellation_policy_note`, `is_published`, `is_suspended`
- `venue_photos` – `venue_id`, `path`, `sort_order`
- `courts` – `venue_id`, `name`, `is_indoor`, `has_lights`, `surface`, `bookable_until date`, `is_active`
- `court_open_hours` – `court_id`, `weekday smallint (0–6)`, `start_time time`, `end_time time` (`24:00` allowed), whole hours only, `start_time < end_time`. Several rows per day allowed; no overlaps per court and weekday (exclusion constraint on an `int4range` of minutes). No rows for a day means closed.
- `court_rate_rules` – `court_id`, `weekdays smallint[]` (or one row per weekday, whichever keeps the overlap constraint simple), `start_time`, `end_time` (`24:00` allowed), `hourly_rate numeric(10,2) check > 0`, `label` (optional, e.g., "Night rate"). No overlapping rules per court and weekday.
- A function `court_pricing_gaps(court_id)` returns open hours with no rate; a court cannot be set active while it returns rows.
- `court_closures` – `court_id`, `starts_at`, `ends_at`, `reason` enum, `note`, `created_by`
- `bookings` – `court_id`, `booked_by`, `starts_at`, `ends_at`, `hours`, `price_breakdown jsonb` (one entry per hour: start, rate), `total_amount`, `status` enum, `respond_by`, `decided_at`, `decided_by`, `rejection_reason`, `cancel_reason` enum, `cancel_note`, `cancelled_at`, `payment_method` enum, `payment_status` enum (`unpaid|proof_submitted|paid|not_applicable`), `payment_reference`, `payment_proof_path`, `payment_note`, `paid_confirmed_at`, `is_no_show bool`, `is_open_play bool`
  - `during tstzrange generated always as (tstzrange(starts_at, ends_at, '[)')) stored`
  - **Exclusion constraint (the slot hold):**
    ```sql
    alter table bookings add constraint bookings_no_overlap
      exclude using gist (court_id with =, during with &&)
      where (status in ('pending','accepted','auto_accepted'));
    ```
  - Checks: `ends_at > starts_at`, minutes and seconds = 0 on both, `hours = extract(epoch from ends_at - starts_at)/3600`
- `open_play_sessions` – `booking_id` (unique), `host_id`, `max_players`, `price_per_person`, `skill_level` enum, `description`, `status` (`open|full|cancelled|completed`)
- `open_play_participants` – `session_id`, `user_id`, `joined_at`, `left_at`; unique active (`session_id`, `user_id`)
- `reviews` – `venue_id`, `booking_id` (unique), `author_id`, `rating smallint check 1–5`, `comment`, `owner_reply`, `owner_replied_at`, `is_hidden`
- `notifications` – `user_id`, `type`, `title`, `body`, `link`, `read_at`, `email_sent_at`, `push_sent_at`
- `notification_preferences` – `user_id`, `email_enabled`, `push_enabled` (per type optional later)
- `push_subscriptions` – `user_id`, `endpoint` (unique), `p256dh`, `auth`

**Views/functions for availability:**
- A view or RPC `effective_booking_status` that treats `pending` with `respond_by < now()` as `auto_accepted`.
- RPC `get_court_week(court_id, week_start date)` → every hourly cell with its state (§6 legend) and its price.
- RPC `search_available_courts(date, start_hour, hours, filters…)` → courts free for the whole range (which may cross midnight), respecting open hours, closures, `bookable_until`, active/published/suspended flags, with the **total price for that range**.
- RPC `quote_booking(court_id, starts_at, hours)` → per-hour prices and total, used by the booking confirmation sheet.
- All open-hours and rate lookups convert each hour to its Asia/Manila weekday and local time first, so a 23:00–01:00 booking uses Monday's rules for 23:00 and Tuesday's for 00:00.

**All writes that carry business rules go through `security definer` RPCs** (validate the caller with `auth.uid()` and role). Block direct inserts/updates on `bookings`, `open_play_*` and `court_closures` via RLS.
- `create_booking(court_id, starts_at, hours, payment_method)` – validates §5.1–5.3 (every hour inside open hours), sets status/`respond_by`, computes and saves the price breakdown and total on the server (never trust a price sent by the client); catches the exclusion violation and returns a friendly "slot just taken" error
- `owner_decide_booking(booking_id, decision, reason)`
- `player_cancel_booking(booking_id)` – enforces the cutoff
- `owner_cancel_booking(booking_id, reason, note)`
- `create_closure(court_id or venue_id, starts_at, ends_at, reason, note)` – cancels overlapping bookings in the same transaction
- `submit_payment_proof(booking_id, reference, proof_path)`, `owner_confirm_payment(booking_id)`, `owner_reject_payment(booking_id, note)`, `owner_mark_no_show(booking_id)`
- `create_open_play(...)`, `join_open_play(session_id)` (row lock; set `full` when full), `leave_open_play(session_id)`
- `auto_accept_expired_bookings()` – scheduled with `pg_cron` every minute
- `approve_owner_application(id)`, `reject_owner_application(id, note)` – admin only

**Row Level Security (enable on every table):**
- Public read: published, non-suspended venues, their photos, active courts, hours, closures; reviews where not hidden; open play sessions (no participant contact info except host first name).
- Bookings: the booker and the venue owner read full rows; the public only gets slot states through the RPCs (no names).
- Profiles: users read/update their own; owners can read name + mobile of players who booked their courts; admin reads all.
- Owners can write only their own venues/courts/hours.
- Admin bypasses through role checks in policies.

**Storage buckets:**
- `venue-photos` (public read; owner write to own venue folder)
- `payment-qr` (read for logged-in users; owner write)
- `payment-proofs` (private; booker writes; booker + venue owner read via signed URLs)
- `owner-documents` (private; applicant + admin)

Write **SQL tests** (pgTAP or plain SQL scripts run with the Supabase CLI) for: overlap blocked for pending/accepted, allowed after reject/cancel, the <30-min rule, auto-accept after 5 min, closure cancels bookings, the cancellation cutoff, Open Play never overfilling, `bookable_until` and operating-hour limits, **pricing across two rate bands**, **a booking crossing midnight** (hours and rates from both weekdays), a 24/7 court, overlapping rate rules rejected, and a court with pricing gaps blocked from going active.

## 8. Notifications

Every event inserts a row into `notifications` (in-app bell with unread count, via Realtime). A **Database Webhook** on insert calls an Edge Function `dispatch-notification` that sends **email (Resend)** and/or **web push**, based on the user's preferences. **No SMS and no Facebook Messenger in v1.**

| Event | Recipient |
|---|---|
| New booking request (pending) | Owner: **highest priority**, push + email immediately |
| Booking auto-accepted (last-minute or timeout) | Owner + player |
| Booking accepted / rejected (with reason) | Player |
| Booking cancelled by player | Owner |
| Booking cancelled by owner / closure (with reason) | Player (+ Open Play participants) |
| Reminder 2 hours before start | Player (+ Open Play participants); cron job |
| Payment proof submitted | Owner |
| Payment confirmed / rejected | Player |
| Someone joined / left your Open Play; session full | Host |
| New review | Owner |
| Owner application approved / rejected | Applicant |
| New owner application | Admin |

The owner dashboard should prompt owners to **enable browser push** prominently, because the response window is only 5 minutes.

## 9. Design

- **Colors:** green and cream/off-white. Suggested tokens (tune as needed, keep WCAG AA contrast):
  - `primary` deep green `#1F6B45`, `primary-hover` `#175536`, `primary-light` `#DCEFE3`
  - `background` cream `#FAF6EC`, `surface` `#FFFDF7`, `border` `#E8E1CF`
  - `text` `#1C2421`, `muted` `#5F6B64`
  - `accent` pickleball yellow-green `#C9D94B` (use sparingly)
  - Status colors: pending amber, booked green, closed gray, Open Play accent, error red
- Define the tokens in the Tailwind config / CSS variables; no hard-coded hex values in components.
- Clean and friendly, rounded corners, large tap targets, sticky bottom action bar on mobile for booking.
- Accessible: keyboard navigation on the calendar grid, focus states, aria labels, and calendar states shown with icons/text, not only color.
- Make the app installable (PWA manifest + service worker, which push needs anyway).

## 10. Project Structure (suggested)

```
app/
  (public)/  page.tsx, search/, map/, venues/[slug]/..., open-play/...
  (auth)/    login/, signup/, auth/callback/, onboarding/
  (player)/  bookings/, notifications/, settings/
  owner/     ...
  admin/     ...
components/  ui/, calendar/, booking/, map/, open-play/
lib/         supabase/ (server, client, middleware), time.ts (Asia/Manila helpers), validators/, config.ts
supabase/    migrations/, functions/dispatch-notification/, seed.sql, tests/
public/      manifest.json, sw.js, icons/
```

Env vars: `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY` (server only), `RESEND_API_KEY`, `NEXT_PUBLIC_VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `NEXT_PUBLIC_SITE_URL`.

## 11. Build Order

Each phase ends with a working, testable app. Stop after each phase for my review.

- **Phase 0 – Setup:** Next.js + TS + Tailwind, design tokens, Supabase CLI local project, `@supabase/ssr` clients + middleware, base layout (header, mobile nav), `lib/time.ts` with Asia/Manila helpers.
- **Phase 1 – Auth and profiles:** Google, Facebook and email auth; `profiles` table + trigger on sign-up; onboarding; roles; route protection for `/owner` and `/admin`.
- **Phase 2 – Owners and venues:** owner application + admin approval; venues, photos, courts, open hours (including 24/7), time-of-day rate rules with gap checks, `bookable_until`, payment details, cancellation policy; public venue pages; seed data for 8 sample venues around Alaminos (include at least one 24/7 court and one with day/night rates).
- **Phase 3 – Booking core:** `bookings` table, exclusion constraint, `create_booking`, `get_court_week`, weekly calendar UI, booking flow, My Bookings, owner accept/reject, `pg_cron` auto-accept, Realtime updates, SQL tests.
- **Phase 4 – Search and map:** `search_available_courts`, search page with filters, Leaflet map page.
- **Phase 5 – Cancellations and closures:** player/owner cancellation, closures with auto-cancel.
- **Phase 6 – Notifications:** notifications table, in-app bell, Edge Function with Resend email, web push + service worker, preferences, 2-hour reminders.
- **Phase 7 – Payments:** proof upload, owner confirmation, no-show, payment views on the owner dashboard.
- **Phase 8 – Open Play:** create/join/leave, public list, cancellation cascade.
- **Phase 9 – Reviews.**
- **Phase 10 – Admin panel, owner dashboard polish, PWA, and deployment** to Vercel + Supabase cloud.

## 12. Out of Scope for v1

Phone OTP login, SMS, Facebook Messenger notifications, online payment gateways (PayMongo etc.), refunds, platform fees, date-specific/holiday rates (only weekday + time-of-day rates in v1), recurring bookings, tournaments, coaching, Filipino language.

## 13. Assumptions to Confirm With Me

1. A single booking can span multiple consecutive hours (not just one hour).
2. The player cancellation policy is a cutoff in hours plus a note, set per **venue** (not per court).
3. Open Play participants pay the host outside the app; per-participant payment is not tracked in v1.
4. Owner-created Open Play bookings skip the approval step and have payment status `not_applicable`.
5. Approved owners' venues go live when they publish them, without a second admin approval.
6. Reminder timing is 2 hours before start.
7. Rate rules can differ by weekday as well as time of day (e.g., higher weekend rates); owners who don't need that apply one set of rules to all days.
8. A booking that spans two rate bands is charged hour by hour at each band's rate.
