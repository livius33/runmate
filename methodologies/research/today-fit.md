# Research: today-fit — little time, heavy legs, heat: what happens to today's session

Status: research note for the "Heute anpassen" control on the plan page (`lib/plan/today-fit.ts`). Written 2026-12-13.
Not a methodology template. Everything here changes one day, on the runner's request, with a preview; the engine never
does it on its own.

**Short answer**

- **Little time:** keep the intensity, cut the volume. Warm-up and cool-down shrink first, then repetitions, then the
  length of a repetition. What is cut is not made up later.
- **Heavy legs:** a hard session becomes an easy Zone 2 run at 70 % of its km, an easy run 75 %, a long run 80 % without
  its pace block. The runner's own call counts; no data threshold is needed.
- **Pain or illness:** no adapted run. Rest, and the Krank/Pause control (adaptation.md §4).
- **Heat:** from 15 °C the target pace of a pace block gets slower by 0.4 % per degree, from 25 °C by 0.6 % per degree.
  Easy runs go by heart rate and keep their km. From 30 °C a pace session becomes an easy run. A race-pace test is
  moved, never slowed: its result decides the race goal.

## 1. Little time

| Source | Finding | Rule |
|---|---|---|
| Hickson & Rosenkoetter 1981, *Med Sci Sports Exerc* 13(1):13–16 | VO2max stayed at the trained level with 2 instead of 6 sessions a week | Frequency and volume can drop for a while |
| Houmard et al. 1990, *Int J Sports Med*, doi 10.1055/s-2007-1024761 | Distance runners cut volume by 70 % for 3 weeks and kept their performance | One short day costs nothing |
| Houmard 1991, *Sports Med* 12(6), doi 10.2165/00007256-199112060-00004 | Review: maximal measures hold for 10–28 days with 70–80 % less volume | same |
| Spiering et al. 2021, *J Strength Cond Res*, doi 10.1519/JSC.0000000000003964 | Review of the minimal dose: performance is maintained when intensity is | Cut km, not pace |
| Wang et al. 2023, *PLoS One*, doi 10.1371/journal.pone.0282838 | Taper meta-analysis: less volume at the same intensity improved time trials, lower intensity did not | Cut km, not pace |

These studies are about weeks of reduced training. Applying them to one day is an inference, and a cautious one.

Project decisions (no source): warm-up ≥ 1.5 km and cool-down ≥ 1 km (long run: ≥ 3 km easy before the block), a block
of at least 2 km or 3 repetitions, otherwise an easy run in the available time. A long run that keeps less than 70 % of
its km is better moved, and the preview says so.

## 2. Heavy legs

The shares follow `adaptation.fatigue` (the engine's own softening works with 60–70 %). There is no trial for the numbers;
they are convention. HRV-guided studies (modifiers.md) support the direction: hard days on good days.

## 3. Heat

| Source | Finding |
|---|---|
| Ely et al. 2007, *Med Sci Sports Exerc*, doi 10.1249/mss.0b013e31802d3aba | Marathon performance slows progressively from 5 to 25 °C WBGT, slower runners lose more |
| Montain et al. 2007, *Sports Med* 37, doi 10.2165/00007256-200737040-00012 | Same in 140 race-years; men and women alike |
| El Helou et al. 2012, *PLoS One*, doi 10.1371/journal.pone.0037407 | 1.8 million finishers: air temperature matters most, the relation is quadratic |
| Knechtle et al. 2019, *PLoS One*, doi 10.1371/journal.pone.0212797 | Boston: +1:47 min per °C for all finishers, +0:20 for the winners |

Reading: the winners lose about 0.25 % per degree, the field clearly more. 0.4 % lies between and is meant for blocks of
20–60 minutes, which heat up less than a marathon; 0.6 % above 25 °C follows the quadratic shape. Both are **project
decisions inside the published range**, not measured values. Air temperature only; humid or sunny days feel hotter, and
the runner can pick the next step. Heat acclimatisation is not modelled.

The slower pace is written into the session, so the pace check measures the run against what was sensible that day.
