---
description: "runmate — current position and accumulated context"
type: ProjectState
about: "runmate"
---

# Project State

## Project Reference

See: .paul/PROJECT.md (updated 2026-11-18)

**Core value:** A runner sees each day what to run and why; the plan can be changed freely and explains itself.
**Current focus:** v1.2 Data & Training — official data sources (Polar now, Garmin next) on the live app

## Current Position

Milestone: v1.2 Data & Training (v1.2.0); v1.1 complete 2026-12-04 (live on runmate.dev, stage A)
Phase: 18 (Operations) — 18-01 redesign, step 3 (one page per pull request): Läufe on `design/laeufe`; phase 19 (plan engine, review findings R1–R7) runs alongside on `fix/*` branches
Plan: 12-06 merged (#28). 16-01 blocked (Garmin's program needs a registered business). 15-02 waits for a Polar tester.
Next: Livius checks Läufe locally; then Analyse → Saison → Renntag → Einstellungen → Onboarding, marketing last.
Status: runmate.dev live; migrations up to 0012 on production
Last activity: 2026-12-17 — Läufe (list + detail) in the Plan page look; review findings R1–R7 handed to phase 19
Progress:
- v1.2 Data & Training: [████░░░░░░] 40%

## Loop Position

```
PLAN ──▶ APPLY ──▶ UNIFY
  ✓        ◉        ○      (18-01: steps 1–2 done, step 3 of 5: Läufe built)
```

## Accumulated Context

### Decisions

| Decision | Phase | Impact |
|----------|-------|--------|
| Planning for v1.1 in .paul/ (PAUL); v1.0 stays in docs/phases/. The PAUL command files are not committed (no licence for redistribution) | 8 | `.claude/` is local only |
| One milestone branch `feature/ship-v1.1`, one PR to main: the phases depend on each other and stacked PRs are not used | 8 | Phase-wise commits |
| Tests never use the production database: local Postgres (port 5433), dev server on port 3100, Clerk keyless dev instance | 8 | `.env.local` of the worktree only |
| Hosted pricing: Free + Plus (9 €/month, 79 €/year), 30-day Plus trial without a card, then Free | 9 | Replaces Basic 6 € / Plus ~10 € |
| Plan anpassen: four areas; every lever has preview, reason with numbers and a data check; past weeks unchanged; nothing changes silently | 10 | New change model in lib/plan |
| "Feature card" in Livius' note is read as the week review overlay (dashboard PR #120 made it airier; still too large) | 11 | To confirm with Livius |
| Design reference: `DESIGN.md` (third-party analysis of Vercel's design language) for type, spacing, radius, elevation and component shape; runmate's colours, German UI text and the wide-grid rule stay | 12 | Plan 12-02; the file and tasks 1–2 of the plan are on the branch `design/12-02-design-md` (pushed 2026-11-21, no pull request yet) |
| v1.1 closed at the launch; its open plans (12-02, 12-06, 12-07, 13-01) move to v1.2 phase 18 instead of holding the milestone open | 14 | One active milestone |
| Work outside PAUL (2026-12-02 … 12-04) recorded as retroactive phase 14; from now on every change gets a plan in .paul/ | 14 | PAUL is current again |
| Merge gate: local `npm run check -- --build --pr <nr>`, merge by rebase; no GitHub Actions | 12 | CLAUDE.md |
| Data sources: Strava not built (API terms 2026); order Polar → Garmin official → intervals.icu | 15 | docs/research/data-sources-2026.md |
| Polar stays hidden (no env vars) until a tester with a Polar watch can check it end to end; Garmin official moves ahead | 15 | 16-01 before 15-02 |
| Heute anpassen (17-01): time, body and heat change one day, on request, with a preview; the engine never does it alone (methodologies/research/today-fit.md) | 17 | PR #36 |
| Workouts for the watch (17-02): FIT files built in the browser without a new dependency; the same steps feed the intervals.icu calendar | 17 | PR #38 |
| intervals.icu (17-03) pulled forward: the official way to Garmin data while 16-01 is blocked. Its connection is one encrypted value in `settings` (no migration), left out of the export; hidden until `INTERVALS_CLIENT_ID/SECRET` are set | 17 | Needs the app registration |
| OAuth sources share one round trip (`/api/sources/[id]/authorize` + `/callback`, state cookie) | 15 | Reused by phases 16, 17 |
| Instagram defaults until Livius says otherwise: German only, every post approved, pipeline in its own local repository, handle as a config value, no post before runmate.dev and the Impressum are live | 13 | 13-01 tasks 2–4 built on them |

### Open questions for Livius

- Polar (15-02): Livius has no Polar account; who tests with a Polar watch? Until then Polar stays hidden
- intervals.icu (17-03): register the app there (free), set the two env vars, connect a test account, check that planned workouts reach a Garmin watch; check their attribution rules for Garmin data before opening it to users
- Garmin (16-01): blocked until there is a registered business (Gewerbe/company); the unofficial login carries on
- Redesign: Läufe (18-01 step 3) ok? Week groups in the list, the run card on the detail page, run-type colours (quality purple, long blue, easy teal)
- `COMP_EMAILS` in production: set now for the own account, or wait for billing?
- "Feature card" = the week review overlay? (11-02 was built on that reading)
- Redesign (12-02): the rollout ran on 2026-11-22 with the defaults from the checkpoint, all still open to change: darker text-only tokens for brand red and teal; the overlay without a "Später" button; the active tab in ink; app page titles 24 px (marketing 32/48). Also open: race chip in ink instead of red; header call to action secondary or ink; the "Bestzeit" label and the proper `pb_distance` fix; Garmin disconnect in red without a confirmation step
- Landing page text: the headline says "Sieben Methoden", the tabs and the facts row show eight method templates. Text change, outside the redesign
- Two overlapping profiles (Plan anpassen → Alltag and Settings → Mein Profil): merge them? Not part of 12-02
- Rule decisions from the sweep (08-02 SUMMARY): low-volume long-run share, 4-run low weeks, floors and caps
- ACWR after a pause (08-02 SUMMARY, second pass): suspend ACWR as the only fatigue trigger for 28 days after a marked pause of ≥ 4 days? Needs a line in adaptation.md first
- Glitch activities stored before the plausibility filter stay in the data: clean them up once, or leave them?
- Base block for an unknown runner shows the example easy pace; undated onboarding race time as a recent race?
- Retention of idle Free accounts (12 months) and the § 312k confirmation through Paddle (09-01 SUMMARY)
- Mail provider and sender address, or open sign-up without a waitlist (12-07)
- Deleting expired accounts on a schedule: yes or no, from when (12-07)
- AGB: is a cancellation through the form confirmed by e-mail to the account's address (12-05)
- Held cancellation requests (form request after a take-back waits for the owner's confirmation): compatible with § 312k BGB? To settle before stage B (12-05 SUMMARY)
- Trial restart after deleting an account (12-05 AC-8): accept it, or keep a hash of the address
- Link tokens as hashes, Garmin consumer pair in an env var, key ids for `ENCRYPTION_KEY` (12-07)
- Instagram (13-01): handle, account, Meta app and token; a private GitHub repository for the pipeline; start date

### Blockers

- Polar live (15-02) needs Livius' AccessLink client; Garmin official (16-01) needs Garmin's approval
- Stage B (billing) needs the business registration and the payment-provider decision
- `gitleaks` is not installed locally, so `npm run check` reports "fail" even when tsc, tests and build pass
