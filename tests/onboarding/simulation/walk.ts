// One runner's way through the onboarding, from the empty account to the plan page, through the app's real route handlers
// (HTTP in, JSON out) with the form code the page uses. Whatever the app refuses, the runner does what the app suggests;
// `problems` lists everything that must not happen: errors without a way out, suggestions that do not work, plans nobody
// should follow, pages that break.
import { addDays, format, parseISO } from 'date-fns'
import { vi } from 'vitest'
import { GET as onboardingGet, POST as onboardingPost } from '@/app/api/onboarding/route'
import { GET as consentGet, PUT as consentPut } from '@/app/api/consent/health/route'
import { DELETE as draftDelete, GET as draftsGet, POST as draftsPost, PUT as draftsPut } from '@/app/api/running/drafts/route'
import { GET as seasonGet, PUT as seasonPut } from '@/app/api/season/route'
import { GET as billingGet } from '@/app/api/billing/route'
import { GET as planGet } from '@/app/api/running/plan/route'
import { GET as engineGet } from '@/app/api/running/plan-engine/route'
import { GET as overridesGet } from '@/app/api/running/plan-overrides/route'
import { GET as pausesGet } from '@/app/api/running/plan-pauses/route'
import { GET as actualsGet } from '@/app/api/running/plan-actuals/route'
import { GET as rebuildGet } from '@/app/api/running/plan-rebuild/route'
import { GET as statsGet } from '@/app/api/running/stats/route'
import { GET as fitnessGet } from '@/app/api/running/fitness/route'
import { GET as profileGet } from '@/app/api/running/profile/route'
import { GET as workshopGet } from '@/app/api/running/workshop/route'
import { GET as baseGet } from '@/app/api/running/base-block/route'
import { goalTimeS, kmOverrides, profileInput, refusal, type ProfileForm } from '@/lib/onboarding/forms'
import { RACE_KINDS, isRaceKind, methodFor, methodsFor, raceProblem, type MethodOption, type RaceKind } from '@/lib/onboarding/race-plan'
import { longDayOf } from '@/lib/onboarding/profile'
import type { OnboardingView } from '@/lib/onboarding/store'
import type { Draft, DraftFix, DraftResult } from '@/lib/plan/generator/draft'
import { listMethodologies, listOwnBases } from '@/lib/plan/methodology/load'
import type { PlanSession } from '@/lib/plan/types'
import type { Weekday } from '@/lib/plan/athlete-profile'
import type { SeasonGoal } from '@/lib/season/goals'
import { checkDraft } from '../../plan/grid-check'
import type { SimulationDb } from './memory-db'
import type { Person, Random } from './people'
import { brokenTexts, implausible } from './plausible'

type Handler = (req: Request) => Promise<Response>
const h = (f: unknown) => f as Handler
const PLAN_PAGE: [string, Handler][] = [
  ['plan', h(planGet)], ['plan-engine', h(engineGet)], ['plan-overrides', h(overridesGet)], ['plan-pauses', h(pausesGet)], ['plan-actuals', h(actualsGet)], ['plan-rebuild', h(rebuildGet)],
  ['stats', h(statsGet)], ['fitness', h(fitnessGet)], ['profile', h(profileGet)], ['workshop', h(workshopGet)], ['base-block', h(baseGet)], ['drafts', h(draftsGet)], ['season', h(seasonGet)], ['onboarding', h(onboardingGet)],
]
const TEMPLATES = new Map([...listMethodologies().valid, ...listOwnBases().valid].map((m) => [m.id, m.params]))
const plus = (d: string, n: number) => format(addDays(parseISO(d), n), 'yyyy-MM-dd')
const GERMAN_DATE = /ab dem (\d+)\.(\d+)\.(\d{4})/

class Stuck extends Error {}
// The plan the runner went live with, for the plan score (tests/plan/score/).
export interface WalkPlan { draft: Draft; goal: SeasonGoal; templateId: string; start: string; view: OnboardingView }
export interface Walk { problems: string[]; end: string; refusals: string[]; story: string[]; plan?: WalkPlan }

export async function walk(p: Person, r: Random, userId: string, db: SimulationDb): Promise<Walk> {
  const problems: string[] = [], refusals: string[] = [], story: string[] = []
  const bad = (s: string) => { problems.push(s) }
  let end = 'steckt fest'
  let taken: WalkPlan | undefined

  // ── the browser: any 5xx, exception or answer without a readable reason is a problem ──
  async function call(name: string, f: Handler, method = 'GET', body?: unknown): Promise<{ ok: boolean; data: any; error: string }> {
    let res: Response
    try {
      res = await f(new Request(`http://runmate.test/api/${name}`, { method, ...(body === undefined ? {} : { body: JSON.stringify(body), headers: { 'Content-Type': 'application/json' } }) }))
    } catch (e) { bad(`Absturz ${method} ${name}: ${(e as Error).stack?.split('\n').slice(0, 4).join(' | ')}`); throw new Stuck() }
    const data = await res.json().catch(() => null)
    if (res.status >= 500 || data == null) { bad(`${method} ${name}: Status ${res.status}`); throw new Stuck() }
    const error = res.ok ? '' : String(data.error ?? '')
    if (!res.ok && (error.length < 10 || error === 'Ungültige Eingabe')) bad(`${method} ${name}: Fehler ohne Erklärung („${error}“)`)
    for (const t of brokenTexts(data)) bad(`${method} ${name}: ${t}`)
    return { ok: res.ok, data, error }
  }
  const view = async () => (await call('onboarding', h(onboardingGet))).data as OnboardingView
  const step = (body: unknown) => call('onboarding', h(onboardingPost), 'POST', body)
  const must = async (what: string, x: Promise<{ ok: boolean; data: any; error: string }>) => {
    const a = await x
    if (!a.ok) { bad(`${what} abgelehnt: ${a.error}`); throw new Stuck() }
    return a.data
  }

  // ── profile: corrects the field the message names, at most once per field ──
  async function profile(form: ProfileForm): Promise<void> {
    if (form.runDays.length < 2) form.runDays = r.some([1, 2, 3, 4, 5, 6, 7] as Weekday[], r.int(2, 4)).sort((a, b) => a - b)     // the button stays off until then
    const repair: [RegExp, string, () => void][] = [
      [/^HFmax fehlt|^HFmax:/, 'hrMax', () => { form.hrMax = '188' }],
      [/^Alter|Schätzung der HFmax/, 'age', () => { form.age = '41' }],
      [/^Längster Lauf/, 'longest', () => { form.longest = '' }],
      [/^Rennzeit/, 'race', () => { if (r.chance(0.5)) { form.raceDistance = ''; form.raceTime = '' } else { form.raceDistance = '10k'; form.raceTime = '55:00' } }],
      [/^Ruhepuls/, 'hrRest', () => { form.hrRest = '55' }], [/^Gewicht/, 'weight', () => { form.weight = '' }],
      [/^Zeitzone/, 'timezone', () => { form.timezone = 'Europe/Berlin' }],
      [/^Wochenkilometer|^Kilometer pro Woche/, 'weeklyKm', () => { form.weeklyKm = String(Math.max(1, Math.round(p.weekKm))) }],
    ]
    form.longRunDay = longDayOf(form.runDays, form.longRunDay)               // what the select shows
    const fixed = new Set<string>()
    for (;;) {
      const input = profileInput(form)
      const a = input.ok ? await step({ type: 'complete', step: 'profile', profile: input.value }) : { ok: false, data: null, error: input.error }
      if (a.ok) { saved(form, a.data as OnboardingView); return }
      const hit = repair.find(([re]) => re.test(a.error))
      if (!hit || fixed.has(hit[1])) { bad(`Profil: „${a.error}“ hilft nicht weiter`); throw new Stuck() }
      fixed.add(hit[1]); hit[2](); refusals.push(`Profil: ${hit[1]}`)
    }
  }
  // What was typed must be what is stored: nothing dropped in silence.
  function saved(form: ProfileForm, v: OnboardingView) {
    const n = (t: string) => { const m = /-?\d+(?:[.,]\d+)?/.exec(t); return m ? Number(m[0].replace(',', '.')) : null }
    const same = (what: string, text: string, got: number | null | undefined, eps = 0.06) => { if (text.trim() && (got == null || n(text) == null || Math.abs(got - n(text)!) > eps)) bad(`Profil: ${what} „${text}“ still als ${got} gespeichert`) }
    same('Wochenkilometer', form.weeklyKm, v.athlete?.weeklyKm); same('Längster Lauf', form.longest, v.athlete?.longestRunKm); same('Alter', form.age, v.athlete?.age)
    if (!form.hrMaxUnknown) same('HFmax', form.hrMax, v.profile?.hrMax, 0.6)
    if (!form.hrRestUnknown) same('Ruhepuls', form.hrRest, v.profile?.hrRest, 0.6)
    same('Gewicht', form.weight, v.profile?.weightKg)
    if (JSON.stringify(v.athlete?.availableDays) !== JSON.stringify(form.runDays)) bad('Profil: Lauftage anders gespeichert')
    if (v.athlete?.longRunDay !== form.longRunDay) bad(`Profil: Longrun-Tag ${form.longRunDay} angezeigt, ${v.athlete?.longRunDay} gespeichert`)
  }
  const formOf = (v: OnboardingView): ProfileForm => ({
    hrMax: v.profile?.hrMax ? String(v.profile.hrMax) : '', hrMaxUnknown: false, age: v.athlete?.age ? String(v.athlete.age) : '', hrRest: v.profile?.hrRest ? String(v.profile.hrRest) : '', hrRestUnknown: false,
    raceDistance: '', raceTime: '', keepRace: !!(v.athlete?.thresholdPaceS || v.athlete?.fiveKS), weight: v.profile?.weightKg ? String(v.profile.weightKg) : '', timezone: v.profile?.timezone ?? 'Europe/Berlin',
    weeklyKm: v.athlete?.weeklyKm != null ? String(v.athlete.weeklyKm) : '', longest: v.athlete?.longestRunKm != null ? String(v.athlete.longestRunKm).replace('.', ',') : '', experience: v.athlete?.experience ?? '',
    runDays: v.athlete?.availableDays ?? [], longRunDay: v.athlete?.longRunDay ?? 7,
  })

  // ── goal step ──
  async function race(): Promise<'live' | 'base'> {
    const own = (await call('billing', h(billingGet))).data.entitlements.features.ownMethod as boolean
    let { name, date, kind, goalTime } = p.race
    let editKm = false, currentKm = '', longestKm = '', goalId: string | undefined, templateId = ''
    let promised: string | null = null            // the last message said that this works
    let discard = p.discards
    const typedWrong = new Set<string>()
    for (let tries = 0; tries < 14; tries++) {
      const v = await view()
      const ctx = (await call('drafts', h(draftsGet))).data as { goals: SeasonGoal[]; templates: MethodOption[]; defaultStart: string; drafts: { draft: { id: string; goalId: string } }[] }
      const stored = ctx.goals.find((g) => isRaceKind(g.kind))
      if (goalId && stored?.id !== goalId) bad('Das gespeicherte Rennen ist nach dem Neuladen weg')
      goalId = stored?.id
      const today = new Intl.DateTimeFormat('sv-SE', { timeZone: v.profile?.timezone ?? 'Europe/Berlin' }).format(new Date())
      const start = ctx.defaultStart
      const kinds = RACE_KINDS.filter(([k]) => methodsFor(ctx.templates, k, start, '', own).length > 0 || k === kind)
      const askKm = editKm || (!v.hasRuns && v.athlete?.weeklyKm == null)
      if (askKm && !currentKm.trim()) currentKm = r.pick([String(p.weekKm), `${p.weekKm} km`])       // the field is required

      // What the form does for this race: calculates, or says why not.
      const attempt = async (k: RaceKind, d: string): Promise<{ problem: { text: string; fixes: DraftFix[] } | null; result?: Draft; choice?: { goalId: string; templateId: string; start: string; overrides: object }; input?: string }> => {
        const methods = methodsFor(ctx.templates, k, start, d, own)
        const method = methodFor(methods, templateId)
        const problem = raceProblem({ kind: k, date: d, start, methods, days: ctx.templates[0]?.fit.days ?? 0, tenK: kinds.some(([x]) => x === '10k') })
        if (problem) return { problem }
        if (!method) { bad(`Keine Methode und kein Hinweis für ${k} am ${d}`); throw new Stuck() }
        const time = goalTimeS(goalTime, k), km = askKm ? kmOverrides(currentKm, longestKm) : { ok: true as const, value: {} }
        if (!time.ok) return { problem: null, input: time.error }
        if (!km.ok) return { problem: null, input: km.error }
        const s = await call('season', h(seasonPut), 'PUT', { goal: { ...(goalId ? { id: goalId } : {}), kind: k, priority: 'A', name: name.trim(), date: d, confirmed: true, distanceKm: null, goalS: time.value, loops: null } })
        if (!s.ok) return { problem: null, input: s.error }
        goalId = (s.data.goals as SeasonGoal[]).find((g) => (goalId ? g.id === goalId : g.date === d && g.priority === 'A'))?.id
        if (!goalId) { bad('Das Rennen fehlt nach dem Speichern'); throw new Stuck() }
        templateId = method.id
        const choice = { goalId, templateId: method.id, start, overrides: km.value }
        const x = await must('Berechnen', call('drafts', h(draftsPost), 'POST', choice)) as DraftResult
        return x.ok ? { problem: null, result: x, choice } : { problem: refusal(x) }
      }

      if (p.race.otherMethod && !templateId) templateId = r.pick([...methodsFor(ctx.templates, kind, start, date, own).filter((m) => m.fits).map((m) => m.id), ''])
      const a = await attempt(kind, date)
      if (a.input) {
        const what = /Zielzeit/.test(a.input) ? 'Zielzeit' : /^Längster Lauf/.test(a.input) ? 'Längster' : /Kilometer/.test(a.input) ? 'Kilometer' : /Datum/.test(a.input) ? 'Datum' : null
        if (!what || typedWrong.has(what)) { bad(`Rennen: „${a.input}“ hilft nicht weiter (${kind}, ${date}, Zielzeit „${goalTime}“, km „${currentKm}“)`); throw new Stuck() }
        if (what === 'Zielzeit' && realistic(goalTime, kind)) bad(`Zielzeit „${goalTime}“ für ${kind} abgelehnt: ${a.input}`)
        typedWrong.add(what); refusals.push(`Rennen: ${what}`)
        if (what === 'Zielzeit') goalTime = ''
        if (what === 'Längster') longestKm = ''
        if (what === 'Kilometer') currentKm = '30'
        if (what === 'Datum') date = plus(today, 100)
        continue
      }
      if (a.problem) {
        if (promised) bad(`Vorschlag hält nicht (${promised}): ${kind} am ${date}, ${p.weekKm} km: ${a.problem.text}`)
        promised = null
        story.push(`${kind} ${date}: ${a.problem.text}`)
        const ways = a.problem.fixes
        refusals.push(`${kind}: ${ways.join(', ')}`)
        if (!ways.includes('base')) bad(`Kein „Ohne Ziel starten“ bei: ${a.problem.text}`)
        const says = GERMAN_DATE.exec(a.problem.text)
        const later = says ? `${says[3]}-${says[2].padStart(2, '0')}-${says[1].padStart(2, '0')}` : null
        if (later || /Das passt zu dir/.test(a.problem.text)) {
          // Everything the text promises is tried, not only the way the runner picks.
          if (later) { const x = await attempt(kind, later); if (!x.result) bad(`Vorschlag hält nicht (Datum ${later}): ${kind}, ${p.weekKm} km: ${x.problem?.text ?? x.input}`) }
          for (const [f, k] of [['half', 'half'], ['distance', '10k']] as const) if (ways.includes(f) && /Das passt zu dir/.test(a.problem.text)) { const typed = goalTime, picked = templateId; goalTime = ''; const x = await attempt(k, date); goalTime = typed; templateId = picked; if (!x.result) bad(`Vorschlag hält nicht (${k} am ${date}, ${p.weekKm} km, ${v.athlete?.availableDays.length} Tage): ${x.problem?.text ?? x.input}`) }
        }
        const way = r.pick(ways.length > 1 ? ways.filter((w) => w !== 'base' || r.chance(0.35)) : ways) ?? 'base'
        if (way === 'base') return 'base'
        if (way === 'race') { date = later ?? plus(date < today ? today : date, 56); if (later) promised = `ab dem ${later}` }
        else if (way === 'distance') { kind = '10k'; if (/Das passt zu dir/.test(a.problem.text)) promised = '10 km' }
        else if (way === 'half') { kind = 'half'; promised = 'Halbmarathon' }
        else if (way === 'weeklyKm') { editKm = true; currentKm = r.chance(0.7) ? String(Math.max(6, Math.round(p.weekKm))) : r.pick(['3', '12,5', '20 km']) }
        else if (way === 'runDays') {
          await must('Zurück zum Profil', step({ type: 'back', to: 'profile' }))
          const f = formOf(await view())
          f.runDays = [...f.runDays, ...r.some(([1, 2, 3, 4, 5, 6, 7] as Weekday[]).filter((d) => !f.runDays.includes(d)), Math.max(1, 3 - f.runDays.length))].sort((x, y) => x - y)
          const before = (await view()).athlete
          await profile(f)
          const after = (await view()).athlete
          if (before?.thresholdPaceS !== after?.thresholdPaceS || before?.fiveKS !== after?.fiveKS) bad('Umweg übers Profil hat die Rennzeit verloren')
        } else bad(`Knopf „${way}“ ohne Wirkung`)
        if (way === 'distance' || way === 'half') goalTime = ''                // as the buttons do
        continue
      }

      // ── a plan: check it, adopt it, and look at it again ──
      const d = a.result!, c = a.choice!
      const goal = { id: c.goalId, kind, priority: 'A', name: name.trim(), date, confirmed: true, distanceKm: null, goalS: null, loops: null } as SeasonGoal
      const now = d.inputs.currentKm.value ?? 0
      const label = `${kind} ${c.templateId} ${now} km, ${v.athlete!.availableDays.length} Tage, ${d.days.weeks.length} Wo`
      story.push(label)
      if (process.env.SIM_ONLY) for (const w of d.days.weeks) story.push(`${w.start} ${w.km} km: ${d.workouts.sessions.filter((x) => x.date >= w.start && x.date <= w.end).map((x) => (x.type === 'rest' ? '–' : `${x.type} ${x.km}`)).join(', ')}`)
      for (const x of implausible(d, { today, raceDate: date, runDays: v.athlete!.availableDays, weekKm: now, longestKm: d.inputs.longest30Source === 'estimate' ? null : d.inputs.longest30Km.value })) bad(`Plan (${label}): ${x}`)
      for (const x of checkDraft(d, { goal, template: TEMPLATES.get(c.templateId)!, start: c.start, profile: v.athlete, measured: {} as never })) if (!x.startsWith('Form · ')) bad(`Plan (${label}): ${x}`)
      const old = ctx.drafts.find((x) => x.draft.goalId === c.goalId)?.draft.id
      const draft = (await must('Entwurf speichern', call('drafts', h(draftsPut), 'PUT', { draft: { ...c, ...(old ? { id: old } : {}) } }))).draft as { id: string }
      await must('Plan übernehmen', call('drafts', h(draftsPost), 'POST', { action: 'live', draftId: draft.id }))
      if (r.chance(0.1)) {                            // double click
        const again = await call('drafts', h(draftsPost), 'POST', { action: 'live', draftId: draft.id })
        if (again.ok) bad('Doppelklick übernimmt den Plan zweimal')
      }
      const live = (await view()).live
      if (live.length !== 1) bad(`${live.length} Pläne live statt einem`)
      const plan = (await call('plan', h(planGet))).data as PlanSession[]
      const shown = new Map(plan.map((s) => [s.date, s]))
      for (const s of d.workouts.sessions) { const got = shown.get(s.date); if (!got || got.type !== s.type || (got.km ?? 0) !== (s.km ?? 0)) { bad(`Plan (${label}): ${s.date} zeigt ${got?.type} ${got?.km} statt ${s.type} ${s.km}`); break } }
      if (discard) {
        discard = false; story.push('verworfen')
        await must('Plan verwerfen', call('drafts', h(draftsPost), 'POST', { action: 'offline', blockId: live[0].id }))
        if ((await view()).live.length) bad('Verworfener Plan ist noch live')
        if (r.chance(0.5)) await must('Entwurf löschen', call(`drafts?id=${draft.id}`, h(draftDelete), 'DELETE'))
        continue
      }
      await must('Weiter nach dem Plan', step({ type: 'complete', step: 'goal' }))
      end = `Plan ${kind}`
      taken = { draft: d, goal, templateId: c.templateId, start: c.start, view: v }
      return 'live'
    }
    bad(`Sackgasse: nach 14 Versuchen kein Plan. ${story.slice(-3).join(' || ')}`)
    throw new Stuck()
  }

  async function planPage(when: string) {
    for (const [name, f] of PLAN_PAGE) { const a = await call(name, f); if (!a.ok) bad(`${when}: ${name} antwortet mit Fehler „${a.error}“`) }
  }

  try {
    let v = await view()
    if (v.current !== 'consent') bad(`beginnt mit ${v.current}`)
    const early = await step({ type: 'complete', step: 'consent' })
    if (early.ok) bad('Ohne Einwilligung weitergekommen')
    const consent = (await call('consent/health', h(consentGet))).data
    await must('Einwilligung', call('consent/health', h(consentPut), 'PUT', { version: consent.current, consent: true }))
    await must('Weiter nach der Einwilligung', step({ type: 'complete', step: 'consent' }))
    await profile({ ...p.form, runDays: [...p.form.runDays] })
    if (p.runs.length) {
      await db.addRuns(p.runs.map((x, i) => ({ user_id: userId, id: `${userId}-${i}`, source: 'file', source_activity_id: `${i}`, type: 'Run', sport_type: x.race ? 'Race' : 'Run', workout_type: x.race ? 1 : 0, name: 'Lauf',
        distance_m: Math.round(x.km * 1000), duration_s: Math.round(x.km * x.paceS), average_pace_s_per_km: x.paceS, date: x.date, started_at: Math.floor(Date.parse(`${x.date}T07:00:00Z`) / 1000), has_detailed_data: false, has_streams: false, synced_at: 0 })))
      await must('Weiter nach dem Import', step({ type: 'complete', step: 'source' }))
    } else {
      if (r.chance(0.2) && (await step({ type: 'complete', step: 'source' })).ok) bad('Ohne Quelle auf „Weiter“ durchgekommen')
      await must('Quelle überspringen', step({ type: 'skip', step: 'source' }))
    }
    if (p.wants === 'base' || (await race()) === 'base') {
      const a = await must('Ohne Ziel starten', step({ type: 'skip', step: 'goal' })) as OnboardingView
      const plan = (await call('plan', h(planGet))).data as PlanSession[]
      const runs = plan.filter((s) => s.type !== 'rest' && (s.km ?? 0) > 0)
      const days = a.athlete!.availableDays
      if (!runs.length) bad(`Grundlage ohne einen einzigen Lauf (${a.athlete?.weeklyKm} km, ${days.length} Tage)`)
      for (const s of runs) if (!days.includes(((new Date(`${s.date}T12:00:00Z`).getUTCDay() + 6) % 7 + 1) as Weekday)) { bad(`Grundlage: ${s.date} ist kein Lauftag`); break }
      const first = runs.filter((s) => s.date < plus(a.baseStart!, 7)).reduce((t, s) => t + s.km!, 0)
      if (!a.hasRuns && a.athlete?.weeklyKm != null && first > Math.max(a.athlete.weeklyKm * 1.2, a.athlete.weeklyKm + 3, 6)) bad(`Grundlage beginnt mit ${first} km bei ${a.athlete.weeklyKm} km heute`)
      if (!a.hasRuns && a.athlete?.weeklyKm && first < Math.min(a.athlete.weeklyKm, days.length * Math.min(20, a.athlete.longestRunKm ?? 20)) * 0.6) bad(`Grundlage beginnt mit nur ${first} km bei ${a.athlete.weeklyKm} km heute (${days.length} Tage)`)
      const top = Math.max(0, ...runs.map((s) => s.km!))
      if (top > 32) bad(`Grundlage mit ${top} km am Stück (${a.athlete?.weeklyKm} km, ${days.length} Tage)`)
      end = 'Grundlage'
    }
    v = await must('Zum Plan', step({ type: 'finish' })) as OnboardingView
    if (!v.state.completedAt) bad('Einrichtung nicht abgeschlossen')
    await planPage('Planseite')
    // … and still later: some day within the plan, without a single run recorded.
    vi.setSystemTime(Date.now() + r.int(1, 100) * 86_400_000)
    await planPage('Planseite später')
  } catch (e) {
    if (!(e instanceof Stuck)) bad(`Fehler in der Simulation: ${(e as Error).stack?.split('\n').slice(0, 4).join(' | ')}`)
    end = 'steckt fest'
  }
  return { problems, end, refusals, story, plan: taken }
}

// A goal time a person would mean seriously for this distance: 3:00 to 11:00 min/km, in one of the two usual spellings.
function realistic(text: string, kind: RaceKind): boolean {
  const n = text.trim().split(':').map(Number)
  if (n.some(Number.isNaN) || n.length < 2 || n.length > 3 || !/:\d\d$/.test(text.trim())) return false
  const km = { '10k': 10, half: 21.0975, marathon: 42.195 }[kind]
  const ok = (s: number) => s / km >= 180 && s / km <= 510 && s <= 6 * 3600
  return n.length === 3 ? ok(n[0] * 3600 + n[1] * 60 + n[2]) : ok(n[0] * 3600 + n[1] * 60) || ok(n[0] * 60 + n[1])
}
