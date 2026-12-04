---
phase: 12-launch
plan: 01
completed: 2026-12-04
description: "Deployment stage A: runmate.dev serves this repo (Vercel, Neon, Clerk production), sign-up by invitation, no billing"
type: Summary
about: "runmate"
---


# Phase 12 Plan 01: Deployment Summary

**runmate.dev serves this repo since 2026-12-04 (stage A: no billing, everything free). Vercel project `runmate`
builds `main` only; Neon project `runmate` (`steep-wave-98481259`, eu-central-1) holds the data, all migrations
applied; Clerk production instance on runmate.dev. Sign-up is open by invitation (`ALLOWED_EMAILS`).**

| AC | Result |
|----|--------|
| 1 Merged, CI green | Milestone branch merged as PR #4 (2026-11-20). GitHub Actions were dropped on 2026-12-03 (PR #18): the gate is the local `npm run check -- --build --pr <nr>` |
| 2 Build without DB/keys | Kept; part of the local check |
| 3 DEPLOY.md | Written in 12-05; the env list grew by `COMP_EMAILS` (#22) and the invite mode (#23) |
| 4 No personal data | Product name and texts cleaned (#20); README for a public audience (#11) |
| 5 Stage A smoke test | Partly: `/`, `/sign-in`, `/sign-up` answer 200 after the deploy of 2026-12-04; a full walkthrough as a new user is still open (Livius registers) |
| 6 Stage B checkout | Not started: billing stays off until the business registration and the payment provider decision (docs/billing/STRIPE-CLERK-DESIGN.md) |
| 7 Repo public on Livius' word | Public since 2026-11-19 |

Beyond the plan, all on 2026-12-04: Next.js preset and Node 22 pinned for Vercel (#21); `COMP_EMAILS` gives
verified operator/tester accounts Plus without payment (#22); `/sign-up` in invite mode without billing (#23);
`/sign-up` 500 in production fixed by a ClerkProvider layout (#25).

**Not verified:** a full new-user walkthrough on runmate.dev; Garmin sync from the production server.

**Left for later:** stage B (billing) → v1.2 phase 18 or later; `COMP_EMAILS` not set in production yet.
