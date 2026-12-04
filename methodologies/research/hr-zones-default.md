# Research: the default HR zones — %HFmax shares, %HRR, own/Garmin zones, consequences for the engine

Status: research note for a change to `SHARES.hrmax` in `lib/analytics/hr.ts` and for own/imported zones in
`lib/profile.ts`. Not a methodology template. Written 2026-12-04. Extends [hr-model.md](hr-model.md) §3 and
[paces.md](paces.md) §2–2.1; replaces the "Z2 130–142, Z4 155–170" mapping in paces.md §2 once implemented.

**Problem.** The default model `hrmax` uses `SHARES.hrmax = [0.65, 0.71, 0.775, 0.85]`. With HFmax 200, Z5 "VO2max"
starts at 170 bpm, but marathoners race at 87–91 % HFmax (Billat 2012/2022, see hr-model.md §1) — so marathon pace shows
as Z5, half-marathon and threshold work as Z5, and the easy-run cap (Z2 top, 71 %) sits far below the first threshold
of most runners. Resting HR does not enter the zones.

**Questions**

1. Which five-zone boundaries for runners are measured or conventional: %HFmax (Garmin 50/60/70/80/90, Seiler /
   Olympiatoppen, Daniels), %HRR (Karvonen, ACSM), %LTHR (Friel)? Where do VT1/VT2 (≈ LT1/LT2) sit in %HFmax and %HRR?
2. Which default for runmate when only HFmax (and maybe resting HR) is known — %HRR when resting HR is known, else
   %HFmax? Concrete shares, so that marathon race HR falls at the Z3/Z4 border or in Z4, HM in Z4, 10 km at Z4/Z5,
   easy runs in Z2.
3. What changes in the engine (`blockHrCap`, `raceHr`, race-day caps, planned load, time in zone)? Does `raceHr` need
   to change; how do Z4 top and race caps stay consistent?
4. Own or Garmin-imported zones (five floors) will take precedence: how should engine caps use them, and which
   plausibility checks apply?
5. Which fields does Garmin Connect deliver for a user's HR zones (endpoint, field names)? What is documented, what is
   only seen in third-party code, what is assumed?

**Short answer**

- **Thresholds in runners sit much higher than runmate's zones.** In 1,272 treadmill tests (Benítez-Muñoz et al. 2024)
  VT1 was at 74.6–80.8 % HFmax in men and 77.9–82.9 % in women (low → high training status), VT2 at 90.6–94.6 % and
  93.1–95.6 %. In 1,411 runners (Esteve-Lanao et al. 2026, HR peak of the test) VT1 85.1 %, VT2 93.5 %. In 51 active
  young adults (Turnšek et al. 2026) VT1 79.2 % HFmax = 71.5 % HRR, VT2 92.5 % HFmax = 89.2 % HRR. runmate's Z2 top
  (71 %) is below VT1 for almost everyone, its Z4 top (85 %) below VT2 for almost everyone.
- **New default (%HFmax): `SHARES.hrmax = [0.70, 0.80, 0.87, 0.92]`.** Z1 < 70 %, Z2 70–80 % (easy, ≈ VT1 at the top),
  Z3 80–87 % (steady / marathon-ish), Z4 87–92 % (marathon race to threshold, ≈ VT2 at the top), Z5 ≥ 92 %. The two
  upper boundaries are where the Seiler/Olympiatoppen scale (82/87/92) and Daniels' threshold band (T 88–92 % HFmax)
  agree and where measured VT2 lies; the Z2 top follows Daniels' easy band (E ≤ 79 %) and the mean VT1 of
  moderately/well-trained runners (≈ 79–81 %). HFmax 200 → 140 / 160 / 174 / 184; HFmax 190 → 133 / 152 / 165 / 175.
  Marathon race HR 88–91 % → Z4 (Billat 2012's 87 % → Z3/Z4 border), HM 90–93 % → Z4 up to the Z5 border, 10 km
  93–95 % → Z5 just above the border, easy runs → Z2.
- **%HRR: not the default, also not when resting HR is known.** Population %HRR anchors predict VT1/VT2 no better than
  %HFmax anchors (VT1 MAE 9.5 vs 9.3 bpm, VT2 4.0 vs 3.9 bpm; Turnšek 2026); a typed resting HR adds noise. Offer an
  optional `hrr` model with **[0.56, 0.71, 0.81, 0.89] of HRR** (same bpm as the default at HFmax 190 / rest 60;
  0.71 and 0.89 match Turnšek's VT1/VT2 in %HRR), usable only with an own or measured resting HR.
- **Engine.** `blockHrCap` (Z4 top) moves from 0.85 to 0.92·HFmax — right for threshold work (Daniels T 88–92 %, VT2
  ≈ 92–94 %). `raceHr` is already independent of the zones; keep its shares in this change, fix its comment, and add
  invariant tests (marathon cap inside Z3, HM cap inside Z4, 10 km cap at the Z5 floor). Separate decision (§3.3):
  raise the marathon cap 0.85 → 0.87 (= Z4 floor). Race-day start caps for HM/10 km must stop using Z4 top (they would
  jump to 0.92, above the HM race cap) → explicit `hrAt(0.85)`. Time in zone is stored per run → bump
  `METRICS_VERSION` and backfill.
- **Own/Garmin zones.** Map five floors to runmate's zones as `[0, z2Floor, z3Floor, z4Floor, z5Floor, ∞)` (time below
  `zone1Floor` counts as Z1). Engine caps use the own zones (easy cap = Z3 floor, threshold cap = Z5 floor) only
  inside plausibility windows; outside them the engine falls back to the default shares and says so.
- **Garmin.** `GET /biometric-service/heartRateZones` returns a list, one entry per sport (`DEFAULT`, `RUNNING`, …),
  with `trainingMethod` (`HR_MAX` | `HR_RESERVE` | `LACTATE_THRESHOLD`), `zone1Floor`…`zone5Floor`,
  `maxHeartRateUsed`, `restingHeartRateUsed`, `lactateThresholdHeartRateUsed`, `restingHrAutoUpdateUsed` — **seen in
  open-source client code** (garmin_mcp), not in an official schema. Garmin's official Personal API lists
  `GET /biometric-service/heartRateZones/v2` (`HeartRateZonesDTO`) — field list not read. Details §5.

---

## 1. Where the thresholds are, and what the conventions say

### 1.1 Evidence: VT1/VT2 (≈ LT1/LT2) in %HFmax and %HRR

| Source | Design | VT1 | VT2 |
|---|---|---|---|
| Benítez-Muñoz, Benito, Guisado-Cuadrado, Cupeiro, Peinado 2024, *Eur J Appl Physiol*, doi:[10.1007/s00421-024-05622-z](https://doi.org/10.1007/s00421-024-05622-z) | 971 men / 301 women, ramp treadmill test, 3 training-status clusters | Men 74.6 / 78.6 / 80.8 % HFmax (low / medium / high); women 77.9 / 81.0 / 82.9 % | Men 90.6 / 93.5 / 94.6 %; women 93.1 / 94.6 / 95.6 % |
| Esteve-Lanao, Sellés-Pérez, Arévalo-Chico, Cejuela 2026, *Sports* 14(1):29, doi:[10.3390/sports14010029](https://doi.org/10.3390/sports14010029) | 1,411 endurance-trained runners, treadmill + gas exchange; HR relative to test HR peak | 85.1 ± 4.6 % (men 84.2, women 86.2) | 93.5 ± 2.5 % (men 93.0, women 94.2) |
| Turnšek, Iskra, Paravlić 2026, *Front Cardiovasc Med*, doi:[10.3389/fcvm.2026.1853384](https://doi.org/10.3389/fcvm.2026.1853384) | 51 active young adults, CPET; agreement of fixed anchors with measured thresholds | 79.2 ± 7.8 % HFmax; 71.5 % HRR (median) | 92.5 % HFmax; 89.2 % HRR |
| Seiler 2010, *Int J Sports Physiol Perform* 5(3):276–291, doi:[10.1123/ijspp.5.3.276](https://doi.org/10.1123/ijspp.5.3.276) | Review; Norwegian Olympiatoppen 5-zone scale (lactate-anchored) | Z1 60–72 %, Z2 72–82 % (1.5–2.5 mmol/L) | Z3 82–87 % (2.5–4), Z4 88–92 % (4–6), Z5 ≈ 92–97 % |
| Daniels 2014, *Daniels' Running Formula*, 3rd ed. [B] | Coaching standard | E 65–79 % HFmax | M 80–90 %, T 88–92 %, I ≈ 98–100 % |
| Garmin owner's manuals ("Heart Rate Zone Calculations", e.g. [Forerunner 245](https://www8.garmin.com/manuals-apac/webhelp/forerunner245245music/EN-SG/GUID-931BB1F6-0716-4387-9EB0-E6EEDBF5DD09-9894.html)) | Device default | Z1 50–60, Z2 60–70, Z3 70–80 % HFmax | Z4 80–90, Z5 90–100 % |
| Garber et al. 2011 (ACSM), doi:[10.1249/MSS.0b013e318213fefb](https://doi.org/10.1249/MSS.0b013e318213fefb) | Health guideline | moderate 40–59 % HRR (64–76 % HFmax) | vigorous 60–89 % HRR (77–95 %), near-maximal ≥ 90 % HRR |
| Friel 2009 (see hr-model.md §3) | LTHR run zones | Z2 85–89 % LTHR | Z4 95–99 %, Z5 ≥ 100 % LTHR |
| Mann, Lamberts, Lambert 2013, *Sports Med* 43(7):613–625, doi:[10.1007/s40279-013-0045-x](https://doi.org/10.1007/s40279-013-0045-x) | Review | Fixed %HFmax/%VO2max do not put everyone in the same metabolic domain; thresholds are better anchors | — |
| Billat et al. 2012 / 2022 (hr-model.md §1) | Marathon race HR | — | 87 % resp. 88–91 % HFmax from km 5 to the finish |

**Reading.**

- VT2 is tight: 90–96 % HFmax across studies, SD ≈ 2.5 %. The VT2 estimate from a fixed %HFmax is good (MAE ≈ 4 bpm,
  Turnšek 2026). A Z4/Z5 border at **0.92** sits at the lower edge of the measured VT2 range (lab HFmax) and on the
  Seiler and Daniels boundaries.
- VT1 is wide: 75–86 % HFmax, SD 5–8 %; MAE ≈ 9 bpm for any fixed anchor. Any Z2 top is a compromise. 0.80 is the mean
  VT1 of medium/high training status (Benítez-Muñoz) and the top of Daniels' E band; for low-status men (VT1 ≈ 75 %)
  it is a few beats above VT1 — acceptable for an *average-HR* cap of a whole easy run (the run's average is below
  its peak).
- Esteve-Lanao 2026's percentages are relative to the *test peak*, which in low-fitness runners is often below their
  true HFmax (only 63–72 % reached the age-predicted maximum) — this inflates their VT1 (85 %); Benítez-Muñoz' values
  are the safer anchor for a default.
- The Garmin default (Z5 ≥ 90 %, Z4 80–90 %) puts the marathon at the Z4/Z5 border and the HM in Z5, its Z2 (60–70 %)
  is even lower than runmate's. It is a generic fitness scale, not a runner's threshold scale; **do not copy it**.
- ACSM's guideline anchors had a bias of −28 to −38 bpm against measured thresholds (Turnšek 2026): they are for
  health prescription, not for runners' zones.

### 1.2 Cross-check with an LTHR view

With LTHR ≈ 0.92·HFmax (≈ VT2), Friel's run shares give Z2 top 0.89·0.92 = 0.82, Z3 top 0.94·0.92 = 0.865, Z4 top
0.92 HFmax — the same picture as the proposed shares (0.80 / 0.87 / 0.92). The `lthr` model (hr-model.md §3) and the
new `hrmax` model thus agree for a typical runner; today they disagree by 7 % HFmax at the Z4 top.

## 2. The default for runmate

### 2.1 Proposed rule

```text
SHARES.hrmax = [0.70, 0.80, 0.87, 0.92]        (was [0.65, 0.71, 0.775, 0.85])
   boundaries b_i = round(HFmax · s_i), half-open [min, max) as today
   labels unchanged: Z1 Regeneration, Z2 Grundlage, Z3 Aerob, Z4 Schwelle, Z5 VO2max

HFmax 200: Z1 < 140 · Z2 140–160 · Z3 160–174 · Z4 174–184 · Z5 ≥ 184
HFmax 190: Z1 < 133 · Z2 133–152 · Z3 152–165 · Z4 165–175 · Z5 ≥ 175
HFmax 175: Z1 < 123 · Z2 123–140 · Z3 140–152 · Z4 152–161 · Z5 ≥ 161

Where the races fall (shares of HFmax):  marathon race 0.87–0.91 → Z3/Z4 border … Z4
                                        HM race 0.90–0.93       → Z4 … Z4/Z5 border
                                        10 km 0.93–0.95          → Z5 (just above the border)
                                        easy runs ≤ 0.80         → Z1–Z2
Default stays %HFmax whether or not a resting HR is known.
```

### 2.2 %HRR (Karvonen) — optional model, not the default

```text
ZONE_MODELS += 'hrr'   (opt-in in the form; needs hrRest from an own value or a measured source, never the example 60)
SHARES.hrr = [0.56, 0.71, 0.81, 0.89]      boundary = hrRest + s · (HFmax − hrRest)
   derivation: s_hrr = (s_hrmax − r) / (1 − r) with r = 60/190 → same bpm as the default at HFmax 190 / rest 60;
   0.71 ≈ VT1 (71.5 % HRR) and 0.89 ≈ VT2 (89.2 % HRR) in Turnšek 2026; 0.89/0.90 = ACSM vigorous/near-maximal split
```

Why not the default: (1) no accuracy gain — population %HRR and %HFmax anchors had the same error at VT1 and VT2
(Turnšek 2026); (2) resting HR is typed or device-estimated and drifts day to day; (3) a fixed %HRR share gives
`b = s·HFmax + (1 − s)·rest`, so a **lower** resting HR **lowers** every boundary (∂b/∂rest = 1 − s > 0).
**Erratum for hr-model.md §3.4:** it says a low resting HR moves every boundary *up* (rest 40: 135 → 140); with the
same %HRR shares the boundaries move *down* (rest 40, HFmax 190, 0.58 → 127). The recommendation there (do not add
`hrr` yet) is unaffected.

## 3. Consequences for the engine and the UI

### 3.1 What depends on the zones (grep of `hrZones()` / `zoneIndex()` / `blockHrCap()`)

| Use | Code | Old (HFmax 190) | New (HFmax 190) | Judgement |
|---|---|---|---|---|
| Easy-run HR cap (rule `hr-cap`, pace check, run insight, freeze note, "Zone 2" text) | `engine.ts` hrCap, `pace-check.ts`, `insights/run.ts`, `generator/freeze.ts`, `structure.ts` (Z2 max) | 135 | 152 | Intended: today's cap flags easy runs of most trained runners as "zu hart" |
| Recovery hint | `generator/workouts.ts` (Z1 max) | 124 | 133 | fine |
| Threshold/tempo hint "Puls Z4.min–Z4.max" | `generator/workouts.ts`, `insights/today.ts` | 147–162 | 165–175 | Matches Daniels T 88–92 % |
| Cap of threshold/faster blocks | `blockHrCap` → Z4 max | 162 | 175 | Right for threshold; for VO2 intervals a cap is not meaningful (existing behaviour, unchanged) |
| Race-day start cap HM / 10 km | `race-day.ts` → Z4 max | 162 | 175 | **Must change**: 175 > HM race cap 169 → use `hrAt(0.85)` (keeps today's value, decoupled from zones) |
| Race-day marathon caps | `race-day.ts` `hrAt(0.80…0.88)` | — | — | Independent of zones, unchanged |
| Planned load of quality sessions | `insights/readiness.ts` `zoneMid(3)`, easy part `zoneMid(1)` | 154.5 / 129.5 | 170 / 142.5 | Planned TRIMP rises (≈ +15–25 % for easy km); CTL forecasts shift. TRIMP of real runs uses %HRR (`load.ts`), not zones → unaffected |
| Clean Z2 km (aerobic progress) | `analytics/progress.ts` `z2Splits`, charts | 124–135 | 133–152 | Computed on the fly; trend lines change once, note it in the release text |
| Time in zone per run | `run-metrics.ts` (`zonesS`, stored) | — | — | **Bump `METRICS_VERSION` and run the backfill** (CLAUDE.md rule) |
| `athlete().zone2` | `athlete.ts` | [124, 135] | [133, 152] | follows |

### 3.2 `raceHr` and the Z4 top

`raceHr` already uses its own HFmax shares (0.85 / 0.89 / 0.925), not the zones. Only its comment ("marathon: the cap
is the HFmax model's Z4 top") couples them. Rule:

```text
raceHr stays distance-based and HFmax-based in every zone model (incl. own/Garmin zones) — hr-model.md §1.2
fix the comment: "marathon cap 0.85 (below the measured race average 87–90 %), not tied to the zones"
invariants (default model, HFmax 150–210, ±1 bpm rounding):
   Z2.max < raceHr(42.195).cap ≤ Z4.min            marathon-pace work checks inside Z3, at most the Z4 floor
   Z4.min ≤ raceHr(21.0975).cap < Z4.max           HM inside Z4
   raceHr(10).cap ≥ Z4.max − 1                     10 km at the Z5 floor
```

### 3.3 Separate decision: marathon cap 0.85 → 0.87

hr-model.md keeps 0.85 because training blocks of 10–20 km drift less than a race. Counter-evidence: Billat 2022
measured 88–91 % HFmax already from km 5; Billat 2012 87.0 ± 1.6 % as the whole-race mean. A runner with a *measured*
HFmax who runs a 15-km MP block at 87–88 % crosses today's "too hard" limit (0.85·HFmax + 5 bpm ≈ 0.876 at HFmax 190)
and the `recalibrate` rule moves the remaining race-pace sessions to the fallback pace. With HFmax from age or the
example value (hrMaxSource ≠ own) the error of HFmax (±10 bpm) dominates either way.
**Recommendation:** raise the marathon share to **0.87** (= Z4 floor; hard = cap + 5 ≈ 0.896), leave HM 0.89 and 10 km
0.925. This changes engine verdicts and existing tests (`tests/scope/profile.test.ts` 162 → 165, 170 → 174;
`tests/plan/per-block.test.ts`), so it needs the operator's go and should ride as its own commit. Evidence: **weak to
moderate** (two small marathon studies; no study of MP training blocks). Until decided, the zone change alone is safe.

### 3.4 Concrete code changes

1. `lib/analytics/hr.ts`: `SHARES.hrmax = [0.70, 0.80, 0.87, 0.92]`; comment cites this note (Seiler 2010, Daniels 2014,
   Benítez-Muñoz 2024, Turnšek 2026); fix the `raceHr` comment (3.2).
2. `lib/plan/race-day.ts`: HM/10 km start cap `hrZones()[3].max` → `hrAt(0.85)`.
3. `lib/analytics/run-metrics.ts`: bump `METRICS_VERSION`, run the backfill with `--metrics`.
4. Tests: `tests/scope/profile.test.ts` (zones for HFmax 190 → `[[0,133],[133,152],[152,165],[165,175],[175,999]]`;
   HFmax 200 Z2 `{min: 140, max: 160}`, `athlete().zone2` `[140, 160]`), new invariant tests (§7).
5. Docs: paces.md §2 table (Z2 ≤ 142 → Z2 max, threshold "Z4 155–170, 78–85 %" → "Z4, 87–92 %"); hr-model.md §3.4
   erratum; the German zone texts in the UI.
6. Optional, separate: marathon share 0.87 (3.3); `hrr` model (2.2).

## 4. Own and Garmin zones

### 4.1 Mapping and precedence

```text
input: five floors f1 < f2 < f3 < f4 < f5 (bpm), from the runner (form) or Garmin (sport RUNNING, else DEFAULT)
runmate zones: Z1 [0, f2) · Z2 [f2, f3) · Z3 [f3, f4) · Z4 [f4, f5) · Z5 [f5, ∞)
   f1 is kept and shown, but time below f1 counts as Z1 (runmate has no "zone 0"; Apple Health does the same)
zoneModelUsed: 'custom' when own/imported floors are stored and pass the block checks; precedence
   own floors (form) > Garmin floors (imported, confirmed once by the runner) > lthr (if enabled) > hrr (if chosen) > hrmax
Garmin floors that equal Garmin's own defaults (round(maxHeartRateUsed · [0.5, 0.6, 0.7, 0.8, 0.9]) ± 1, trainingMethod
   HR_MAX) are a generic scale, not the runner's zones → do not import them silently; offer them with a hint (convention)
HFmax: zones never change hrMax. If hrMaxSource ∉ {own} and Garmin's maxHeartRateUsed is present, it may serve as a
   'garmin' HFmax source below 'own' and 'runs' (Garmin's value may itself be 220 − age or auto-detected: label it)
```

### 4.2 Engine caps with own zones

```text
easy cap (Z2 max)        = f3      used only if 0.72·HFmax ≤ f3 ≤ 0.85·HFmax, else default share 0.80 + note
                                   (lower bound 0.72, not 0.65: the default Z1/Z2 border is 0.70, so a cap below ~0.72 would
                                   flag nearly every easy run; Garmin's generic Z2 top of 0.70 must fall back)
threshold cap (Z4 max)   = f5      used only if 0.85·HFmax ≤ f5 ≤ 0.97·HFmax, else default share 0.92 + note
threshold hint (Z4)      = f4–f5   (display only)
raceHr                   = unchanged, HFmax-based (3.2)
race-day caps            = HFmax shares (3.4 item 2), not zones
planned load zoneMid     = from the zones in use (own zones included)
```

Rationale: the windows are wide around the measured threshold ranges (VT1 75–86 %, VT2 90–96 %) so that a real
individual zone set passes, while a typo or a generic 60–70 % Garmin Z2 does not drive the plan engine. Display
(time in zone, zone bar) always uses the zones as entered.

### 4.3 Plausibility checks

| Check | Action | Basis |
|---|---|---|
| exactly five integers, each 30–230 bpm | reject | form/DB integrity (the profile form already allows HFmax 120–230, rest 30–110) |
| strictly increasing f1 < … < f5 | reject | garmin_mcp enforces the same before a write |
| f5 < HFmax (effective HFmax, own or fallback) | reject ("Z5 muss unter der HFmax beginnen") | Garmin requires f5 ≤ max; runmate needs Z5 non-empty |
| f2 > hrRest (own or default) | reject | a Z2 starting at rest is not a zone |
| each zone (f2…f5) ≥ 3 bpm wide | warn | convention |
| f3/HFmax outside 0.72–0.85, f5/HFmax outside 0.85–0.97 | warn; engine uses default shares for that cap (4.2) | measured VT1/VT2 ranges, §1.1 |
| f4/HFmax outside 0.78–0.92 | warn | convention |
| Garmin `maxHeartRateUsed` differs from runmate's HFmax by > 5 bpm | warn: "Garmin rechnet mit HFmax X" | the floors were built for another HFmax |
| imported floors stale (Garmin profile changed) | re-read on each sync, never overwrite own floors | convention |

## 5. Garmin Connect: the zone fields

| What | Status | Source |
|---|---|---|
| `GET /biometric-service/heartRateZones` on `connectapi.garmin.com` returns a JSON **array**, one object per sport | **Seen in code** | garmin_mcp `user_profile.py` (`_HEART_RATE_ZONES_URL`, list check): [github.com/Taxuspt/garmin_mcp](https://github.com/Taxuspt/garmin_mcp/blob/main/src/garmin_mcp/user_profile.py), PR [#288](https://github.com/Taxuspt/garmin_mcp/pull/288) |
| `sport`: `"DEFAULT"` (generic fallback) plus optional overrides (`"RUNNING"`, `"CYCLING"`, …) | **Seen in code** | same |
| `trainingMethod`: `"HR_MAX"`, `"HR_RESERVE"`, `"LACTATE_THRESHOLD"`; no persisted custom value (custom bpm floors are stored as `HR_MAX`) | **Seen in code** | same (`_HEART_RATE_ZONE_METHODS`, comment) |
| `zone1Floor` … `zone5Floor` (bpm, lowest bpm of each zone) | **Seen in code** | same (`config.get(f"zone{zone}Floor")`) |
| `maxHeartRateUsed`, `restingHeartRateUsed`, `lactateThresholdHeartRateUsed` | **Seen in code** | same (validation table) |
| `restingHrAutoUpdateUsed` (true = Garmin updates resting HR from the watch) | **Seen in code** | same (set to false when resting HR is written) |
| `changeState: "CHANGED"`, write = `PUT` of the changed profiles array to the same path | **Seen in code** (write; runmate does not need it) | same |
| Garmin does not recompute floors when method or HR values change | **Third-party statement** | garminconnect-js tool description ([glama.ai](https://glama.ai/mcp/servers/DynamicsNinja/garminconnect-js/tools/set_heart_rate_zones)) |
| Zone 5 ends at `maxHeartRateUsed`; a zone ends where the next begins | **Third-party statement** | garmin-personal-mcp tool descriptions ([glama.ai](https://glama.ai/mcp/servers/indaco/garmin-personal-mcp/tools/getHeartRateZones)) |
| Official: `GET /biometric-service/heartRateZones/v2` with schema `HeartRateZonesDTO` (Garmin Connect **Personal API**, API key) | **Documented** (endpoint and schema name; fields not read) | [developer.garmin.com Personal API swagger](https://developer.garmin.com/gc-developer-program/personal/swagger-docs/), [garmin/connect-personal-api-python](https://github.com/garmin/connect-personal-api-python) `get_heart_rate_zones()` |
| v2 returns `trainingMethod`, `zone1Floor…zone5Floor`, `maxHeartRateUsed`, `restingHeartRate…` | **Third-party statement** | tonbiattack/garmin-mcp PR [#24](https://github.com/tonbiattack/garmin-mcp/pull/24) (text truncated) |
| An account without configured zones may lack a `DEFAULT` entry / Garmin "does not generate defaults" | **Assumed** (one project's PR text, unverified) | blomme-thomas/sport-hub-back PR #67 |
| python-garminconnect has a dedicated zones method | **Not verified** (garmin_mcp calls its generic `connectapi()`); GarminDB not checked | — |
| FIT files carry the zones used for an activity (`time_in_zone` message: `hr_zone_high_boundary`, `hr_calc_type`, `max_heart_rate`, `resting_heart_rate`, `threshold_heart_rate`) | **From memory of the FIT SDK profile, not re-checked**; runmate's FIT parser does not read them | FIT SDK `Profile.xlsx` |

For runmate: the vendored `garmin-connect` 1.6.2 (lib/vendor/garmin-connect) has no zones method; reading them needs
one generic GET on `${GC_API}/biometric-service/heartRateZones` with the existing session, then prefer the `RUNNING`
entry over `DEFAULT`. Treat every field as optional (unofficial API); store the floors as bpm with the method and the
`maxHeartRateUsed` they were built for. Zones are health data (Art. 9) like the other HR fields.

## 6. Parameters

| Name | Default | Range | Where | Basis |
|---|---|---|---|---|
| `SHARES.hrmax` | [0.70, 0.80, 0.87, 0.92] | fixed | hr.ts (change) | Seiler 2010 / Daniels 2014 (convention) + VT1/VT2 data (Benítez-Muñoz 2024, Esteve-Lanao 2026, Turnšek 2026). **Moderate** for 0.87/0.92, **weak** for 0.70/0.80 |
| `SHARES.hrr` | [0.56, 0.71, 0.81, 0.89] | fixed | hr.ts (optional, new) | Derived; Turnšek 2026. **Weak** |
| `SHARES.lthr` | [0.85, 0.90, 0.95, 1.0] | fixed | exists | hr-model.md §3 |
| `raceHr` | 0.85 / 0.89 / 0.925 | fixed | exists | hr-model.md §1; option marathon 0.87 (§3.3) |
| race-day HM/10 km start cap | 0.85·HFmax | fixed | race-day.ts (change: explicit) | keeps today's value |
| own-zone engine windows | f3 0.72–0.85, f5 0.85–0.97 of HFmax | — | new | **Convention** around §1.1 ranges |
| `METRICS_VERSION` | +1 | — | run-metrics.ts | stored time in zone |

## 7. Acceptance criteria (machine-checkable)

Default zones (`zonesFor`, model `hrmax`):

1. HFmax 190 → maxima `[133, 152, 165, 175, 999]`; HFmax 200 → `[140, 160, 174, 184, 999]` (exact, `Math.round`).
2. For every HFmax 140–220: `|b_i − s_i·HFmax| ≤ 0.5` with s = [0.70, 0.80, 0.87, 0.92]; zones contiguous
   (`z[i].max === z[i+1].min`), Z1 min 0, Z5 max 999.
3. `zoneIndex(round(0.89·HFmax))` = 3 (Z4) and `zoneIndex(round(0.94·HFmax))` = 4 (Z5) for HFmax 160–210;
   `zoneIndex(round(0.75·HFmax))` = 1 (Z2).
4. Invariants of §3.2 hold for HFmax 150–210 (± 1 bpm), with the current raceHr shares and with marathon 0.87.
5. `blockHrCap(threshold pace)` = `hrZones()[3].max` = round(0.92·HFmax); race-pace work still returns `raceHr().cap`.
6. Race-day plan for a HM and a 10 km: first section `hrCap` = round(0.85·HFmax), independent of `SHARES`.
7. `raceHr` output identical before and after the zone change (unless §3.3 is adopted).
8. `METRICS_VERSION` greater than before.

Optional `hrr` model:

9. HFmax 190, rest 60 → maxima equal the `hrmax` maxima ± 1; rest 45 → every boundary lower than with rest 60.
10. The form rejects `hrr` without an own/measured resting HR.

Own/Garmin zones:

11. Floors `[100, 130, 150, 165, 180]`, HFmax 195 → zones `[0,130) [130,150) [150,165) [165,180) [180,999)`.
12. Rejected: non-increasing floors; f5 ≥ HFmax; f2 ≤ hrRest; any floor outside 30–230.
13. f3 = 0.62·HFmax → zones displayed as entered, `hr-cap` rule uses round(0.80·HFmax) and the UI shows the note;
    f5 = 0.99·HFmax → `blockHrCap` uses round(0.92·HFmax).
14. Garmin parser: a fixture array with `DEFAULT` and `RUNNING` entries → the `RUNNING` floors are used; missing
    `RUNNING` → `DEFAULT`; missing fields → no import, no error to the user beyond a `SourceError`.
15. Floors equal to round(maxHeartRateUsed · [0.5…0.9]) are offered, not imported automatically.

## 8. German explanation text

```text
Pulszonen (Standard): Z1 unter {0,70·H}, Z2 bis {0,80·H} (locker), Z3 bis {0,87·H}, Z4 bis {0,92·H} (Marathon bis
Schwelle), Z5 darüber. H ist deine HFmax. Die Grenzen orientieren sich an den Schwellen, die bei Läufern im Labor
gemessen werden: die erste meist bei 75–85 % der HFmax, die zweite bei 90–95 %. Im Marathon läuft man typischerweise in
Z4, im Halbmarathon an der Grenze zu Z5.

Eigene Zonen: Trag die fünf Untergrenzen ein (oder übernimm sie aus Garmin). Für die Planregeln (lockere Läufe,
Schwelle) nutzen wir sie, solange sie in einem plausiblen Bereich liegen; die Renn-Grenzen rechnen weiter mit deiner
HFmax.
```

## 9. Strength of evidence

| Rule | Evidence |
|---|---|
| VT2 in runners ≈ 90–96 % HFmax, fixed %HFmax estimates it within ≈ 4 bpm | **Strong** (two cohorts > 1,200 tests each, one agreement study) |
| VT1 ≈ 75–86 % HFmax, individual scatter ≈ ±9 bpm | **Strong** for the range; any single share is a compromise |
| Z3/Z4 = 0.87, Z4/Z5 = 0.92 | **Moderate** (Seiler and Daniels conventions agree with measured VT2 and marathon HR) |
| Z1/Z2 = 0.70, Z2/Z3 = 0.80 | **Weak/convention** (Daniels E band, mean VT1) |
| %HRR not better than %HFmax as a population anchor | **Moderate** (one agreement study, n = 51; consistent with Mann 2013) |
| Garmin 50/60/70/80/90 defaults unsuitable for runners' thresholds | **Moderate** (contradicted by every VT dataset above) |
| Marathon cap 0.87 instead of 0.85 | **Weak to moderate** (Billat 2012/2022; no MP-block data) |
| Garmin zone field names | **Seen in open-source code**, not in an official schema |

## Sources

Peer-reviewed:

- Benítez-Muñoz JA, Benito PJ, Guisado-Cuadrado I, Cupeiro R, Peinado AB (2024). Differences in the ventilatory thresholds in treadmill according to training status in 971 males and 301 females: a cross-sectional study. *Eur J Appl Physiol*, doi:10.1007/s00421-024-05622-z (PMC11829848).
- Esteve-Lanao J, Sellés-Pérez S, Arévalo-Chico H, Cejuela R (2026). Towards accurate reference values for heart rate and speed zones by aerobic fitness and sex in long-distance runners. *Sports* 14(1):29, doi:10.3390/sports14010029 (PMC12845794).
- Turnšek G, Iskra S, Paravlić AH (2026). Prehypertension in young physically active adults: early vascular alterations and implications for exercise-intensity prescription. *Front Cardiovasc Med*, doi:10.3389/fcvm.2026.1853384 (PMC13357653).
- Seiler S (2010). What is best practice for training intensity and duration distribution in endurance athletes? *Int J Sports Physiol Perform* 5(3):276–291, doi:10.1123/ijspp.5.3.276.
- Mann T, Lamberts RP, Lambert MI (2013). Methods of prescribing relative exercise intensity: physiological and practical considerations. *Sports Med* 43(7):613–625, doi:10.1007/s40279-013-0045-x.
- Garber CE, et al. (2011). ACSM position stand. *Med Sci Sports Exerc* 43(7):1334–1359, doi:10.1249/MSS.0b013e318213fefb.
- Billat et al. 2012 / 2022, Karvonen 1957, Swain & Leutholtz 1997: see hr-model.md.

Books and product documentation:

- Daniels J (2014). *Daniels' Running Formula*, 3rd ed., Human Kinetics (E/M/T/I %HFmax bands).
- Friel J (2009), see hr-model.md.
- Garmin owner's manuals, "About Heart Rate Zones" / "Setting Your Heart Rate Zones" (default %HFmax table; zones by BPM, %Max HR, %HRR, %LTHR).
- Garmin Connect Personal API (swagger) and garmin/connect-personal-api-python (Apache-2.0).
- Taxuspt/garmin_mcp (MIT), `src/garmin_mcp/user_profile.py`, read 2026-12-04.

Not verified: the Z5 row of Seiler's 2010 table (92–97 % as commonly reproduced; the 2009 sportsci.org version of the
same scale uses 75–85 / 90–95 % for Z2/Z4); Daniels' bands are quoted from the book as commonly reproduced; Garmin's
default %HRR and %LTHR floors (one blog reports the same 50–90 % values applied to HRR — unconfirmed); the field list of
`HeartRateZonesDTO` (v2); whether every account has a `DEFAULT` entry; the FIT `time_in_zone` field names.
