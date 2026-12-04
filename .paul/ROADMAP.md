---
description: "runmate — milestone and phase structure"
type: Roadmap
about: "runmate"
---

# Roadmap: runmate

## Overview

v1.0 "Launch" (phases 1–7, docs/LAUNCH-PLAN.md) turned the private dashboard into a multi-user product in its own
repo. v1.1 "Shipping-ready" makes that product safe to put in front of strangers: tested, priced, with a plan page
that changes the whole plan, an onboarding that works for a new runner, and its own deployment. v1.2 "Data &
Training" makes the numbers right for any runner and brings official data sources in place of the Garmin login.

## Milestones

| Version | Name | Phases | Status | Completed |
|---------|------|--------|--------|-----------|
| v1.0 | Launch | 1–7 | ✅ Merged (docs/phases/) | 2026-11-04 |
| v1.1 | Shipping-ready | 8–13 | ✅ Live on runmate.dev (stage A); 12-02, 12-06, 12-07, 13-01 carried to phase 18 | 2026-12-04 |
| v1.2 | Data & Training | 14–18 | 🚧 In progress | - |

## Current Milestone

**v1.2 Data & Training** (v1.2.0)

| Phase | Name | Plans | Status |
|-------|------|-------|--------|
| 14 | Training model after the launch | 14-01 | ✅ 2026-12-04 (retroactive: PRs #12–#17, #19, #24, #26) |
| 15 | Polar | 15-01, 15-02 | 🚧 15-01 merged 2026-12-04 (PR #27, migration 0012 on production; hidden until the env vars are set); 15-02 waits for a tester with a Polar watch |
| 16 | Garmin official API | 16-01 | ⏸ blocked: the developer program needs a registered business; Livius has none (2026-12-04). The unofficial login stays |
| 17 | intervals.icu | — | 📋 not planned yet |
| 18 | Operations (carried from v1.1) | 12-06, 18-01, 12-07, 13-01 | 🚧 12-06 merged (#28); 18-01 redesign with Astryx started (replaces 12-02); 12-07, 13-01 wait for decisions |

**Order (2026-12-04, updated):** 12-06 ✅ → 18-01 redesign with Astryx, page by page → 17 intervals.icu → 15-02 when a
tester with a Polar watch is there → 16-01 once there is a registered business → 12-07, 13-01.

### Phase 14: Training model after the launch
**Goal:** paces, fuelling, HFmax and HR zones follow the runner's own data, with a visible source.
- 14-01 VDOT paces, fuelling by time, race HR as guard, HFmax (age → runs → own), zones own > Garmin > default

### Phase 15: Polar
**Goal:** Polar runners connect without a password and get runs, detail, sleep and HRV.
- 15-01 AccessLink source + generic OAuth round trip (PR #27)
- 15-02 Live on runmate.dev (client, migration, merge, end-to-end), webhook, Polar attribution

### Phase 16: Garmin official API
**Goal:** Garmin runners connect through Garmin's developer program; the login becomes a self-host fallback.
- 16-01 Application (Livius), OAuth + push webhook adapter replacing the placeholder, attribution, migration path

### Phase 17: intervals.icu
**Goal:** COROS, Suunto and Wahoo runners who use intervals.icu get their data in through one OAuth integration.
- To plan after 16-01 (docs/research/data-sources-2026.md §9)

### Phase 18: Operations (carried from v1.1)
**Goal:** what v1.1 left open, in the order the risks suggest.
- 12-06 drizzle-orm update behind a log helper, bounded bodies, Dependabot config (Dependabot without Actions only)
- 12-07 Mail and scheduled jobs (checkpoint: provider, deletion schedule)
- 18-01 Redesign on Astryx (meta/astryx): foundation + shell first, then one page per pull request. Replaces 12-02
  (branch `design/12-02-design-md` is dropped once 18-01 is through)
- 13-01 Instagram: parked until Livius has handle and account

---

## Milestone v1.1 Shipping-ready (complete 2026-12-04)

| Phase | Name | Plans | Status |
|-------|------|-------|--------|
| 8 | Test Sweep & Fixes | 08-01 … 08-03 | ✅ 2026-11-18 |
| 9 | Free + Plus | 09-01 | ✅ 2026-11-18 |
| 10 | Plan anpassen | 10-01 … 10-03 | ✅ 2026-11-18 |
| 11 | Onboarding & Polish | 11-01, 11-02 | ✅ 2026-11-18 (11-02: reading to confirm) |
| 12 | Launch | 12-01 … 12-07 | ✅ live 2026-12-04: 12-01 (stage A), 12-03, 12-04 (#8), 12-05 (#9); 12-02, 12-06, 12-07 → phase 18 |
| 13 | Instagram | 13-01 | ⏸ tasks 2–4 built as a dry run; parked in phase 18 |

### Phase 8: Test Sweep & Fixes
**Goal:** every feature does what it says, including the paths nobody clicks every day.
- 08-01 Plan edits keep every session field (kettlebell toggle jumps back: the save schema drops `strength`)
- 08-02 Sweep by four test agents: week editor + plan APIs · plan generator · plan adapter (engine, suggestions,
  pause) · data in/out, account, tenant isolation, secret scan. Each bug: failing test, fix, commit
- 08-03 Browser walkthrough as a new user on a local database (sign-up → onboarding → plan → edit → anpassen)

### Phase 9: Free + Plus
**Goal:** the hosted app has two states a runner understands, and nobody is locked out of their data.
- Self-host: everything, free. Hosted Free: sources, analysis, insights, one plan edited by hand, engine suggestions
  visible, export + delete. Plus: suggestions applied automatically, whole-plan rebuild (goal, date, interruption),
  several plans / B-race / own method, race-day tools, sleep and HRV in the plan
- Plus 9 €/month or 79 €/year; 30 days Plus without a card, then Free (not "expired")
- Code: `basic` tier becomes the free state, two Paddle prices instead of four, pricing page, upsell texts, docs

### Phase 10: Plan anpassen
**Goal:** one page changes the whole plan, as freely as the data allows, and explains every change.
- 10-01 Research note: changing goal/date/volume mid-plan, return after illness/injury/break, data needed per lever
- 10-02 Change model in lib: lever → preview (before/after: weekly km, key sessions, taper) → reason with numbers →
  data check (recommendation only with enough data; otherwise say what is missing and allow a manual value);
  past weeks stay as they are; undo
- 10-03 Page in four areas on a wide grid: Ziel und Rennen · Alltag · Unterbrechung · Vorschläge und Verlauf

### Phase 11: Onboarding & Polish
**Goal:** a new runner gets from sign-up to a useful overview without help.
- 11-01 Sign in → connect a data source (or skip) → goals, race and profile → first plan → overview; empty states
  on every page; running topics only
- 11-02 Week review card: short and to the point

### Phase 12: Launch
**Goal:** runmate.dev serves this repo, and the repo is public.
- 12-01 Deployment: own Vercel project, env, cron, domain move, Clerk production (incl. Google/Apple sign-in),
  Paddle prices, legal placeholders, secret scan, repo public, announcement. Steps with secrets are Livius'
- 12-02 Redesign after `DESIGN.md`: tokens, shared primitives, every page; checkpoint after three reference screens
- 12-03 Security review before launch: findings of 2026-11-21 and their fixes
- 12-04 Hardening before the first deployment (sign-up route, headers, allowlist, consent, throttles)
- 12-05 Billing hardening before stage B (cancellation form, second subscription, deletion, reconciliation)
- 12-06 drizzle-orm update behind a log helper, bounded bodies, Dependabot config
- 12-07 Mail and scheduled jobs (checkpoint: provider, deletion schedule)

### Phase 13: Instagram
**Goal:** an Instagram account that posts four times a week from sourced material, with Livius approving, not writing.
- 13-01 Account, content pipeline (planner, fact check, renderer, approval, publisher, insights)

## Later

Billing stage B (payment provider decision, docs/billing/STRIPE-CLERK-DESIGN.md), Strava only after a written answer
from Strava (research §1), English UI, native wrapper, COROS/Suunto partner programmes.
