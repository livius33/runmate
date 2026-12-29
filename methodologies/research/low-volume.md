# Research: runners with few weekly km, and when a plan is good enough

Status: research note for `lib/plan/generator/low-volume.ts`. Not a methodology template. Written 2026-12-28.

**Question.** What does a plan look like for someone who runs 5–40 km per week, and from what point does it no longer
prepare the race at all?

**Why.** A runner with 5 km per week got a 13-week marathon plan with 5 km per week and a longest run of 5 km. Two
causes: the peak was limited to 1.35 × today's km however much time there was, and nothing checked the result.

## Established beginner plans

Read from the plan tables on halhigdon.com (2026-12-28); km = miles × 1.61, race week left out.

| Plan | Weeks | First week | Biggest week | Longest run | Longest run / that week |
|---|---|---|---|---|---|
| Higdon Novice 1 Marathon | 18 | 15 mi = 24 km | 40 mi = 64 km | 20 mi = 32 km | 50 % |
| Higdon Novice 1 Half | 12 | 12 mi = 19 km | 23 mi = 37 km | 10 mi = 16 km | 43 % |
| Higdon Novice 10K | 8 | 7.5 mi = 12 km | 10.5 mi = 17 km | 5.5 mi = 9 km | 52 % |

The marathon plan grows by 40 km in 14 weeks (2.9 km per week) and 2.7 × its start; the half by 18 km in 10 weeks
(1.8 km per week). Percent rules (10–15 % per week, peak 1.35 ×) describe runners who already train a lot.

## Rules (convention, set by us from the table; not proven by studies)

| Rule | Value |
|---|---|
| Average growth below 20 km per week / from 20 km | 1.5 / 2 km per week, below the plans above |
| … past twice today's km (at least 25 km) | 1.5 km per week |
| One load week against the last one | at most + 2.5 / 3 km, or the template's percent if that is more |
| Up to (then the template's percents) | 10 km: 25, half: 40, marathon: 56 km per week |
| Applies to | runners below 40 km per week |
| Long run, share of the week | up to 40 % (10 km), 45 % (half), 50 % (marathon); 5 points less with 5 or more runs |
| Long run, step | 10 % over the longest run of 30 days (`long-run.md`), but always at least 1.5 km |
| Shortest run | 2 km below 15 km per week, 3 km below 25, else 5 |
| Hard sessions | from 20 km per week |
| Time limit of the long run | at least 165 min (half) and 195 min (marathon) until the km below are reached; at 8 min/km Daniels' 150 min would end at 18 km, at 12 min/km 120 min would end a half's long run at 10 km |
| Load week after a week the run days kept below the plan | grows from the week reached, not from the planned one; the taper shrinks from the peak reached |
| Most km per week | what the run days hold, with the same long-run limit for slow runners: the long run at its limit, every other run at most 80 % of it or 90 min (2026-12-29: 300 km on two days gave a run of 120 km) |

The 10 % limit for a single run comes from Frandsen 2025 (see `long-run.md`). The 1.5-km step goes past it for runs
under 15 km: 10 % of a 4-km run is less than one planning step. That is a deliberate exception, not a finding.

## The gate

Every new plan is checked when it is finished. It needs about 90 % of:

| Distance | Longest run | Biggest week |
|---|---|---|
| 10 km | 7 km | 14 km |
| Half | 14 km | 26 km |
| Marathon | 25 km | 44 km |

These are lower limits for finishing in one piece, below the beginner plans above; fewer than 30 km per week before a
marathon went with about twice the injury risk (Rasmussen 2013, see `peak-and-recovery.md`). A plan below them is refused
with the reason, the first race date that works, a shorter distance if one fits, and the start without a goal. A rebuild of
a running plan is not gated: its long runs may already be done.

## Without a goal

The base block starts at the runner's real km instead of 30 and grows by up to 1.5 km per week until 30 km. Someone who runs
nothing yet starts at 5 km (convention: two or three short runs). No easy run is longer than the long run or the longest
run known; with few run days the week gets lighter instead.
