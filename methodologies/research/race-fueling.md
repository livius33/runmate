# Research: race-day carbohydrate — by duration, not by kilometre

Status: research note for `gelPlan()` in `lib/plan/race-day.ts` (scaling to every finish time). Not a methodology
template. Written 2026-12-02.

**Questions**

1. How much carbohydrate per hour should a runner take during a race, depending on its duration?
2. Does the current plan (one gel 15 min before the start, then one gel every 5 km up to km 35; `GEL_G = 25`) meet that
   for 2:10 to 6:00 marathoners and for the half marathon?
3. What should a time-based rule look like, and what can a test check?

**Short answer**

- **Guidelines are by duration.** < 45 min: none needed; 45–75 min: small amounts or a mouth rinse; 1–2.5 h:
  **30–60 g/h**; > 2.5–3 h: **up to 90 g/h**, from multiple transportable carbohydrates (glucose + fructose)
  (Thomas, Erdman & Burke 2016 — the ACSM/Academy/Dietitians of Canada joint position; Jeukendrup 2014; Burke et al.
  2011 for the IOC; Burke et al. 2019 for World Athletics). High intakes need a trained gut (Jeukendrup 2017).
- **The kilometre rule does not scale.** In-race intake (without the pre-start gel) is 175 g over the race: 81 g/h for
  2:10, 58 g/h for 3:00, 41 g/h for 4:16, **29 g/h for 6:00** — the slowest runners, who race longest, get the least,
  plus a ~60-min gap after km 35. Fast runners get one gel every 15 min. `gPerHour` also counts the pre-start gel
  (200 g / finish time), which flatters the number by 3–12 g/h.
- **Gel size.** 25 g is within typical commercial gels (~20–30 g; product labels, convention). The code assumption is
  fine; the rule should be parameterised by it.
- **Rule.** Target g/h from the expected finish time (30–60 below 2.5 h, 60–90 above), interval = gel grams ÷ target ×
  60 min, first in-race gel after ~30 min, none in the last ~20 min. "Mehr" (trained stomach) = upper end.

---

## 1. Evidence

| Source | Type | Recommendation during exercise |
|---|---|---|
| Thomas DT, Erdman KA, Burke LM 2016, *Med Sci Sports Exerc* 48(3):543–568, doi:10.1249/MSS.0000000000000852 (also *J Acad Nutr Diet* 116(3):501–528) | ACSM / Academy of Nutrition and Dietetics / Dietitians of Canada joint position | 45–75 min: small amounts incl. mouth rinse; 1–2.5 h: 30–60 g/h; > 2.5–3 h: up to 90 g/h (multiple transportable carbohydrates) |
| Jeukendrup A 2014, *Sports Med* 44(Suppl 1):S25–S33, doi:10.1007/s40279-014-0148-z | Review ("personalised" guideline) | < 30 min none; 30–75 min mouth rinse/small; 1–2 h up to 30 g/h; 2–3 h up to 60 g/h; > 2.5 h up to 90 g/h (glucose:fructose) |
| Burke LM, Hawley JA, Wong SH, Jeukendrup AE 2011, *J Sports Sci* 29(Suppl 1):S17–S27, doi:10.1080/02640414.2011.585473 | IOC consensus paper | Same duration bands (30–60 g/h for 1–2.5 h; up to 90 g/h beyond) |
| Burke LM, Jeukendrup AE, Jones AM, Mooses M 2019, *Int J Sport Nutr Exerc Metab* 29(2):117–129, doi:10.1123/ijsnem.2019-0004 | World Athletics consensus, distance runners | Marathon: practise intake of up to 60–90 g/h in training; gut training; individualised |
| Jeukendrup AE 2017, *Sports Med* 47(Suppl 1):101–110, doi:10.1007/s40279-017-0690-6 | Review | Gut training increases tolerated intake and absorption; GI complaints limit high intakes |
| Kerksick CM et al. 2017, *J Int Soc Sports Nutr* 14:33, doi:10.1186/s12970-017-0189-4 | ISSN position stand (nutrient timing) | 30–60 g/h of carbohydrate in prolonged exercise (> 60 min); higher with glucose-fructose |

Readings: the bands are **upper bounds by duration**, not targets per km; they are not graded by finishing speed,
except through duration. For a 6-h marathon the guidelines allow up to 90 g/h; 60 g/h is a defensible standard
(Jeukendrup's 2–3 h band, the lower end of the > 2.5 h band); the lower bound for > 2.5 h is not stated explicitly — I
use 45 g/h as "too little" (**convention**).

## 2. The current plan, computed

`gelPlan(plan, more=false)`: gel at −15 min, then km 5, 10, … up to `min(35, distance − 6)`. Even-pace finish times;
GEL_G 25 g.

| Race | Finish | In-race gels | In-race g/h | Reported `gPerHour` (incl. pre-start) | Longest gap without a gel | Guideline band |
|---|---|---|---|---|---|---|
| Marathon | 2:10 | 7 | 81 | 92 | 22 min (km 35 → finish) | up to 90 → **ok** |
| Marathon | 3:00 | 7 | 58 | 67 | 31 min | 60–90 → borderline |
| Marathon | 3:30 | 7 | 50 | 57 | 36 min | 60–90 → **low** |
| Marathon | 4:16 | 7 | 41 | 47 | 44 min | 60–90 → **low** |
| Marathon | 6:00 | 7 | 29 | 33 | 61 min | 60–90 → **far too low** |
| Half | 1:30 | 3 | 50 | 67 | 26 min | 30–60 → ok |
| Half | 2:30 | 3 | 30 | 40 | 43 min | 30–60 (2.5 h edge) → low end |
| 10 km | any | 0 | 0 | — | — | none needed < 75 min → ok; > 75 min (slow 10 km): mouth rinse/small → ok |

`more = true` (every 20 min, stop 25 min before the finish) gives a flat 75 g/h in race — inside the > 2.5 h band for
every marathon and above the 30–60 band for a sub-2.5-h half (acceptable only as the "trained stomach" option).

## 3. Proposed rule

```text
Input: expected finish time F (min) from the race plan (Plan A pace; Plan B if active), gel grams G (default 25),
       more: boolean
target g/h:
   F < 75         → 0 (optional: one gel or mouth rinse; show water only)
   75 ≤ F ≤ 150   → more ? 60 : 45            (band 30–60)
   F > 150        → more ? 80 : 60            (band 60–90; 90 only for a trained gut, never the default)
interval_min = round_to_5(G / target · 60)    e.g. 25 g: 45 g/h → 33 → 35 min; 60 g/h → 25 min; 80 g/h → 19 → 20 min
first in-race gel at max(20, interval_min − 10) min; then every interval_min; none after F − 20 min
pre-start gel (−15 min) stays, but is NOT counted in gPerHour
each gel is mapped to the km at that elapsed time (kmAt) and labelled with the nearest aid station when known
gPerHour = in-race grams / (F / 60)
```

## 4. Parameters

| Name | Default | Range | Where | Basis |
|---|---|---|---|---|
| `GEL_G` | 25 | 20–40 | code constant (later profile) | Typical gels; **convention** |
| target < 1.25 h | 0 | 0–30 | code | Thomas 2016, Jeukendrup 2014. **Strong** (consensus) |
| target 1.25–2.5 h | 45 (more: 60) | 30–60 | code | same. **Strong** for the band, defaults **convention** |
| target > 2.5 h | 60 (more: 80) | 60–90 | code | same; ≥ 60 needs gut training (Jeukendrup 2017). Lower bound **convention** |
| no gel in last | 20 min | 15–30 | code | **Convention** (absorption time) |
| first in-race gel | ≥ 20 min | — | code | **Convention** |

## 5. German explanation text

```text
Verpflegung nach Zeit, nicht nach Kilometern: Bei {F} erwarteter Laufzeit sind {target} g Kohlenhydrate pro Stunde
sinnvoll – ein Gel ({G} g) etwa alle {interval} Minuten, das erste nach rund {first} Minuten, das letzte spätestens
20 Minuten vor dem Ziel. Wer im Training gelernt hat, mehr zu vertragen, nimmt „Mehr“ ({more_target} g/h).
Neue Gels nie erst am Renntag ausprobieren.
```

## 6. Strength of evidence

| Rule | Evidence |
|---|---|
| Duration bands 30–60 / up to 90 g/h | **Strong** (three consensus statements agree) |
| Default 60 g/h above 2.5 h | **Moderate** (inside every band; tolerance individual) |
| Gel interval derived from target | Arithmetic |
| No gel in the last 20 min, first after ≥ 20 min | **Convention** |

## 7. Acceptance criteria (machine-checkable)

Using even-pace race plans; in-race = without the pre-start gel; tolerance absorbs the 25-g quantisation.

1. Marathon 2:10, 3:00, 3:30, 4:16, 5:00, 6:00 (standard): in-race g/h ∈ **[55, 90]** for each; `more` ∈ [70, 90].
2. Half marathon 1:30, 2:00, 2:30 (standard): in-race g/h ∈ **[30, 60]**; `more` ≤ 70. Half marathon 1:10 (< 75 min):
   in-race g/h ∈ [0, 30].
3. 10 km ≤ 75 min: no in-race gel required (0 or 1 allowed).
4. Longest interval between consecutive intakes (start counts as an intake at 0) ≤ **40 min** for every race > 75 min.
5. No gel later than finish − 20 min (± 1 min).
6. `gPerHour` equals in-race grams ÷ finish hours (± 1 g/h) — the pre-start gel is excluded.
7. The current rule fails 1 for 3:30 and slower and 4 for 4:16 and slower (regression proof that the new rule is
   needed): 6:00 in-race 29 g/h, gap 61 min.

## 8. Suggestions

1. Replace the km loop in `gelPlan` by the time loop of section 3 (the `more` branch already is one); keep the km label.
2. Fix `gPerHour` to exclude the pre-start gel.
3. Later: gel grams and tolerated g/h in the profile; drink plan per aid station (separate note).

## Sources

- Burke LM, Hawley JA, Wong SH, Jeukendrup AE (2011). Carbohydrates for training and competition. *J Sports Sci* 29(Suppl 1):S17–S27.
- Burke LM, Jeukendrup AE, Jones AM, Mooses M (2019). Contemporary nutrition strategies to optimize performance in distance runners and race walkers. *Int J Sport Nutr Exerc Metab* 29(2):117–129.
- Jeukendrup A (2014). A step towards personalized sports nutrition: carbohydrate intake during exercise. *Sports Med* 44(Suppl 1):S25–S33.
- Jeukendrup AE (2017). Training the gut for athletes. *Sports Med* 47(Suppl 1):101–110.
- Kerksick CM, Arent S, Schoenfeld BJ, et al. (2017). International Society of Sports Nutrition position stand: nutrient timing. *J Int Soc Sports Nutr* 14:33.
- Thomas DT, Erdman KA, Burke LM (2016). American College of Sports Medicine joint position statement: nutrition and athletic performance. *Med Sci Sports Exerc* 48(3):543–568.

Not verified in full text here: the exact wording of each band in Burke 2011 and Kerksick 2017 (stated from the
abstracts/secondary summaries as I know them); DOIs of Burke 2019 and Kerksick 2017 were not re-resolved. Gel sizes are
product-label knowledge, not a source.
