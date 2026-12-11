# Alaminos Pikol

Pickleball court reservations for Alaminos City, Pangasinan. Built with Next.js (App Router) and Supabase.

- Product spec: [alaminos-pikol-plan.md](alaminos-pikol-plan.md)
- Local setup, admin access, OAuth and cloud deployment: [docs/SETUP.md](docs/SETUP.md)

## Quick start

```bash
pnpm install
pnpm db:start
pnpm dev
```

## Status

- [x] Phase 0: setup, design tokens, Supabase clients and proxy, base layout, Asia/Manila time helpers
- [x] Phase 1: email, Google and Facebook auth; profiles; onboarding; roles; guards for `/owner` and `/admin`
- [x] Phase 2: owner applications and admin approval; venues, photos, courts; open hours (incl. 24/7 and past midnight); time-of-day rates with gap checks; booking window; payment details; cancellation policy; public venue and court pages; 8 seeded venues
- [x] Phase 3: bookings with a slot-hold constraint; server-side pricing (per hour, across rate bands and midnight); weekly court calendar with live updates; booking sheet; My bookings; owner requests with a 5-minute countdown, accept/reject; auto-accept every minute (pg_cron)
- [x] Phase 4: search for courts free for a whole time range (across midnight too) with the total price, filters (indoor/outdoor, lights, max total, venue) and sorting; search results open the court with those hours picked; Leaflet map of all venues with preview cards
- [x] Phase 5: player cancellation (until the venue's cutoff; pending requests any time before start); owner cancellation with a reason; court closures for one court or a whole venue that cancel overlapping bookings, show as "Closed" on calendars and drop out of search
- [x] Phase 6: notifications for every booking and owner-application event (in-app bell with a live unread count, email via Resend, web push with a service worker); email/push preferences; push prompt on the owner dashboard; reminders 2 hours before a booking
- [x] Phase 7: payments after play: GCash proof upload (screenshot + reference) once the booking starts, owner confirm/reject with a note, "mark paid" for cash, no-shows after the booking ends, a player's no-show/unpaid history on the owner's booking page, and a Payments page and dashboard summary for owners
- [x] Phase 8: Open Play: players host on their confirmed bookings, owners host on their own courts (auto-accepted, no payment); race-safe join and leave; a public list filtered by date, venue and skill level; session pages with the roster for hosts; cancelling or rejecting the booking cancels the session and notifies everyone; Open Play hours on court calendars; live sessions on the home page
- [x] Phase 9: reviews: players rate a venue (1–5 stars + comment) once per completed booking (ended, confirmed, not a no-show); owners post one public reply per review; admins hide/unhide reviews; average rating and count on venue cards, venue pages and search results, with a "Best rated" sort; owner Reviews page and dashboard summary
- [ ] Phase 10: admin panel (overview, owner applications, venue suspension with a note to the owner, user search with suspend and role changes, review moderation, bookings per venue per week); owner calendar (all courts for a day, or one court for a week, with player names); installable PWA with an offline page and app shortcuts; security headers; production deployment checklist. **Not yet deployed:** see "Deploying to production" in [docs/SETUP.md](docs/SETUP.md)
