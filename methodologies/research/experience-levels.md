# Research: experience levels in plans — what the evidence can and cannot separate

Status: decision basis for the scaling work (not implemented, no plan yet). Not a methodology template. Written
2026-12-02. Builds on [modifiers.md](modifiers.md) §1–3 (novice, masters, high volume) and the load notes; adds no new
rules to the generator.

**Questions**

1. What does the literature say about differences between beginners, recreational and advanced runners in quality
   share, ramp rate, taper length and recovery-week frequency?
2. Which of these can a plan validly vary per level, and which should stay the same for everyone?

**Short answer**

- **Quality share: same ceiling for all.** ≥ 75–80 % low intensity by time is robust from elites to recreational runners
  (Seiler 2010; Campos 2022 review); in recreational runners polarized vs. threshold made no significant difference
  (Muñoz 2014). No study grades the *number* of quality sessions by experience — "1 key session for novices, 2 for the
  rest" is **convention**.
- **Ramp: the evidence is about spikes and absolute volume, not about labels.** A graded 10 % rule did not protect
  novices (Buist 2008). Large early increases (20–60 %/week) and single-run spikes (> 10 % over the 30-day longest run,
  Frandsen 2025, all levels) carry the risk signal; < 30 km/week before a marathon doubles injury risk (Rasmussen 2013).
  Novices have ~2× the injury rate per hour (Videbæk 2015). → Vary the **peak relative to current volume** and the
  **volume floor**, keep the spike rule universal.
- **Taper: no level effect shown.** Meta-analyses of trained athletes (Bosquet 2007, Wang 2023) and the large
  recreational-marathon dataset (Smyth & Lawlor 2021) point the same way (≈ 2–3 weeks, −40–60 % volume, keep
  intensity). → Taper by **distance**, not by level.
- **Recovery-week frequency: no trial.** 3:1 vs 4:1 is convention for every level (load-cycles.md); masters/novice
  "every 3rd week" in modifiers.md is a precaution, not a finding.
- **What can be separated validly:** things that follow from the runner's **data** (recent weekly km, longest run in
  30 days, race-derived VDOT, years running) — peak/start volume, long-run cap in minutes, paces (VDOT scales them,
  [vdot-paces.md](vdot-paces.md)), fuelling by duration ([race-fueling.md](race-fueling.md)). A self-reported label
  should only *tighten* these, never loosen them.

---

## 1. Evidence

| Lever | Source | Finding | Level-specific? |
|---|---|---|---|
| Intensity distribution | Seiler 2010, *Int J Sports Physiol Perform* 5(3):276–291; Campos et al. 2022, *Int J Sports Med* 43(4):305–316 | ≥ 70–80 % low intensity across levels; pyramidal and polarized beat threshold-heavy | No — same floor |
| Intensity distribution | Muñoz et al. 2014, *Int J Sports Physiol Perform* 9(2):265–272 | 30 recreational runners: polarized −5.0 % vs threshold −3.6 % 10 km, n.s. | Recreational only; no novice/advanced contrast |
| Injury rate | Videbæk et al. 2015, *Sports Med* 45(7):1017–1026 | 17.8 vs 7.7 injuries/1000 h (novice vs recreational) | Yes — risk, not dose-response |
| Ramp | Buist et al. 2008, *Am J Sports Med* 36(1):33–39 | Graded 10 % programme did not reduce novice injuries | Novices; negative result |
| Ramp | Damsted et al. 2019, *J Orthop Sports Phys Ther* 49(4):230–238 | 20–60 %/week increases: more injuries in the first 21 days | Mixed half-marathon cohort |
| Spikes | Frandsen et al. 2025, *Br J Sports Med* 59(17):1203–1210 | Single run > 10 % over 30-day longest: HRR 1.64–2.28; weekly ratio n.s. | All levels in one cohort |
| Volume floor | Rasmussen et al. 2013, *Int J Sports Phys Ther* 8(2):111–120 | < 30 km/week before a marathon: RR 2.02 | Low-volume runners |
| Performance | Doherty et al. 2020, *J Sci Med Sport* 23(2):182–188 | Weekly volume and longest run associated with marathon time (meta-regression, observational) | Continuous, not by label |
| Taper | Bosquet et al. 2007, *Med Sci Sports Exerc* 39(8):1358–1365; Wang et al. 2023, *PLoS One* 18(5):e0282838 | ≈ 2 weeks, −41–60 % volume, intensity kept | Trained athletes; no level moderator reported here |
| Taper | Smyth & Lawlor 2021, *Front Sports Act Living* 3:735220 | Recreational marathoners: disciplined 3-week taper ≈ 2.6 % faster | Recreational; supports the same taper |
| Masters | Tanaka & Seals 2008, *J Physiol* 586(1):55–63; Borges et al. 2016, *J Aging Phys Act* 24(1):149–157 | Performance declines with age; recovery differences in trained masters poorly evidenced | Age, weak |

All citations as in the existing notes (modifiers.md, peak-and-recovery.md, long-run.md, phases-and-taper.md,
workouts-and-intensity.md); none newly verified for this note.

## 2. What could differ per level (decision table)

| Lever | Vary by level? | How | Evidence |
|---|---|---|---|
| Start and peak volume | **Yes, from data** | peak ≤ g × current 12-week mean; g lower for novices (peak-and-recovery.md) | Moderate (Videbæk, Damsted, Rasmussen) |
| Volume floor warning (marathon) | Yes | < 30 km/week mean → warn | Moderate (Rasmussen) |
| Single-run spike cap | **No — universal** | `longRunSpikeMax` 0.10 for all | Moderate (Frandsen) |
| Weekly ramp % | Small tightening only | novice ≤ 0.04 net growth (modifiers.md), others template | Weak (Buist negative) |
| Long-run cap | Yes, **in minutes** | slow runners hit the minute cap before the km cap | Convention (long-run.md) |
| Key sessions per week | Convention | novice 1, others 2 (3 for high volume) | Convention |
| Low-intensity share | **No** | ≥ 75–80 % by time for all | Strong |
| Paces | Automatically | VDOT scaling, no level switch | Strong as table reproduction |
| Taper length/depth | **No** | by distance (phases-and-taper.md) | Strong (meta-analyses) / moderate (Smyth) |
| Recovery-week cadence | Convention | 3:1 for novice/masters, template otherwise | None |
| Fuelling | Automatically | by expected duration | Strong (consensus) |

## 3. Product decision needed

1. **Label vs. data.** Recommend: level is *derived* (12-week mean km, longest run 30 d, years running, VDOT) and a
   self-reported "Einsteiger" can only tighten limits. Otherwise a runner can select "Fortgeschritten" and lose the
   safeguards the data would have applied.
2. **How many levels.** The evidence supports two regimes (novice / everyone else) plus age and high volume as
   modifiers — not a 4- or 5-step ladder. More steps would be convention dressed as science.

## 4. Invariants a test could check (if levels are built)

1. Taper weeks and taper volume shares are identical for all levels at the same distance.
2. Easy time share ≥ 0.75 for every level and phase.
3. `longRunSpikeMax` = 0.10 regardless of level.
4. A novice plan never has a higher peak/current ratio, more key sessions, or a longer long-run minute cap than the
   same input as "experienced".
5. Paces depend only on VDOT/goal, never on the level label.

## 5. Strength of evidence

Strong: low-intensity share for all; taper by distance. Moderate: volume floor, spike rule, higher novice risk.
Weak/convention: key-session counts, recovery cadence by level, weekly ramp % by level, number of levels.

## 6. Decision

Option A (2026-12-03): keep the four labels in onboarding and storage (no data migration), but derive **one** internal
flag, `isNovice(profile, baseKm)` in `lib/plan/novice.ts`: label "novice" OR base volume (4-week mean) < 20 km/week.
The peak limit (over-base ≤ 1.25, growth ≤ 4 %), the recovery rhythm (every 3rd week) and the runs-per-week cap with its
key-session cap all read this flag and nothing else; no other code reads the label. `intermediate`, `advanced` and
`elite` produce identical plans on purpose.

Why: §3 — the evidence supports two regimes at most, so a four-step ladder would be convention dressed as science. Before
this change a runner below 20 km/week got the tighter peak but still the normal run count and recovery rhythm (half a
safeguard); a self-reported "Fortgeschritten" at 15 km/week now gets the same protection the data would apply (§3.1:
a label may only tighten).

Rejected: (B) a real ladder with per-level differences — no evidence for the steps; (C) deleting the question — loses
the self-report that can still tighten limits, and would need a migration of stored profiles; (D) deriving the level
fully from data (12-week mean, longest run, years running) — sound, but a larger change that needs inputs the generator
does not receive yet; revisit with the scaling work.
