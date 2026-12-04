---
phase: 14-training-model
plan: 01
completed: 2026-12-04
description: "Training model after the launch (retroactive): PRs #12–#17, #19, #24, #26"
type: Summary
about: "runmate"
---


# Phase 14 Plan 01: Training model after the launch Summary

**Nine pull requests merged between 2026-12-03 and 2026-12-04. Migration `0011_hr-zones-own` applied to production
on 2026-12-04.**

| AC | Result | PR |
|----|--------|----|
| 1 VDOT paces | Daniels–Gilbert paces, level-neutral offsets; golden table and plausibility invariants | #12 |
| 2 Fuelling by time | Gels by time, real spacing shown, none in the last 20 min | #13 |
| 3 Race HR as guard | HR only caps, pace and feel lead | #16 |
| 4 HFmax | Tanaka from age unless set (#14); learned from runs, source visible, hints for raised values (#17) | #14, #17 |
| 5 HR zones | Own and Garmin zones with zone table (#24); defaults 70/80/87/92 %, marathon cap 87 % (#26). Review fix: Garmin factory zones ignored, reset sticks, one cap everywhere | #24, #26 |
| 6 Green | Local check per PR | — |

Also: one novice switch for peak, recovery rhythm and run cap (#15); long-run race-pace block checked against the
long-run cap (#19).

**Deviation:** #24 and #26 were merged with `--squash` instead of the repo's `--rebase`, and #26 after a rebase without
a fresh `--build --pr` run (tsc and tests were green; gitleaks is not installed on the machine).
