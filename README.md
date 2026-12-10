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
