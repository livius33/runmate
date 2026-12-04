# Research: HR model for every level — race HR vs. duration, HFmax from age, LTHR zones (Friel), %HRR (Karvonen)

Status: research note for the scaling work on `lib/analytics/hr.ts` and `lib/profile.ts`. Not a methodology template.
Written 2026-12-02. Closes decision 41 (the note that `LTHR_ZONES_ENABLED` waits for) and extends
[paces.md](paces.md) §2.1–2.2.

**Questions**

1. Should the race-HR share (`raceHr`: > 30 km 0.87, > 15 km 0.89, else 0.925 of HFmax) depend on the race **duration**
   instead of the distance — e.g. a 6-h marathon at ≤ ~80 % HFmax?
2. How should HFmax be estimated from age (Tanaka, Gulati, Nes), how uncertain is it, and what default fits a profile
   without a sex field?
3. Do Friel's LTHR running zones match `SHARES.lthr = [0.85, 0.90, 0.95, 1.0]`? How does a %HRR (Karvonen) model
   compare?

**Short answer**

- **Race HR: distance, not duration — the "6 h ≤ 80 %" idea is not supported.** In 211 competitive runners, average
  %HFmax fell with race duration across 5 km → marathon, but *within* a distance slower runners held the same %HFmax as
  faster ones (Esteve-Lanao et al. 2008). Recreational marathoners of 2:50–5:11 averaged 88–90 % HFmax, with no
  difference between the sub-4-h and the 4:29–5:11 group (Billat et al. 2022); 3:30 ± 0:45 runners averaged 87 %
  (Billat et al. 2012). %VO2max does fall with duration (Daniels–Gilbert: 84 % at 2 h, 80 % at 6 h), but HR drifts up
  and stays high — Billat 2022 concludes HR should not be used to pace the marathon. Clearly lower HR appears only in
  ultra-length efforts (65-km mountain ultra 77 % HFmax, Fornasiero 2018; 64 % HRR in the first 12 h of an
  ultra-endurance race, Lucas 2008). **Keep the distance table**; do not lower the marathon cap for slow runners.
- **HFmax from age.** Keep **Tanaka 208 − 0.7·age** as the sex-neutral default (meta-analysis of 351 studies / 18,712
  subjects; independent of sex in that analysis). Gulati 206 − 0.88·age (women) is 9 bpm lower at 40 and 13 at 60.
  Nes 211 − 0.64·age is 5–7 bpm higher. Individual error of every formula: **SEE ≈ 10–11 bpm** (Nes 10.8; Arena 11.35;
  RMSE 9.1–10.5 in 4,043 runners, Kasiak 2023); in endurance athletes Tanaka underestimates by ~5 bpm on average
  (Ausland, Kelemen & Seiler 2026). Without age the fixed 190 stays an *example* value (= Tanaka at ~26 years).
- **LTHR zones: the implementation matches Friel's run zones.** Friel: Z1 < 85 %, Z2 85–89 %, Z3 90–94 %, Z4 95–99 %,
  Z5a 100–102 %, Z5b 103–106 %, Z5c > 106 % of LTHR. With half-open integer boundaries `[min, max)` the code's
  [0.85, 0.90, 0.95, 1.0] gives exactly Z1–Z4 and merges 5a–c into Z5. **Do not use Friel's bike shares** (81/89/93/99) —
  the code correctly does not. Caveats in 3.3 (race caps stay HFmax-based; threshold work sits on the Z4/Z5 border).
- **Karvonen (%HRR)** = HRrest + p·(HFmax − HRrest); %HRR tracks %VO2R (Swain & Leutholtz 1997). It is a valid third
  anchor, but no source defines *running* zone boundaries in %HRR that match runmate's five zones; ACSM intensity
  bands (Garber et al. 2011) are the only published %HRR cut-offs. Product decision, see 3.4.

---

## 1. Race HR vs. duration

### 1.1 Evidence

| Source | Design | Finding |
|---|---|---|
| Esteve-Lanao, Lucia, deKoning, Foster 2008, *PLoS One* 3(8):e2943, doi:10.1371/journal.pone.0002943 | 211 male competitive runners, HR in target races 5 km (n 42), 10 km (53), HM (57), M (55), 100 km (4); lab HFmax | Average %HFmax decreased systematically with event duration (5 km → M; same pattern in %HRR). **Within a distance, %HFmax did not fall in slower runners** ("especially up to 21 km"). Zone 3 (> RCT) 80–85 % of race time in 5/10 km, virtually absent in ultras; zone 1 ~40 % of 100 km. Per-distance means are in figures only — not transcribed here |
| Billat et al. 2012, *Sci World J* 2012:810859, doi:10.1100/2012/810859 | 14 recreational runners, real marathon 3:30 ± 0:45 | HR 87.0 ± 1.6 % HFmax (steady, submaximal) |
| Billat et al. 2022, *Int J Environ Res Public Health* 19(19):12451, doi:10.3390/ijerph191912451 | 10 men, portable gas analysis through a marathon (2:50–3:45 vs 4:29–5:11) | %HFmax 88–91 % from km 5 to finish; group means 90 % (fast) vs 88 % (slow), p = 0.55; %VO2max fell 81 → 74 %; %HFmax/%VO2max rose 1.01 → 1.19. "Pacing during a marathon according to heart rate zones is not recommended" |
| Fornasiero et al. 2018, *J Sports Sci* 36(11):1287–1295, doi:10.1080/02640414.2017.1374707 | 65-km mountain ultra | Mean 77.1 ± 4.4 % HFmax, 86 % of time below VT1 |
| Lucas et al. 2008, *J Sports Sci* 26(5):477–489, doi:10.1080/02640410701552872 | Multi-day ultra-endurance race | 64 % HRR in the first 12 h, 41 % by 24 h |
| Daniels–Gilbert %max equation (see [vdot-paces.md](vdot-paces.md)) | Model | Sustainable %VO2max: 30 min 93 %, 60 min 89 %, 2 h 84 %, 3 h 82 %, 4 h 81 %, 6 h 80 % (computed) |
| Swain et al. 1994, *Med Sci Sports Exerc* 26(1):112–116 | Lab regression | %HFmax ≈ 0.64·%VO2max + 37 (coefficients as reproduced; not checked against the paper): 80 % VO2max ≈ 89 % HFmax — consistent with Billat's marathon data, not with "≤ 80 %" |

**Reading.** Metabolic intensity (%VO2max) falls with duration; HR does not follow it in the marathon because of
cardiovascular drift. The existing distance table (marathon cap 85 %, "too hard" +5 bpm) is *below* the measured race
averages (87–90 %), which is right for its purpose: it checks **race-pace blocks of 10–20 km in training**, where drift
is smaller than over a full race. Nothing in the data says a slower marathoner should get a lower cap; the 100-km and
multi-hour ultra data are another regime (walking breaks, terrain).

### 1.2 Proposed rule

```text
raceHr(distanceKm) stays distance-based (paces.md §2.1, unchanged):
   > 30 km: cap 0.87 · HFmax (was 0.85; hr-zones-default.md §3.3)      > 15 km: 0.89      else 0.925       hard = cap + 5 bpm
Optional, only for races longer than the marathon (not built today):  > 50 km → cap 0.80, > 100 km → 0.75 (convention,
   anchored on Fornasiero 2018 / Esteve-Lanao 2008 zone shares; weak)
Never derive the marathon cap from the expected finish time.
UI: race-day pacing by pace/RPE first; HR only as an upper guard (Billat 2022).
```

## 2. HFmax from age

### 2.1 Evidence

| Equation | Source | Population | Error |
|---|---|---|---|
| 208 − 0.7·age | Tanaka, Monahan, Seals 2001, *J Am Coll Cardiol* 37(1):153–156, doi:10.1016/S0735-1097(00)01054-8 | Meta-analysis 351 studies, 18,712 subjects + lab study n = 514; no sex effect reported | Individual scatter ≈ ±10 bpm (SEE not quoted here) |
| 206 − 0.88·age | Gulati et al. 2010, *Circulation* 122(2):130–137, doi:10.1161/CIRCULATIONAHA.110.939249 | 5,437 asymptomatic women | Not quoted here |
| 211 − 0.64·age | Nes et al. 2013, *Scand J Med Sci Sports* 23(6):697–704, doi:10.1111/j.1600-0838.2012.01445.x | HUNT, 3,320 healthy adults | SEE 10.8 bpm |
| 209.3 − 0.72·age | Arena, Myers, Kaminsky 2016, *Am Heart J* 173:49–56, doi:10.1016/j.ahj.2015.12.006 | Clinical exercise tests | SEE 11.35 bpm |
| (validation) | Kasiak et al. 2023, *J Clin Med* 12(8):2884, doi:10.3390/jcm12082884 | 4,043 runners, CPET | 13 equations: RMSE 9.1–10.5 bpm; HFmax more often underestimated |
| (validation) | Ausland, Kelemen, Seiler 2026, *Front Sports Act Living*, doi:10.3389/fspor.2026.1806303 | 4,375 endurance athletes, self-reported field HFmax | Tanaka bias −4.8 bpm, limits of agreement −18.5 to +9.1 |

Values (bpm): age 30 → Tanaka 187, Gulati 180, Nes 192; age 50 → 173 / 162 / 179; age 70 → 159 / 144 / 166.

### 2.2 Proposed rule

```text
hrMaxEstimate(age) = round(208 − 0.7 · age)       (exists: lib/onboarding/profile.ts estimateHrMax)
shown with ± 10 bpm and the request to replace it by a measured/field value (exists: HRMAX_ESTIMATE_NOTE)
no age and no HFmax → DEFAULT_PROFILE.hrMax 190 stays, marked "Beispielwert" (defaults list); suggest asking the age
a sex-specific estimate (Gulati) only if the product adds a sex field — not needed for the default
field upgrade: the highest HR of a hard race/test ≥ estimate + 5 → offer to replace (convention)
```

### 2.3 HFmax learned from the runner's own runs (implemented: `lib/analytics/hrmax-observed.ts`)

```text
observed maximum HR is a LOWER BOUND of the true HFmax (a runner rarely reaches it): true HFmax ≥ highest credible observation
   → the observation may raise an estimate, it never lowers or silently replaces an own value
evidence: Ausland, Kelemen & Seiler 2026 (n = 4,375, self-reported field HFmax): Tanaka bias −4.8 bpm, limits of agreement
   −18.5…+9.1 — endurance athletes' field HFmax is usually above the formula (Kasiak 2023: formulas mostly underestimate in runners)
artefact filters (CONVENTION, not from a paper; chosen conservatively): max > 220 or < 100, max > avg + 60, run < 10 min → dropped
outlier guard (CONVENTION): value = SECOND-highest daily maximum of the last 24 months, so one optical-sensor spike never counts;
   needs ≥ 2 qualified runs on ≥ 2 different days, else no observation
   (summary values only: stored streams are downsampled to ≤ 1,000 samples and exist only for enriched runs, so a "≥ 5 s sustained"
   peak cannot be read reliably, and loading them per user would be costly)
effective value: own > max(age estimate, observation) > example default 190
own value set and observation ≥ own + 5 (CONVENTION, §2.2 "field upgrade"): offer it, one click, never automatic
```

Not covered by evidence: the 24-month window and the filter thresholds; a true maximum needs a hard test or race
(age formulas scatter by about ±10 bpm). The UI states the source and says so.

## 3. LTHR zones (Friel) and %HRR (Karvonen)

### 3.1 Evidence

| Source | Content |
|---|---|
| Friel J (2009). "A Quick Guide to Setting Zones", Joe Friel's blog (trainingbible.com, 26 Nov 2009); republished by TrainingPeaks; zones as in *The Triathlete's Training Bible*, 3rd ed. (2009) [B] | **Run:** Z1 < 85 %, Z2 85–89 %, Z3 90–94 %, Z4 95–99 %, Z5a 100–102 %, Z5b 103–106 %, Z5c > 106 % of LTHR. **Bike:** Z1 < 81 %, Z2 81–89 %, Z3 90–93 %, Z4 94–99 %, 5a–c as run. LTHR test: 30-min solo time trial, average HR of the last 20 min ≈ LTHR |
| McGehee, Tanner, Houmard 2005, *J Strength Cond Res* 19(3):553–558 | 30-min TT HR vs. lab LT HR: SEE 8 bpm (the "last 20 min" averaging is Friel's variant, not in the study) |
| Karvonen, Kentala, Mustala 1957, *Ann Med Exp Biol Fenn* 35(3):307–315 | Target HR = HRrest + p·(HRmax − HRrest); training effect above ~60 % of HR reserve |
| Swain & Leutholtz 1997, *Med Sci Sports Exerc* 29(3):410–414 | %HRR ≈ %VO2 reserve (better than ≈ %VO2max) |
| Garber et al. 2011 (ACSM position stand), *Med Sci Sports Exerc* 43(7):1334–1359, doi:10.1249/MSS.0b013e318213fefb | Intensity bands: light 30–39 % HRR (57–63 % HFmax), moderate 40–59 % (64–76 %), vigorous 60–89 % (77–95 %), near-maximal ≥ 90 % (≥ 96 %) |

### 3.2 Does `SHARES.lthr` match the source?

| Zone | Friel run (% LTHR) | Code `[min, max)` | Match |
|---|---|---|---|
| Z1 | < 85 | < 0.85·L | yes |
| Z2 | 85–89 | 0.85·L … < 0.90·L | yes (integer % boundaries) |
| Z3 | 90–94 | 0.90·L … < 0.95·L | yes |
| Z4 | 95–99 | 0.95·L … < 1.00·L | yes |
| Z5 | 5a 100–102, 5b 103–106, 5c > 106 | ≥ 1.00·L | yes, sub-zones merged (acceptable: runmate has five zones) |

**Verdict: the implementation matches Friel's running zones.** Rounding `Math.round(L·share)` can move a boundary by
≤ 1 bpm, which is inside any source's precision. The code comment should cite the blog/TrainingPeaks guide as well as
the book.

### 3.3 Caveats before enabling

1. **Labels.** Friel's Z4 is "sub-threshold", Z5a "super-threshold"; LTHR itself is the bottom of Z5. runmate's Z4
   label "Schwelle" is fine, but `blockHrCap()` uses `hrZones()[3].max` (= LTHR in this model) as the cap of
   threshold work — consistent with Friel (threshold sessions at or just below LTHR). The HFmax model's Z4 top is now
   0.92·HFmax (hr-zones-default.md), about the same as LTHR for a typical runner.
2. **Race caps stay HFmax-based.** `raceHr()` uses `hrMax` in both models. A runner who enters LTHR but not HFmax gets
   race caps from the example HFmax 190. Rule: enabling `lthr` requires an own or age-estimated HFmax, or the race
   caps show the "Beispielwert" hint.
3. **Where an LTHR comes from.** 30-min TT (Friel; McGehee SEE 8 bpm), or the average HR of a ~1-h race (convention).
   Device estimates (Garmin) are unvalidated here.
4. **Ratio check.** LTHR/HFmax outside 0.80–0.95 is implausible for a trained runner (convention) → warn, do not block.

### 3.4 Karvonen as a third model (decision, not implemented)

The same bpm boundaries as the HFmax model (`SHARES.hrmax` [0.70, 0.80, 0.87, 0.92]), expressed in %HRR for HFmax 190 /
rest 60, are [0.56, 0.71, 0.81, 0.89]. A fixed %HRR share gives boundary = s·HFmax + (1 − s)·rest, so a **lower**
resting HR **lowers** every boundary (rest 40, HFmax 190, share 0.58: 127 bpm instead of 135). *Erratum: an earlier
version of this section said a low resting HR moves the boundaries up; the direction was wrong
(hr-zones-default.md §2.2).* There is no running-specific source for five %HRR boundaries, and population %HRR anchors
predict VT1/VT2 no better than %HFmax anchors (Turnšek 2026). Recommendation: do not add `hrr` as a default; an opt-in
model needs an own or measured resting HR (hr-zones-default.md §2.2).

## 4. Parameters

| Name | Default | Range | Where | Basis |
|---|---|---|---|---|
| `SHARES.hrmax` | [0.70, 0.80, 0.87, 0.92] | fixed | code | hr-zones-default.md (was [0.65, 0.71, 0.775, 0.85]). **Moderate** for 0.87/0.92, **weak** for 0.70/0.80 |
| `raceHr` shares | 0.87 / 0.89 / 0.925 | fixed | code (exists) | Distance table; **moderate** (Esteve-Lanao 2008, Billat 2012/2022 support no duration term) |
| ultra caps | — (0.80 > 50 km, 0.75 > 100 km) | — | code (future) | **Weak** |
| `estimateHrMax` | 208 − 0.7·age | — | code (exists) | Tanaka 2001. **Moderate** for the mean, **weak** individually (SEE ≈ 10–11) |
| `DEFAULT_PROFILE.hrMax` | 190 | — | code (exists) | Example value only |
| `SHARES.lthr` | [0.85, 0.90, 0.95, 1.0] | fixed | code (exists) | Friel 2009 run zones. **Convention** (coaching standard, not a trial) |
| `LTHR_ZONES_ENABLED` | may become true | — | code | This note |
| LTHR/HFmax plausibility | 0.80–0.95 | — | code (new, warn) | **Convention** |

## 5. German explanation text

```text
Zonen nach Schwellenpuls (Friel): Z1 unter {0,85·L}, Z2 bis {0,90·L}, Z3 bis {0,95·L}, Z4 bis {L}, Z5 darüber. Deinen
Schwellenpuls bekommst du aus einem 30-Minuten-Lauf allein und so schnell wie gleichmäßig möglich: Durchschnittspuls der
letzten 20 Minuten. Die Renn-Grenzen am Wettkampftag rechnen weiter mit deiner HFmax.

HFmax geschätzt: 208 − 0,7 × Alter = {x}. Die echte HFmax liegt bei vielen Läufern bis zu 10 Schläge darüber oder
darunter.

Renn-Puls: Im Marathon bleibt der Puls bei langsamen und schnellen Läufern ähnlich hoch (rund 85–90 % HFmax), weil er
über die Stunden ansteigt. Lauf das Rennen nach Tempo und Gefühl; der Puls ist nur die Obergrenze.
```

## 6. Strength of evidence

| Rule | Evidence |
|---|---|
| Race %HFmax depends on distance, not on finishing time within a distance | **Moderate** (one large field study, two small marathon studies agree) |
| "6-h marathon ≤ 80 % HFmax" | **Contradicted** (Billat 2022: 4:29–5:11 runners at 88 %) |
| Tanaka as default | **Moderate** (mean), individual error ±10–11 bpm (**strong**, several cohorts) |
| Friel run zones as implemented | **Convention**, implementation matches the source exactly |
| Karvonen/%HRR | **Moderate** for %HRR ≈ %VO2R; zone boundaries **convention** |

## 7. Acceptance criteria (machine-checkable)

Race HR (`raceHr`):

1. For HFmax 190: marathon cap = 162 (± 1), HM 169, 10 km 176; `hard − cap` = 5 for every distance.
2. The cap does **not** depend on goal time: `raceHr(42.195)` is identical for 2:10 and 6:00 goals (no duration
   argument). Share for > 30 km stays in [0.83, 0.88].
3. Ordering: cap(10 km) > cap(HM) > cap(M) for any HFmax 150–210.

HFmax estimate:

4. `estimateHrMax(30) = 187`, `(50) = 173`, `(70) = 159` (exact after rounding); for age 18–80 equal to
   `round(208 − 0.7·age)`.
5. Any estimated HFmax carries `defaults`/estimate flag and the UI text contains "10 Schläge".

LTHR zones (`zonesFor` with `zoneModelUsed 'lthr'`), LTHR 170:

6. Boundaries [145 (0.85·170 = 144.5 → 145 with Math.round), 153, 162 (161.5 → 162), 170]: Z1 max 145, Z2 145–153,
   Z3 153–162, Z4 162–170, Z5 ≥ 170 (± 1 bpm for rounding).
7. For any L in 130–200: each boundary b_i satisfies |b_i − s_i·L| ≤ 0.5 with s = [0.85, 0.90, 0.95, 1.00]; the zone
   containing L is Z5 and the zone containing L − 1 is Z4.
8. With `lthr` active and HFmax from the example default, the race-cap view shows the "Beispielwert" hint (caveat 2).

## 8. Suggestions

1. Set `LTHR_ZONES_ENABLED = true` after caveat 2 is handled (race caps hint) and the LTHR/HFmax plausibility warning
   exists; update the code comment's citation.
2. Leave `raceHr` as is; add a note in the race-day view that pace/RPE leads and HR guards (Billat 2022).
3. Karvonen: not now (3.4).

## Sources

Peer-reviewed:

- Arena R, Myers J, Kaminsky LA (2016). Revisiting age-predicted maximal heart rate: can it be used as a valid measure of effort? *Am Heart J* 173:49–56.
- Ausland Å, Kelemen B, Seiler S (2026). An exploratory study of maximal heart rate determination in endurance athletes: laboratory testing vs. field based. *Front Sports Act Living*, doi:10.3389/fspor.2026.1806303.
- Billat VL, Petot H, Landrain M, Meilland R, Koralsztein JP, Mille-Hamard L (2012). Cardiac output and performance during a marathon race in middle-aged recreational runners. *Sci World J* 2012:810859.
- Billat V, Palacin F, Poinsard L, Edwards J, Maron M (2022). Heart rate does not reflect the %VO2max in recreational runners during the marathon. *Int J Environ Res Public Health* 19(19):12451.
- Esteve-Lanao J, Lucia A, deKoning JJ, Foster C (2008). How do humans control physiological strain during strenuous endurance exercise? *PLoS One* 3(8):e2943.
- Fornasiero A, Savoldelli A, Fruet D, Boccia G, Pellegrini B, Schena F (2018). Physiological intensity profile, exercise load and performance predictors of a 65-km mountain ultra-marathon. *J Sports Sci* 36(11):1287–1295.
- Garber CE, et al. (2011). ACSM position stand: quantity and quality of exercise for developing and maintaining cardiorespiratory, musculoskeletal, and neuromotor fitness in apparently healthy adults. *Med Sci Sports Exerc* 43(7):1334–1359.
- Gulati M, Shaw LJ, Thisted RA, Black HR, Bairey Merz CN, Arnsdorf MF (2010). Heart rate response to exercise stress testing in asymptomatic women: the St. James Women Take Heart Project. *Circulation* 122(2):130–137.
- Karvonen MJ, Kentala E, Mustala O (1957). The effects of training on heart rate; a longitudinal study. *Ann Med Exp Biol Fenn* 35(3):307–315.
- Kasiak PS, Wiecha S, Cieśliński I, et al. (2023). Validity of the maximal heart rate prediction models among runners and cyclists. *J Clin Med* 12(8):2884.
- Lucas SJE, Anglem N, Roberts WS, et al. (2008). Intensity and physiological strain of competitive ultra-endurance exercise in humans. *J Sports Sci* 26(5):477–489.
- McGehee JC, Tanner CJ, Houmard JA (2005). *J Strength Cond Res* 19(3):553–558.
- Nes BM, Janszky I, Wisløff U, Støylen A, Karlsen T (2013). Age-predicted maximal heart rate in healthy subjects: the HUNT fitness study. *Scand J Med Sci Sports* 23(6):697–704.
- Swain DP, Abernathy KS, Smith CS, Lee SJ, Bunn SA (1994). Target heart rates for the development of cardiorespiratory fitness. *Med Sci Sports Exerc* 26(1):112–116.
- Swain DP, Leutholtz BC (1997). Heart rate reserve is equivalent to %VO2 reserve, not to %VO2max. *Med Sci Sports Exerc* 29(3):410–414.
- Tanaka H, Monahan KD, Seals DR (2001). Age-predicted maximal heart rate revisited. *J Am Coll Cardiol* 37(1):153–156.

Coaching: Friel J (2009). "A Quick Guide to Setting Zones" (blog, trainingbible.com; TrainingPeaks reprint); *The
Triathlete's Training Bible*, 3rd ed., VeloPress.

Not verified: Esteve-Lanao's per-distance mean %HFmax (figures only); Swain 1994 coefficients; Gulati's and Tanaka's
SEE; Arena 2016 page numbers; the Ausland 2026 volume/article number; whether the zone table in Friel's book edition is
identical to the blog's (the blog and the TrainingPeaks reprint agree). The ultra caps (0.80/0.75) are my convention.
