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
- [ ] Phase 2: owners and venues
