---
phase: 15-polar
plan: 01
completed: 2026-12-04
description: "Polar AccessLink source; PR #27 merged 2026-12-04"
type: Summary
about: "runmate"
---


# Phase 15 Plan 01: Polar AccessLink source Summary

**PR #27 merged by rebase on 2026-12-04 after migration `0012_polar_accounts` was applied to production; deployed.
Polar stays hidden until `POLAR_CLIENT_ID`/`POLAR_CLIENT_SECRET` are set. Local check: tsc, vitest (all files incl. 16 new Polar tests and the contract test for
`polar`), build green; gitleaks skipped (not installed), so the check reports "fail".**

| AC | Result |
|----|--------|
| 1 Contract | `polar` passes the contract test (activities, FIT detail with aligned streams, nights, status without secrets) |
| 2 Switch | `meta.available` is a getter on the two env vars; status returns "not connected" without touching the DB |
| 3 OAuth | Generic routes for every `auth: 'oauth'` source; state cookie scoped to the callback path, 10 min |
| 4 Storage | `polar_accounts` with `token_enc`; `SECRET_COLUMNS` updated; export/deletion tests updated |
| 5 Revocation | `DELETE /v3/users/{id}` on disconnect and in `deleteAccount` (`revokePolar`) |
| 6 Docs | Datenschutz §2.5 Polar Flow; `.env.example`; CLAUDE.md directory list; research note marked built |
| 7 Green | See above |

Mapping choices: Polar's summary has no moving time, elevation or cadence (FIT detail fills the streams); night HR is
Nightly Recharge's 4-hour average (compared only with the runner's own baseline); `hrvStatus` stays null.

**Not verified:** a real Polar account (needs the operator's AccessLink client); the Settings card in a browser.

**Left for 15-02:** webhook, Polar attribution in activity views (§3.1.5), production setup.
