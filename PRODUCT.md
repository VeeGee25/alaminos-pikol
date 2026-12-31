# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

- **Players** in Alaminos City, Pangasinan, mostly on phones. They want to find a court that is free at a given date and time, book it, and keep track of that booking. They can also host or join Open Play.
- **Court owners** who list venues and courts. They answer booking requests (often from a phone, within a 5-minute window), set hours and rates, close courts for rain or maintenance, and record GCash and cash payments.
- **Admin** (the operator) who approves owner applications, sets up venues and owners, moderates reviews and handles reported problems.

Priority depends on the screen: public and player screens favor players; owner screens favor owners.

## Product Purpose

Alaminos Pikol is where pickleball courts in Alaminos City are found and reserved. One platform serves many owners, each with one or more venues and courts. Success means players can see real availability and book without contacting each venue, and owners can run their bookings and payments from the app.

It is live at alaminos-pikol.vercel.app with real courts in use.

## Positioning

A local booking platform for Alaminos City alone: live court schedules across its venues, with the way local venues already work built in (GCash or cash paid after play, owner approval with auto-accept, two-way Google Sheets sync with an owner's existing schedule).

## Operating Context

- Browsing, search, calendars and the map are public. Booking needs an account and a completed profile.
- A new request holds the slot. The owner has 5 minutes to accept or reject before it is accepted automatically; bookings starting within 30 minutes are accepted immediately.
- Payment happens after play: GCash proof (screenshot and reference) confirmed by the owner, or cash at the venue.
- Notifications arrive in-app, by email and by web push. On iPhones, push needs the app added to the Home Screen.
- Some owners already keep their schedule in a Google Sheet.
- All times are Asia/Manila. Prices are in Philippine pesos.

## Capabilities and Constraints

- Search by date, start time and duration; map; venue and court pages; weekly court calendar with live updates.
- Bookings, cancellations, closures, payment tracking, no-shows, Open Play, reviews with owner replies, owner and admin dashboards, problem reports, installable PWA.
- Free trial: no platform fees and no payment gateway. The stack must run on free tiers.
- Out of scope for v1: phone OTP, SMS, Messenger notifications, online payment gateways, refunds, holiday rates, recurring bookings, tournaments, coaching, Filipino language.

## Brand Commitments

Must survive any redesign:

- The name **Alaminos Pikol** and the current logo (`components/layout/Logo.tsx`, `app/icon.svg`, `public/logo/`).
- The deep green, cream and pickleball yellow-green colors (tokens in `app/globals.css`).
- The animated landing scenes: the parallax hero, the scrolling pickleball and the phone animation (`components/home/`).

Current headlines and copy are open to change. The language is English.

## Evidence on Hand

- Real courts and bookings on the live site. The venues in the repo's seed data are samples, not evidence.
- Home page photos are stock images from Unsplash, credited at `/credits`; they do not show the listed venues.
- No confirmed testimonials, usage figures, press or case studies. Do not invent them.

## Product Principles

1. Availability shown to players must be true: held, booked and closed hours are never offered.
2. Fit the phone first: players and owners act on small screens, sometimes under a time limit.
3. Favor the person whose screen it is: players on public and booking screens, owners on owner screens.
4. Match how local venues already operate (pay after play, GCash or cash, existing spreadsheets) instead of requiring new habits.
5. State only what is real about venues, prices and activity.

## Accessibility & Inclusion

- WCAG AA contrast.
- Keyboard navigation on the calendar grid, visible focus states and aria labels.
- Calendar states are shown with icons or text, never color alone.
- Large tap targets.
- Motion respects `prefers-reduced-motion`.
