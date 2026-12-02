# Research: VDOT training paces — from the Daniels–Gilbert equations instead of fixed offsets

Status: research note for the scaling work (paces for every level, not only the reference runner's). Not a methodology
template. Written 2026-12-02. Extends [paces.md](paces.md) §1 (sources) — that note chose the anchors; this one says how
`vdot` paces are computed and what a test must check.

**Questions**

1. How are E/M/T/I/R paces derived from a VDOT, and can the Daniels–Gilbert equations reproduce Daniels' published
   tables?
2. What are the expected paces for marathon times from 2:10 to 6:00?
3. How wrong are today's additive offsets (`lib/plan/generator/paces.ts`: race pace + fixed s/km per template; Daniels
   template easy +60, threshold −14, intervals_vo2 −33, strides −48) away from the level they were computed for?
4. Which tolerance is realistic for a test against the tables?

**Short answer**

- **Method.** VDOT from any race with the two Daniels–Gilbert equations; every training pace is the speed whose oxygen
  cost equals a fixed fraction of VDOT: **E 0.62–0.70, T 0.88, I 0.98**; **M = the marathon race pace predicted by the
  same VDOT**; **R = I − 6 s per 400 m (= I − 15 s/km)**. With these constants the formulas reproduce the published
  table at every checked VDOT row (30–80) within **±2.2 s/km** (the table itself is printed in whole seconds per 400 m,
  i.e. 2.5 s/km steps for I and R). The fractions are **fitted to the table** (they agree with Daniels' stated zone
  ranges: E 59–74 % VO2max, T 83–88 %, I 95–100 %), not quoted coefficients.
- **Fixed offsets do not scale.** The offset from marathon pace that the formulas imply grows with slower runners:
  threshold −8 s/km at 2:10 but −35 s/km at 6:00; interval −22 vs −73; easy (fast end) +29 vs +54. The Daniels
  template's offsets fit a ~3:00 marathoner (VDOT ≈ 53) and are up to ~40 s/km off at the ends of the range.
- **Tolerance.** ±3 s/km against the published table for VDOT 30–85 (E fast end, M, T, I, R); ±5 s/km for the slow
  end of E (only in secondary reproductions of the 3rd-edition ranges). Below VDOT 30 (marathon slower than ~4:49)
  there is no published table in the sources checked: values there are **computed from the formula** and can only be
  tested for self-consistency (±1 s/km).
- **Code fact.** `paces.ts` has **no `vdot()` function** today (grep, 2026-12-02); `source: 'vdot'` falls back to
  Riegel + template offsets. The rule below needs a new pure function.

---

## 1. Evidence

| Source | What it gives | Status |
|---|---|---|
| Daniels J, Gilbert J (1979). *Oxygen Power: Performance Tables for Distance Runners*. Tempe AZ [B] | The two equations: oxygen cost VO2 = −4.60 + 0.182258·v + 0.000104·v² (v in m/min, VO2 in ml/kg/min); fraction sustainable %max = 0.8 + 0.1894393·e^(−0.012778·t) + 0.2989558·e^(−0.1932605·t) (t in min). VDOT = VO2(race speed) / %max(race time) | Coefficients as reproduced in secondary sources and in [paces.md](paces.md); not checked against the 1979 book. They reproduce the race table (Table 1 below) to the second, which is strong indirect confirmation |
| Daniels J. VDOT tables, Table 1 (race times per VDOT 30–85) and Table 2 (training intensities per VDOT: E/L per km, MP per mile, T, I, R per 400/1000/mile), reproduced from the original printed tables with three misprints corrected: coacheseducation.com, "Jack Daniels VDOT Calculator and Tables" (article series by J. Daniels, 2000; scans of the original tables on the page) | Reference values for the test (Table 2 gives **one** E value, the fast end) | Primary-table reproduction; the page lists its corrections |
| Daniels J (2014). *Daniels' Running Formula*, 3rd ed. [B] | Zone definitions: E 59–74 % VO2max (65–79 % HFmax), M 75–84 % (80–90 % HFmax), T 83–88 % (88–92 % HFmax), I 95–100 % (98–100 % HFmax), R faster than I, by speed not by HR; E given as a **range** per VDOT | Zone percentages from the book as widely reproduced; the E ranges were checked only in secondary reproductions (e.g. VDOT 50: 5:07–5:38 or 5:07–5:39/km; VDOT 40: 6:07–6:44; VDOT 45: 5:34–6:08; VDOT 30: 7:39–8:23) |
| McGehee, Tanner, Houmard 2005, *J Strength Cond Res* 19(3):553–558 | VDOT-estimated threshold velocity vs. lab LT: SEE 0.41 m/s | The **physiological** error of VDOT paces is far larger than the ±3 s/km table tolerance — the tolerance tests the implementation, not the athlete |

### 1.1 Fit of the equations to the published table

Fraction of VDOT that reproduces each table value (pace solved from VO2(v) = f·VDOT), and the error of the fixed
fractions E 0.70 / T 0.88 / I 0.98 / M = race pace (formula − table, s/km; computed 2026-12-02):

| VDOT | f(E) | f(T) | f(I) | E err | M err | T err | I err | R − I in table |
|---|---|---|---|---|---|---|---|---|
| 30 | 0.704 | 0.881 | 0.973 | +2.0 | +0.8 | +0.2 | −2.2 | −15.0 |
| 40 | 0.699 | 0.878 | 0.981 | −0.2 | −0.3 | −0.5 | +0.2 | −15.0 |
| 45 | 0.700 | 0.880 | 0.979 | 0.0 | −0.3 | −0.1 | −0.3 | −15.0 |
| 50 | 0.700 | 0.881 | 0.987 | 0.0 | −0.4 | +0.2 | +1.4 | −15.0 |
| 55 | 0.698 | 0.881 | 0.974 | −0.7 | −0.3 | +0.2 | −1.0 | −15.0 |
| 60 | 0.700 | 0.881 | 0.976 | 0.0 | −0.1 | +0.1 | −0.7 | −15.0 |
| 66 | 0.701 | 0.879 | 0.975 | +0.3 | −0.2 | −0.2 | −0.7 | −15.0 |
| 70 | 0.700 | 0.882 | 0.984 | −0.1 | −0.2 | +0.3 | +0.6 | −15.0 |
| 80 | 0.700 | 0.883 | 0.980 | −0.1 | +0.2 | +0.4 | 0.0 | −15.0 |

Readings: (1) the table's MP column **is** the VDOT race prediction for 42.195 km (|err| < 1 s/km); (2) E (fast end),
T and I sit on constant fractions of VDOT; (3) R is exactly 6 s per 400 m faster than I in every checked row — a
regularity of the table, not a stated rule; (4) the slow end of the 3rd-edition E range sits at f ≈ 0.62 at
VDOT 30/40/45/50 (0.621/0.619/0.620/0.619, from the secondary reproductions above). Daniels' stated E band
(59–74 % VO2max) is wider than his own table range; the table is what users compare against.

## 2. Reference table (acceptance data)

Marathon time → VDOT (equations) → paces in s/km (m:ss in brackets). "Table" = within the published VDOT 30–85 range;
"formula" = extrapolated below VDOT 30, **computed from the formula, not published**.

| Marathon | VDOT | Easy (0.70–0.62) | Marathon | Threshold | Interval | Repetition | Basis |
|---|---|---|---|---|---|---|---|
| 2:10:00 | 78.4 | 213–235 (3:33–3:55) | 185 (3:05) | 177 (2:57) | 163 (2:43) | 148 (2:28) | table (VDOT 78: E 214, M 185, T 178, I 162.5, R 147.5) |
| 2:30:00 | 66.3 | 244–270 (4:04–4:30) | 213 (3:33) | 203 (3:23) | 186 (3:06) | 171 (2:51) | table (VDOT 66: E 245, T 204, I 187.5) |
| 3:00:00 | 53.5 | 291–320 (4:51–5:20) | 256 (4:16) | 241 (4:01) | 221 (3:41) | 206 (3:26) | table (VDOT 53/54 interpolated) |
| 3:30:00 | 44.6 | 337–371 (5:37–6:11) | 299 (4:59) | 280 (4:40) | 257 (4:17) | 242 (4:02) | table (VDOT 44/45 interpolated) |
| 4:16:00 | 35.0 | 407–447 (6:47–7:27) | 364 (6:04) | 340 (5:40) | 312 (5:12) | 297 (4:57) | table (VDOT 34/36 interpolated: T 340.5, I 312.5) |
| 5:00:00 | 28.7 | 475–520 (7:55–8:40) | 427 (7:07) | 398 (6:38) | 365 (6:05) | 350 (5:50) | **formula** (below table) |
| 6:00:00 | 22.7 | 566–618 (9:26–10:18) | 512 (8:32) | 477 (7:57) | 439 (7:19) | 424 (7:04) | **formula** (below table) |

Implied offsets from marathon pace (s/km) — what a fixed-offset template would need:

| Marathon | Easy fast end | Threshold | Interval | Repetition |
|---|---|---|---|---|
| 2:10 | +28 | −8 | −22 | −37 |
| 2:30 | +31 | −10 | −27 | −42 |
| 3:00 | +35 | −14 | −35 | −50 |
| 3:30 | +38 | −18 | −42 | −57 |
| 4:16 | +43 | −24 | −52 | −67 |
| 5:00 | +48 | −29 | −61 | −76 |
| 6:00 | +54 | −35 | −73 | −88 |

The ratio pace/MP is not constant either (T/M 0.957 at 2:10, 0.941 at 3:00, 0.932 at 6:00), so a multiplicative
offset would also drift by ~5–10 s/km at the ends. Only the formula scales correctly.

## 3. Proposed rule

```text
vo2(v)        = −4.60 + 0.182258·v + 0.000104·v²                    v in m/min
pctMax(t)     = 0.8 + 0.1894393·e^(−0.012778·t) + 0.2989558·e^(−0.1932605·t)   t in min
vdot(d, T)    = vo2(d / T) / pctMax(T)                                d in m, T in min
speedAt(x)    = (−0.182258 + √(0.182258² + 4·0.000104·(4.60 + x))) / (2·0.000104)   inverse of vo2, m/min
paceAt(V, f)  = 60000 / speedAt(f·V)                                  s/km
raceTime(V,d) = solve vdot(d, T) = V for T (bisection; monotone)

paces from VDOT V:
   easy_fast   = paceAt(V, 0.70)        easy_slow = paceAt(V, 0.62)     long, recovery: from the easy band
   marathon    = raceTime(V, 42195) / 42.195
   half        = raceTime(V, 21097.5) / 21.0975                         (race pace, not a Daniels training zone)
   threshold   = paceAt(V, 0.88)
   intervals   = paceAt(V, 0.98)
   repetition  = intervals − 15                                          (6 s per 400 m)
Mapping to Runmate pace names: easy ← easy_fast…easy_slow (template picks the point, default midpoint),
   recovery ← easy_slow (+ template offset ≥ 0), long ← easy band, marathon_pace, half_marathon_pace, threshold,
   intervals_vo2 ← intervals, strides ← repetition.

Where V comes from (paces.md §1.2): source 'vdot' → best recent race; source 'goal_time' → V = vdot(goal) so that
   all paces follow the goal on the same curve (replaces additive offsets); source 'threshold' → V solved from
   threshold pace = paceAt(V, 0.88).
Templates keep `paces.offsets` only as **corrections** to the VDOT pace (default 0), not as distances from race pace
   (G-1 closes for `vdot` templates).
```

## 4. Parameters

| Name | Default | Range | Where | Basis |
|---|---|---|---|---|
| E fraction (fast / slow) | 0.70 / 0.62 | fixed | code constant | Fit to Daniels' table (fast end exact; slow end from secondary 3rd-ed. reproductions). **Moderate** |
| T fraction | 0.88 | fixed | code constant | Fit (0.878–0.883 across VDOT 30–80); top of Daniels' 83–88 % band. **Strong** as table reproduction |
| I fraction | 0.98 | fixed | code constant | Fit (0.973–0.987); within 95–100 %. **Strong** as table reproduction |
| R = I − 15 s/km | 15 | fixed | code constant | Table regularity (6 s/400 m in every checked row). **Strong** as reproduction, **unbelegt** as a stated Daniels rule |
| M | race prediction | — | code | Table MP = VDOT marathon prediction (< 1 s/km) |
| VDOT range with table backing | 30–85 | — | — | Outside: formula only, mark "berechnet" in UI/tests |

## 5. German explanation text

```text
Deine Tempi kommen aus deinem VDOT {V} ({„Rennen {race} in {time}“ | „Zielzeit {G}“}). Jedes Tempo ist ein fester
Anteil deiner Sauerstoffaufnahme nach Daniels: locker {e_fast}–{e_slow}, Marathon {M}, Schwelle {T}, Intervalle {I},
Wiederholungen {R}. Je langsamer das Renntempo, desto größer der Abstand zwischen locker und schnell – deshalb
rechnet Runmate die Tempi aus, statt feste Sekunden aufzuschlagen.
{VDOT < 30: „Für dein Niveau gibt es keine veröffentlichten Daniels-Tabellen; die Tempi sind aus derselben Formel
gerechnet.“}
```

## 6. Strength of evidence

| Rule | Evidence |
|---|---|
| Daniels–Gilbert equations reproduce the race table | **Strong** (exact to the second at checked rows) |
| Fixed fractions reproduce the training table | **Strong** as a reproduction (±2.2 s/km), fractions fitted, not quoted |
| VDOT paces are physiologically "right" for an individual | **Moderate** (established practice; SEE 0.41 m/s vs lab LT, McGehee 2005) |
| Paces below VDOT 30 | **Weak** (extrapolation; the %max equation flattens at 80 % for long durations) |

## 7. Acceptance criteria (machine-checkable)

All paces in s/km, input = marathon time; `vdotPaces(timeS, 42195)` is the proposed pure function.

1. `vdot(42195, T)` = 78.4 / 66.3 / 53.5 / 44.6 / 35.0 / 28.7 / 22.7 (± 0.1) for T = 2:10 / 2:30 / 3:00 / 3:30 /
   4:16 / 5:00 / 6:00.
2. For the five rows marked "table": every pace within **±3 s/km** of section 2 (E fast, M, T, I, R); E slow end
   within **±5 s/km**.
3. For 5:00 and 6:00 ("formula"): within **±1 s/km** of section 2 (self-consistency; flagged as extrapolated).
4. `raceTime(vdot(d, T), d)` round-trips within ±1 s for d ∈ {5000, 10000, 21097.5, 42195}.
5. Table spot checks (VDOT → s/km, ±3): 30 → E 457, T 384, I 355; 50 → E 307, M 271.5, T 255, I 232.5, R 217.5;
   70 → E 234, T 194, I 177.5; 80 → E 210, M 181.4, T 174, I 160, R 145.
6. Monotonicity for every VDOT: R < I < T < M < E_fast < E_slow; and the offset T − M becomes more negative as
   VDOT falls (scaling test that fixed offsets fail).
7. Regression guard: for a 6:00 goal the generated threshold pace must be ≥ 30 s/km faster than marathon pace and
   easy ≥ 50 s/km slower (fixed offsets give −14 / +60 — the first fails).

## 8. Suggestions

1. Add `vdot()`, `raceTime()` and `vdotPaces()` to `lib/plan/generator/paces.ts` (pure), use them for `source: 'vdot'`
   and, behind a flag, for `goal_time` too.
2. Turn the Daniels template offsets into 0-corrections; keep other methods' offsets but re-express them as
   fractions/percent of race pace where their books do (Pfitzinger: % slower than MP) — separate follow-up.
3. Tests: section 7 as a table-driven Vitest file with the data from section 2.

## Sources

- Daniels J, Gilbert J (1979). *Oxygen Power: Performance Tables for Distance Runners*. Tempe, AZ (self-published).
- Daniels J (2014). *Daniels' Running Formula*, 3rd ed. Human Kinetics.
- Daniels J (2000). Article series on coacheseducation.com, Part 4 "Determining your current level of fitness", with
  Tables 1–2 retyped from the printed originals (three misprints corrected and listed on the page). Retrieved
  2026-12-02.
- McGehee JC, Tanner CJ, Houmard JA (2005). A comparison of methods for estimating the lactate threshold. *J Strength
  Cond Res* 19(3):553–558.

Not verified: the equation coefficients against the 1979 book (reproduced from secondary sources; they reproduce the
table, see 1.1); the slow end of the E range (3rd-ed. ranges seen only in secondary reproductions); any Daniels table
below VDOT 30 (the 4th edition may contain one — not checked).
