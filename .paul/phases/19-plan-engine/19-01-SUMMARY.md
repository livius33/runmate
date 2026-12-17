---
phase: 19-plan-engine
plan: 01
completed: null
description: "Plan-engine review: R1–R6 already done or decided against; R7 LTHR zones switched on"
type: Summary
about: "runmate"
---


# Phase 19 Plan 01: Plan-engine review Summary

**One pull request (`fix/lthr-zones`), not merged yet. No migration.**

| AC | Result |
|----|--------|
| 1 LTHR on | `LTHR_ZONES_ENABLED = true`; stored `lthr` + LTHR → Friel zones (Z4 top = LTHR = threshold cap) |
| 2 Tests §7.6–7.8 | tests/scope/profile.test.ts: fixed boundaries for LTHR 170, sweep 130–200, race caps HFmax-based with "Beispielwert" |
| 3 Ratio warning | `lthrWarnings()` / `LTHR_RATIO` [0.80, 0.95]; `validateProfile` returns `warnings`; `PUT /api/profile` passes them on |
| 4 Citation | hr.ts names Friel's run zones (blog/TrainingPeaks, Training Bible 3rd ed.) and hr-model.md §3.2 |
| 5 Green | tsc, vitest, `npm run check` |

R1, R2, R5, R6 were already fixed in phase 14 (#12–#14, #17); R3 and R4 are deliberate decisions backed by
research/experience-levels.md and research/hr-model.md §1. Details in 19-01-PLAN.md.

**User impact:** the profile form shows the LTHR field and the zone-model choice. Only runners who pick "LTHR" (with an
LTHR) get other zones and caps; a profile row that still holds `zone_model = 'lthr'` and an LTHR from before the model
was hidden switches to LTHR zones.

**Open:** the UI does not show `warnings` yet (Astryx move of the settings page).
