# Data sources for runmate — state of play, December 2026

Research note for the operator. All sources were retrieved on **2026-12-04** unless a different date is given. Primary
sources (the vendor's own terms, docs or support pages) are marked **[official]**; third-party write-ups are marked
**[secondary]** and only used where no official page was reachable. Statements marked *Assessment* are our reading,
not a vendor statement and not legal advice.

Context that matters for every source: runmate is a hosted, paid (Plus 9 €/month), AGPL web app run by a German solo
operator; it stores activities permanently (`lib/sources/ingest.ts`), merges sources (cross-source dedupe), computes
load/metrics from them and adapts plans with a deterministic rule engine (no ML, no LLM).

---

## 1. Strava

### 1.1 What changed

| Date | Change | Source |
|---|---|---|
| Nov 2024 | API Agreement update: no AI/ML use, display only to the owning user | [Strava support, "API Agreement Update"](https://support.strava.com/en-us/articles/15401608-api-agreement-update-how-data-appears-on-3rd-party-apps) [official] |
| **1 Jun 2026** | New [API Agreement (2026)](https://www.strava.com/legal/api) + new, separate [API Policy (2026)](https://www.strava.com/legal/api_policy); developer tiers *Standard* / *Extended Access*; **a Strava subscription is required for Standard-tier developers**; self-upgrade from 1 to 10 athletes without review; intermediary platforms banned | [Strava, "An Update To Our Developer Program"](https://communityhub.strava.com/insider-journal-9/an-update-to-our-developer-program-13428) [official] |
| 30 Jun 2026 | Subscription requirement also for existing Standard developers | same [official] |
| 1 Sep 2026 | Club endpoints and Segments Explore deprecated | same [official] |
| 4 Jan 2027 / **1 Jun 2027** | New base URL `https://www.api-v3.strava.com` available / mandatory; tokens only in headers; `oauth/deauthorize` retired in favour of `oauth/revoke` | same + [Strava API FAQ](https://communityhub.strava.com/developers-knowledge-base-14/strava-api-faq-12906) [official] |

Strava also owns a training-plan app: it agreed to acquire **Runna** on 17 Apr 2025
([Strava press release](https://press.strava.com/articles/strava-to-acquire-runna-a-leading-running-training-app) [official]).
That matters for the non-compete clause below.

### 1.2 The rules that bite (API Policy 2026, effective 1 Jun 2026) [official]

| Topic | Rule (section) |
|---|---|
| **Caching / retention** | "You may not retain Strava Data in your cache for longer than seven (7) days." Except for that cache, "you may not store Strava Data" (§6.2). Data may be retained "only so long as necessary for the purpose for which it was originally obtained" (§6.4). |
| **No persistent store** | No storage of Strava Data "or any data derived from Strava Data" in a *Persistent Index* — including "archives, and any other storage configured to enable subsequent retrieval, query, or use"; the 7-day cache is exempt only if run as a transient cache (§5.5). No accumulating data "into a corpus, dataset, archive, or database" (§5.5). |
| **AI / ML** | No use "in connection with the development, training, evaluation, or operation of any AI Application", including derived/aggregated data and "ingestion into a context window or working memory" (§5.3). **"AI Application" is not defined** in the Agreement or Policy text we retrieved. |
| **No analytics / no combining** | No processing for "analytics, analyses, customer insight generation, or product or service improvements"; "You may not combine Strava Data with other customer data for these **or any other purposes**" — applies to derived data and output generated using Strava Data (§5.4). |
| **Display** | Strava Data of a user may be shown only to that user, never to others even if public on Strava (Agreement highlights; Policy §2.3, §6.1). |
| **Non-compete** | No use "in any manner that is competitive to Strava or the Strava Platform" (§5.2). Strava decides compliance "in its sole discretion" (§5 intro). |
| **Charging users** | You may not charge "for access to or use of" the API or functionality "related to" it; allowed: charging "for the provision of functionality not provided by the Strava Platform … and that is not substantially duplicative of functionality offered by Strava" (§5.8). |
| **Deletion** | Reflect deletions on Strava within 48 h (§6.3); delete on request/revocation within 30 days and confirm in writing (§2.5, §7.4). |
| **Consent / privacy** | Consent screen must name data types, collection method, withdrawal, deletion (§2.1); GDPR-compliant privacy policy; mention Strava's Usage Data collection (§6.5); breach notice to Strava within 24 h (§8.3). |
| **Third-party attribution** | Data derived from Garmin-sourced activities must carry Garmin attribution per Garmin's brand guidelines (§4.4). |
| **Press** | No press release mentioning Strava without written consent (§4.6). |
| **Commercial** | API itself is free today; Strava reserves the right to charge (Agreement §3.2). |

### 1.3 Access, limits, review [official]

- **Athlete capacity:** new apps start at **1 athlete** ("Single Player Mode"); self-upgrade in the
  [API settings](https://www.strava.com/settings/api) to **10 athletes** without review; beyond that a
  [review form](https://share.hsforms.com/1VXSwPUYqSH6IxK0y51FjHwcnkd8) is required, up to 9,999 in the Standard tier,
  ≥ 10,000 = Extended Access ([Rate limits & athlete capacity](https://developers.strava.com/docs/rate-limits/),
  [FAQ](https://communityhub.strava.com/developers-knowledge-base-14/strava-api-faq-12906)).
- **Subscription:** "A Strava subscription is a prerequisite" for Standard-tier developers; no extra API fee (FAQ).
- **Review:** case by case, no SLA, "increased access is not a guarantee" (Policy §3.6; FAQ). "Applications that expose
  athlete data to third party AI tools or use it in ways that conflict with our terms will not be approved" (FAQ).
  The submission needs screenshots of every place Strava data is shown and the "Connect with Strava" button.
- **Rate limits:** default 200 req/15 min and 2,000/day overall, 100/15 min and 1,000/day for reads; after the
  self-upgrade to 10 athletes 400/15 min & 4,000/day overall, 200/15 min & 2,000/day read.
- **Webhooks:** one subscription per app; events for activity create/update/delete and athlete deauthorisation; the
  payload carries only IDs (`object_id`, `owner_id`), the data must be fetched separately; callback must answer within
  2 s ([Webhooks](https://developers.strava.com/docs/webhooks/)).
- **Branding:** "Connect with Strava" button for OAuth, "Powered by Strava" / "Compatible with Strava" logos, links back
  as "View on Strava"; Strava never in the app name or icon, never more prominent than runmate
  ([Brand guidelines](https://developers.strava.com/guidelines/), revised 29 Sep 2025).

### 1.4 Verdict for runmate

*Assessment, based on the clauses above:*

| Question | Answer | Why |
|---|---|---|
| **(a) Store Strava activities permanently?** | **No.** | §6.2 caps storage at 7 days; §5.5 forbids a database/archive of Strava Data *or data derived from it*. runmate's `activities` table, the run metrics and the CTL/ATL history built from them would all be such a store. |
| **(b) Use them for plan adaptation?** | **Not safely.** | The rule engine is most plausibly *not* an "AI Application" (deterministic, no model) — but the term is undefined and Strava decides "in its sole discretion". The harder blockers are elsewhere: §5.4 forbids combining Strava Data with other customer data "for … any other purposes" (runmate merges sources and the runner's plan/profile); §5.2 forbids competing use while Strava owns Runna (training plans); §5.8 only allows charging for functionality "not substantially duplicative" of Strava's. A paid adaptive-plan app is exposed on all three. Only a written OK from developers@strava.com would make this safe. |
| **(c) Use Strava only as a trigger?** | **Yes, with limits.** | A webhook "activity created" event (IDs only) can tell runmate that a run happened and prompt the user ("Lauf erkannt — bitte Garmin/Polar synchronisieren oder FIT hochladen"), without storing Strava Data beyond the event. Still requires OAuth consent, branding, deletion handling, the operator's Strava subscription, and review beyond 10 athletes — a lot of compliance for little data. Fetching the activity and keeping it ≤ 7 days to show it to the same user is allowed, but it may then not feed the persistent plan/load history. |

Net: the line in `docs/HOSTING.md` / `docs/LAUNCH-PLAN.md` ("import trigger, not source of record") is correct, and
since June 2026 even stricter (subscription for the operator, §5.4 no-combining, Runna non-compete). **Recommendation:
do not build Strava now.** Point Strava users to the file import (Strava bulk export is free for every athlete,
Policy §6.6) and to their device's own API (Garmin, Polar, …). Revisit only after a written answer from Strava.

---

## 2. Polar AccessLink

- **Access:** self-serve. "Any registered Polar Flow user can create API client" at
  [admin.polaraccesslink.com](https://admin.polaraccesslink.com/) ([AccessLink v3 docs](https://www.polar.com/accesslink-api/) [official]).
- **Terms:** [Polar API Limited License Agreement](https://www.polar.com/en/legal/polar-api-agreement), last updated
  22 Aug 2025 [official]. Royalty-free licence for "proprietary application or services development"; currently "free
  of charge" (Polar may charge later, §6); no competing with the Polar ecosystem, primary purpose must be "extending and
  improving the Member's experience" (§2.2); explicit user authorisation and GDPR compliance (§3.1.1); tell the member
  what is retrieved and **whether it is stored** (§3.1.2, §3.1.6); **credit Polar as the source** of any displayed data,
  including derived data, per Polar's brand guidelines (§3.1.5); on member request/termination revoke and delete tokens
  (§3.3); on agreement termination delete all data (§8.4). No 7-day cap and no AI clause found in the agreement.
  *Assessment:* commercial use in a paid app is not excluded; permanent storage is allowed if disclosed.
- **Data** (v3): exercises incl. **FIT/TCX/GPX download**, samples, HR zones; daily activity; continuous heart rate;
  cardio load; **sleep & sleep stages**; **Nightly Recharge (incl. HRV, breathing rate, ANS charge)**; SleepWise;
  Elixir biosensing (skin temperature, SpO2, ECG test results); physical info [official].
- **Limits:** only data uploaded **after** the user registered with the client; exercises: last 30 days; daily
  activity: up to 365 days back, 28-day windows. Rate limits: 15 min = 500 + users × 20; 24 h = 5,000 + users × 100.
  Mandatory consents checked since 28 Jun 2023 (403 otherwise). Transactional endpoints deprecated (exercises/daily
  activity 18 Aug 2025, physical info 13 Jan 2026) [official].
- **Webhooks:** EXERCISE, SLEEP, NIGHTLY_RECHARGE, CONTINUOUS_HEART_RATE, ACTIVITY_SUMMARY, … [official].
- A v4 "Dynamic API" page exists ([polar-api-v4](https://www.polar.com/polar-api-v4)); not evaluated here.
- **Fit in runmate:** `mode: 'pull'`, `auth: 'oauth'`, `history: false`; webhook = "sync this user now"; FIT detail
  through the existing parser (`lib/sources/file/`); `fetchNight` maps Nightly Recharge + sleep to `WellnessNight`.
  Fits the contract without changes. Effort: medium (≈ Garmin-login size, minus the login hacks).
- **Recommendation: priority 2** (first fully self-serve official source with HRV).
- **Built (Dec 2026):** `lib/sources/polar/` — OAuth via `/api/sources/polar/authorize|callback`, exercises of the last
  30 days, FIT detail, nights from sleep + Nightly Recharge; no webhook yet (daily cron + manual sync). Offered only
  when `POLAR_CLIENT_ID`/`POLAR_CLIENT_SECRET` are set. Open: Polar attribution in the activity views (§3.1.5).

## 3. Garmin Connect Developer Program

- **Status:** reopened **21 Oct 2026** with three tiers after ~7 months closed
  ([DC Rainmaker, 21 Oct 2026](https://www.dcrainmaker.com/2026/10/garmin-connect-api-revamps-connect-developer.html) [secondary]).
- **Tiers** ([Program overview](https://developer.garmin.com/gc-developer-program/overview/) [official]):
  - *Personal* — individuals, own data, Activity/Health/Women's Health, **pull only**.
  - *Starter* (Business) — "Limited User Capacity", Activity, Courses, Health, Training, Women's Health APIs,
    **push only**, **no historical data**.
  - *Enterprise* — unlimited users, push or ping/pull, ≥ 1 month history, Golf API.
- **Cost / cap / speed** [secondary]: Personal and Starter free; Starter reported up to **~1,000 users**; Enterprise
  $1,000 entry fee plus negotiated per-MAU fee; approval for Personal/Starter reported as near-instant (DC Rainmaker).
  Starter is for "businesses, organizations and other commercial entities"; the request form asks for privacy-policy
  URL, business model, expected users, third-party services; Garmin's terms reportedly require a conspicuous AI
  transparency statement + consent if data is used for AI (§15.10) and **prior written permission to charge for Garmin
  access** (§5.2(e)); Garmin attribution on displayed and derived data (§6.4)
  ([Sahha summary](https://sahha.ai/blog/garmin-connect-api-reopened-fees/) [secondary]). *Not verified against the
  agreement text itself — read it during sign-up.*
- **Fit in runmate:** already modelled — `lib/sources/garmin-api.ts` placeholder (`mode: 'push'`, `history: false`,
  OAuth, FIT via file parser, ZIP import for history). Effort: medium; mostly the webhook route + OAuth.
- **Recommendation: priority 1** — largest user group, replaces the fragile unofficial login, free.

## 4. COROS

- **Partner API** ([Partner API Access](https://support.coros.com/hc/en-us/articles/53181766856724-Partner-API-Access) [official]):
  requires an "established platform with demonstrated user base" and a "registered company"; apply via
  [form](https://support.coros.com/hc/en-us/articles/17085887816340-Submit-an-API-Application) + email to api@coros.com.
  Gives multi-user OAuth, webhooks (~5 min), FIT download, daily health data, training-plan push, 1,000 calls/min;
  workout list: 30-day window, 3-month lookback. Costs: none stated.
- **COROS MCP** ([Build on COROS MCP](https://support.coros.com/hc/en-us/articles/53181619102996-Build-on-COROS-MCP) [official]):
  "No application or approval required", OAuth per user, read + training-plan write, **no webhooks (polling)**, no
  two-way sync. Terms of use for commercial apps were not found.
- **Fit:** Partner API = pull with webhook trigger, like Polar. MCP would need an MCP client in the server — unusual.
- **Recommendation: priority 4** — apply once runmate has users to show; skip the MCP path until its terms are clear.

## 5. Suunto

- Access only through the **Suunto partner programme**: apply on Suunto's site, sign the API Agreement, developers get
  [API Zone](https://apizone.suunto.com/) access ([API Zone FAQ](https://apizone.suunto.com/faq),
  [Partner programme](https://www.suunto.com/partners/welcome-partners/) [official]). Workout API delivers FIT files;
  routes and workouts can be pushed. Costs, timeline and user caps: not stated publicly.
- **Fit:** pull + webhook, FIT via existing parser. **Priority 5.**

## 6. Wahoo

- [Wahoo Cloud API](https://developers.wahooligan.com/cloud) [official]: OAuth; **Sandbox** apps immediately but
  25 req/5 min, 250/day; **Production** needs Wahoo review (200/5 min, 5,000/day); Sandbox cannot be converted to
  Production. "Wahoo does not share completed workout data that originates from third-party applications"
  ([API reference](https://cloud-api.wahooligan.com/)). Wahoo is cycling-centric (ELEMNT, KICKR); few runners.
- **Priority 6** (only on demand).

## 7. Apple HealthKit

- HealthKit is an on-device iOS framework; there is no server/web API, so direct access needs a native iOS app
  ([HealthKit docs](https://developer.apple.com/documentation/healthkit) [official]). runmate already has the
  working alternative: the iOS Shortcut posting to `/api/health/[token]` (`mode: 'push'`, `auth: 'link'`).
- **Recommendation:** keep the Shortcut; a native app only if a mobile app is planned anyway.

## 8. Google Health Connect / Fitbit (Google Health API)

- **Health Connect** is an on-device Android API (background reads via WorkManager) — no server-side API; needs an
  Android app ([Health Connect](https://developer.android.com/health-and-fitness/health-connect) [official];
  [Open Wearables](https://openwearables.io/blog/how-to-access-google-health-connect-data-in-your-backend) [secondary]).
- **Fitbit Web API was turned off on 2 Nov 2026**; successor is the **Google Health API**
  ([Google Health API migration](https://developers.google.com/health/migration) [official]). Onboarding of new projects
  was paused per a release-note notice reported on 13 Oct 2026 ([Sahha](https://sahha.ai/blog/fitbit-api-sunset-migration/)
  [secondary]); the current [release notes](https://developers.google.com/health/release-notes) did not show that notice
  in our retrieval — status **unclear**. Health scopes are typically Google "restricted" scopes needing verification
  and a security assessment — *not verified for this API*.
- **Recommendation:** not now (priority 7). Fitbit runners can use the file import.

## 9. intervals.icu API as a bridge

- [API Terms](https://www.intervals.icu/api-terms/) [official] (page dated 31 Dec 2026): licence "for lawful personal
  and commercial purposes", explicitly including paid applications; no access fee; multi-user apps **must use OAuth**;
  competing with intervals.icu is not by itself a breach, but proxying/re-selling the API is. **Strava-derived data is
  excluded from the public API**; Garmin-sourced data carries attribution requirements. Retention is the developer's
  own disclosed policy (with erasure requests honoured). OAuth app registration:
  [forum guide](https://forum.intervals.icu/t/intervals-icu-oauth-support/2759).
- *Assessment:* a cheap, legal bridge for runners who already use intervals.icu (it ingests Garmin, Polar, COROS,
  Suunto, Wahoo). Two caveats: only that subset of runners, and onward-use restrictions of the original source
  ("Restricted Third-Party Data", e.g. Garmin attribution) travel with the data.
- **Fit:** `mode: 'pull'`, OAuth, history: yes (whatever intervals.icu holds), activities + wellness (HRV, sleep,
  resting HR). **Priority 3** — quick, broad coverage for the target audience (data-minded runners).

---

## 10. Summary table

| Source | Data | Auth | Access hurdle | Cost | Legal limits | ActivitySource fit | Priority |
|---|---|---|---|---|---|---|---|
| Garmin (Starter) | activities, FIT, daily health, sleep/HRV | OAuth | business application, ~1,000 users [secondary] | free | written OK to charge for Garmin access (§5.2(e)) [secondary]; attribution | `push`, history: false (+ ZIP import) — placeholder exists | **1** |
| Polar AccessLink | exercises + FIT, sleep, Nightly Recharge/HRV, cardio load | OAuth | none (self-serve) | free | attribution; disclose storage; no competing | `pull` + webhook, `fetchNight` | **2** |
| intervals.icu | activities, wellness (no Strava data) | OAuth | register OAuth app | free | source restrictions travel with data | `pull`, history: true | **3** |
| COROS Partner | workouts + FIT, daily data, plan push | OAuth | established platform + company | not stated | API ToU (not public) | `pull` + webhook | 4 |
| Suunto | workouts (FIT), route/workout push | OAuth | partner programme | not stated | API Agreement (not public) | `pull` + webhook | 5 |
| Wahoo | workouts (own devices only) | OAuth | review for production | not stated | review | `pull` + webhook | 6 |
| Apple HealthKit | everything on iPhone | on-device | native iOS app | Apple dev account | — | Shortcut already = `push`/`link` | keep Shortcut |
| Health Connect / Google Health API | Android/Fitbit data | on-device / OAuth | Android app / onboarding unclear | — | restricted scopes (unverified) | — | 7 |
| **Strava** | activities, streams | OAuth | operator needs Strava subscription; review > 10 athletes | subscription | 7-day cache, no persistent/derived store, no combining (§5.4), non-compete (Runna), no charging for duplicative features | needs a transient, never-ingested mode the contract does not have | **do not build** (at most webhook trigger) |

## 11. Recommended order and what the operator has to apply for

1. **Garmin Connect Developer Program — Starter (Business).** Apply at
   [developer.garmin.com/gc-developer-program/overview](https://developer.garmin.com/gc-developer-program/overview/).
   State the business model (subscription 9 €/month) and **ask in writing for permission under the agreement's
   charging clause** (reported as §5.2(e)); state that no AI/ML is used. Needs: privacy-policy URL
   (`/datenschutz`), expected users, list of sub-processors (Vercel, Neon, Clerk, Paddle). Also apply for *Personal*
   for local development. Reason: largest user base, removes the unofficial-login risk, adapter already designed.
2. **Polar AccessLink.** Create a client at [admin.polaraccesslink.com](https://admin.polaraccesslink.com/) (Polar
   Flow account), accept the [licence](https://www.polar.com/en/legal/polar-api-agreement), read Polar's brand
   guidelines for the attribution. Reason: zero approval risk, full HRV/sleep data for the Plus recovery features.
3. **intervals.icu OAuth app.** Register per the [OAuth guide](https://forum.intervals.icu/t/intervals-icu-oauth-support/2759)
   and accept the [API Terms](https://www.intervals.icu/api-terms/). Reason: one integration covers COROS/Suunto/Wahoo
   users who already use intervals.icu, while those vendors' own programmes are hard to enter.
4. **COROS / Suunto partner programmes** once there are users to show:
   [COROS form](https://support.coros.com/hc/en-us/articles/17085887816340-Submit-an-API-Application) + api@coros.com;
   [Suunto partner programme](https://www.suunto.com/partners/welcome-partners/).
5. **Strava — only after a written answer.** Before writing code, email developers@strava.com describing runmate
   (paid adaptive training plans, rule engine, no AI, EU hosting) and ask specifically about §5.2 (Runna), §5.4
   (combining), §5.5/§6.2 (derived load history) and §5.8 (charging). If the answer allows only the trigger use, it is
   probably not worth the subscription + review + branding overhead.

Implementation note (no change made): a Strava adapter would need a retention concept the contract lacks — e.g. a
`SourceMeta.retentionDays` that keeps its rows out of `ingest.ts`/metrics or purges them after 7 days. Every other
source above fits `ActivitySource` as it is.

## 12. Open questions / uncertainty

- Strava's undefined "AI Application" and the scope of "other customer data" in §5.4 — only Strava can settle them.
- Garmin agreement clause numbers, the ~1,000-user Starter cap and fees come from secondary sources; confirm in the
  agreement shown during sign-up.
- Google Health API onboarding status and scope verification requirements.
- COROS and Suunto API terms are not public; fees and timelines unknown.
- Polar's v4 API and whether v3 will be deprecated.
