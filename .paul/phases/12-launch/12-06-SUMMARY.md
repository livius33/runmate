---
phase: 12-launch
plan: 06
completed: 2026-12-04
description: "drizzle-orm 0.45 behind logText, 256 KB JSON cap for every signed-in route, Dependabot (npm), community files"
type: Summary
about: "runmate"
---


# Phase 12 Plan 06: Dependency update and safe logging Summary

**Branch `fix/drizzle-update-safe-logging` (run as v1.2 phase 18, plan number kept). `npm audit --omit=dev`: only the
zod 3 advisory is left, documented in SECURITY.md. tsc, full vitest run and build green locally.**

| AC | Result |
|----|--------|
| 1 Log helper | `lib/server/log.ts` `logText`: name, code, the first non-wrapper message of the `cause` chain, cut before "Failed query"/"params:", 300 chars; tests with a wrapped drizzle error |
| 2 No raw error logging | 26 files switched to `logText(err)`; `tests/server/log.test.ts` fails on any log call in app/ or lib/ (vendor excluded) that prints `.message` or an error object |
| 3 drizzle-orm | 0.38 → 0.45.4 (fixes GHSA-gpj5-g38j-94v9); `drizzle-kit generate`: no schema change; the four tests that read the driver message assert on `cause` (the plan said three) |
| 4 Body limits | `jsonBody(req)` reads every JSON body of a signed-in route with 256 KB; `withUser` answers `BodyTooLargeError` with 413; the public cancellation form uses `readJson` directly; plan edits refuse > 800 days and the runner profile more keys than questions, both before zod; a static test forbids `req.json()` in app/api |
| 5 Audit | Only zod (GHSA-mrhx-c7xc-m3w5) left; SECURITY.md "Known advisories" explains why it is not reachable beyond one's own request |
| 6 Repo files | `.github/dependabot.yml` for npm only (no github-actions ecosystem: the repo has no workflows and the owner uses no Actions minutes), issue templates (bug, idea; German), `CODE_OF_CONDUCT.md`; SECURITY.md updated (no CI, Polar tokens, live instance) |
| 7 Green | See above |

**Deviation:** `feedback/week` has no collection in its body (rating, fatigue, note): the 256 KB cap covers it, no
extra check. drizzle-kit stays at 0.29 (works with orm 0.45; update later with Dependabot).

**Left for later:** zod 4 migration (own plan); drizzle-kit update.
