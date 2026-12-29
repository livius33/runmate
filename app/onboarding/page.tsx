'use client'

// Einrichten (Phase 5): consent (hosted only) → profile → data source → goal and first plan, or a base block without a
// goal. Every step is saved on the server (/api/onboarding), so a reload or a later visit resumes at the same step.
// The source and goal steps reuse the Settings cards and the plan generator's routes (/api/season, /api/running/drafts).
import { useEffect, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { format, parseISO } from 'date-fns'
import { de } from 'date-fns/locale'
import { Check, ChevronLeft } from 'lucide-react'
import { cn } from '@/lib/utils'
import { Card } from '@/components/plan/ui'
import { HealthConsentCard } from '@/components/settings/HealthConsentCard'
import { GarminSource } from '@/components/settings/GarminSource'
import { HealthCard } from '@/components/settings/HealthCard'
import { ImportCard } from '@/components/settings/ImportCard'
import { useEntitlements } from '@/components/billing/Entitlements'
import { SKIPPABLE, STEP_LABEL } from '@/lib/onboarding/flow'
import { HRMAX_AGE, RACE_LABEL, MIN_RUN_DAYS, RUN_DAYS_HINT, TWO_DAYS_NOTE, estimateHrMax, longDayOf, type ProfileInput, type RaceDistance } from '@/lib/onboarding/profile'
import type { OnboardingView } from '@/lib/onboarding/store'
import { EXPERIENCE_LABEL, WEEKDAYS, type Experience, type Weekday } from '@/lib/plan/athlete-profile'
import type { HealthConsentStatus } from '@/lib/legal/consent-text'
import type { SourcesResponse } from '@/lib/sources/types'
import type { DraftFix, DraftResult } from '@/lib/plan/generator/draft'
import { RACE_KINDS, dmy, isRaceKind, methodFor, methodsFor, raceProblem, type MethodOption, type Problem, type RaceKind } from '@/lib/onboarding/race-plan'
import { RACE_KM, fmtPace } from '@/lib/plan/generator/paces'
import { clockText, type SeasonGoal } from '@/lib/season/goals'
import { BASE_START_KM } from '@/lib/plan/generator/low-volume'
import { goalTimeS, kmOverrides, profileInput, refusal } from '@/lib/onboarding/forms'

type View = OnboardingView & { notes?: string[] }
const box = 'w-full rounded-lg border border-border bg-background px-3 py-2 text-sm tabular-nums outline-none focus:border-foreground/60'
const primary = 'rounded-lg bg-brand px-4 py-2 text-sm font-medium text-white disabled:opacity-50'
const secondary = 'rounded-lg border border-border px-4 py-2 text-sm font-medium hover:bg-secondary disabled:opacity-50'
const longDate = (d: string) => format(parseISO(d), 'EEEE, d. MMMM yyyy', { locale: de })

async function post(body: unknown): Promise<View> {
  const r = await fetch('/api/onboarding', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
  const d = await r.json().catch(() => ({}))
  // The middleware answers a request without a valid session with a 404 page, not with JSON.
  if (!r.ok) throw new Error(d.error ?? (r.status === 401 || r.status === 404 ? EXPIRED : FAILED))
  return d as View
}

const FAILED = 'Das hat nicht geklappt, der Fehler liegt bei runmate. Versuche es noch einmal; deine bisherigen Schritte sind gespeichert.'
const EXPIRED = 'Deine Anmeldung ist abgelaufen. Lade die Seite neu und melde dich wieder an.'
async function load<T>(url: string): Promise<T> {
  const r = await fetch(url)
  const d = await r.json().catch(() => null)
  if (!r.ok || !d) throw new Error(d?.error ?? (r.status === 401 || r.status === 404 ? EXPIRED : 'Laden fehlgeschlagen. Prüfe deine Verbindung und versuche es noch einmal.'))
  return d as T
}

function LoadError({ error, retry }: { error: Error; retry: () => void }) {
  return (
    <div className="space-y-3 text-sm">
      <p className="text-red-600">{error.message}</p>
      <button onClick={retry} className={secondary}>Noch einmal versuchen</button>
    </div>
  )
}

export default function OnboardingPage() {
  const qc = useQueryClient()
  const { data: view, error: loadError, refetch } = useQuery<View>({ queryKey: ['onboarding'], queryFn: () => load<View>('/api/onboarding') })
  const [notes, setNotes] = useState<string[]>([])
  const step = useMutation({
    mutationFn: post,
    onSuccess: (v) => { qc.setQueryData(['onboarding'], v); setNotes(v.notes ?? []); window.scrollTo({ top: 0 }) },
  })
  const finish = useMutation({ mutationFn: () => post({ type: 'finish' }), onSuccess: () => { window.location.href = '/plan' } })
  if (!view && loadError) return <LoadError error={loadError as Error} retry={() => refetch()} />
  if (!view) return <p className="text-sm text-muted-foreground">Lädt…</p>
  const send = (body: unknown) => step.mutate(body)
  const current = view.current
  const index = current ? view.steps.indexOf(current) : view.steps.length

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold tracking-tight">Willkommen bei runmate</h1>
        <p className="mt-1 text-sm text-muted-foreground">Ein paar Schritte, dann steht dein erster Plan. Alles lässt sich später in den Einstellungen ändern.</p>
      </div>
      <ol className="flex flex-wrap gap-2 text-xs" aria-label="Fortschritt">
        {view.steps.map((s, i) => {
          const done = view.state.done.includes(s), skipped = view.state.skipped.includes(s)
          return (
            <li key={s} aria-current={s === current ? 'step' : undefined}
              className={cn('flex items-center gap-1.5 rounded-full border px-3 py-1',
                s === current ? 'border-brand bg-brand-soft font-medium text-brand' : done ? 'border-border text-foreground' : 'border-border text-muted-foreground')}>
              {done ? <Check className="h-3.5 w-3.5 text-teal" /> : <span className="tabular-nums">{i + 1}</span>}
              {i < index && s !== 'consent' ? <button onClick={() => send({ type: 'back', to: s })} disabled={step.isPending} className="underline-offset-2 hover:underline">{STEP_LABEL[s]}</button> : STEP_LABEL[s]}{skipped ? ' · übersprungen' : SKIPPABLE.includes(s) ? ' · optional' : ''}
            </li>
          )
        })}
      </ol>
      {notes.map((n) => <p key={n} className="rounded-xl border border-border bg-muted/40 px-4 py-3 text-sm">{n}</p>)}

      {current === 'consent' && <ConsentStep onNext={() => send({ type: 'complete', step: 'consent' })} />}
      {current === 'profile' && <ProfileStep view={view} busy={step.isPending} onSave={(profile) => send({ type: 'complete', step: 'profile', profile })} />}
      {current === 'source' && <SourceStep busy={step.isPending} onNext={() => send({ type: 'complete', step: 'source' })} onSkip={() => send({ type: 'skip', step: 'source' })} />}
      {current === 'goal' && <GoalStep view={view} busy={step.isPending} onLive={() => send({ type: 'complete', step: 'goal' })} onBase={() => send({ type: 'skip', step: 'goal' })} onProfile={() => send({ type: 'back', to: 'profile' })} />}
      {!current && <DoneStep view={view} busy={finish.isPending} onFinish={() => finish.mutate()} />}

      {(step.error ?? finish.error) && <p className="text-sm text-red-600">{((step.error ?? finish.error) as Error).message}</p>}
      {index > 0 && (
        <button onClick={() => send({ type: 'back' })} disabled={step.isPending} className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
          <ChevronLeft className="h-4 w-4" /> Zurück
        </button>
      )}
    </div>
  )
}

// ─── 1 Einwilligung (hosted only) ─────────────────────────────────────────────

function ConsentStep({ onNext }: { onNext: () => void }) {
  const { data } = useQuery<HealthConsentStatus>({ queryKey: ['health-consent'], queryFn: () => fetch('/api/consent/health').then((r) => r.json()) })
  return (
    <div className="space-y-4">
      <p className="text-sm text-muted-foreground">
        runmate arbeitet mit Herzfrequenz, Schlaf und Gewicht – das sind Gesundheitsdaten. Dafür brauchen wir deine
        ausdrückliche Einwilligung, getrennt von den AGB. Du kannst sie jederzeit in den Einstellungen widerrufen.
      </p>
      <HealthConsentCard />
      <button onClick={onNext} disabled={!data?.granted} className={primary}>Weiter</button>
    </div>
  )
}

// ─── 2 Profil ─────────────────────────────────────────────────────────────────

const browserTimeZone = () => { try { return Intl.DateTimeFormat().resolvedOptions().timeZone } catch { return 'Europe/Berlin' } }

function ProfileStep({ view, busy, onSave }: { view: View; busy: boolean; onSave: (p: ProfileInput) => void }) {
  const [error, setError] = useState<string | null>(null)
  const u = view.profile, a = view.athlete
  const [hrMax, setHrMax] = useState(u?.hrMax ? String(u.hrMax) : '')
  const [hrMaxUnknown, setHrMaxUnknown] = useState(false)
  const [age, setAge] = useState(a?.age ? String(a.age) : '')
  const [hrRest, setHrRest] = useState(u?.hrRest ? String(u.hrRest) : '')
  const [hrRestUnknown, setHrRestUnknown] = useState(false)
  const [raceDistance, setRaceDistance] = useState<RaceDistance | ''>('')
  const storedRace = !!(a?.thresholdPaceS || a?.fiveKS)
  const [raceTouched, setRaceTouched] = useState(false)
  const [raceTime, setRaceTime] = useState('')
  const [weight, setWeight] = useState(u?.weightKg ? String(u.weightKg) : '')
  const [timezone, setTimezone] = useState(u?.timezone ?? browserTimeZone())
  const [weeklyKm, setWeeklyKm] = useState(a?.weeklyKm != null ? String(a.weeklyKm) : '')
  const [longest, setLongest] = useState(a?.longestRunKm != null ? String(a.longestRunKm).replace('.', ',') : '')
  const [experience, setExperience] = useState<Experience | ''>(a?.experience ?? '')
  const [runDays, setRunDays] = useState<Weekday[]>(a?.availableDays ?? [1, 2, 4, 6, 7])
  const [longRunDay, setLongRunDay] = useState<Weekday>(a?.longRunDay ?? 7)
  const ageN = age.trim() ? Number(age) : null
  const guess = hrMaxUnknown || !hrMax.trim()      // an empty HFmax is estimated from the age as well
  const estimate = hrMaxUnknown && ageN != null && ageN >= HRMAX_AGE[0] && ageN <= HRMAX_AGE[1] ? estimateHrMax(ageN) : null
  const toggle = (d: Weekday) => setRunDays((x) => (x.includes(d) ? x.filter((y) => y !== d) : [...x, d].sort()))
  const submit = () => {
    // Untouched, the race stored earlier stays; opening this step again must not lose it.
    const r = profileInput({ hrMax, hrMaxUnknown, age, hrRest, hrRestUnknown, raceDistance, raceTime, keepRace: storedRace && !raceTouched, weight, timezone, weeklyKm, longest, experience, runDays, longRunDay: longDayOf(runDays, longRunDay) })
    setError(r.ok ? null : r.error)
    if (r.ok) onSave(r.value)
  }
  return (
    <Card title="Dein Profil">
      <form className="grid gap-5" onSubmit={(e) => { e.preventDefault(); submit() }}>
        <fieldset className="grid gap-3 sm:grid-cols-2">
          <legend className="mb-2 text-xs font-medium uppercase tracking-wider text-muted-foreground">Puls</legend>
          {/* The checkbox has its own label: inside the field's label a click on its text would focus the field instead. */}
          <div className="grid content-start gap-1 text-sm">
            <label className="grid gap-1">HFmax (Schläge/min)
              <input inputMode="numeric" className={box} value={hrMaxUnknown ? (estimate ? `≈ ${estimate}` : '') : hrMax} disabled={hrMaxUnknown}
                onChange={(e) => setHrMax(e.target.value)} placeholder="z. B. 188" />
            </label>
            <label className="flex items-center gap-1.5 text-xs text-muted-foreground">
              <input type="checkbox" checked={hrMaxUnknown} onChange={(e) => setHrMaxUnknown(e.target.checked)} /> weiß ich nicht – aus dem Alter schätzen
            </label>
          </div>
          <label className="grid content-start gap-1 text-sm">Alter{guess ? ' (für die Schätzung)' : ' (optional)'}
            <input inputMode="numeric" className={box} value={age} onChange={(e) => setAge(e.target.value)} required={guess} />
            {guess && <span className="text-xs text-muted-foreground">Ohne HFmax schätzen wir sie: 208 − 0,7 × Alter (±10 Schläge). Ein eigener Wert aus einem Feldtest oder Rennen ist besser.</span>}
          </label>
          <div className="grid content-start gap-1 text-sm">
            <label className="grid gap-1">Ruhepuls
              <input inputMode="numeric" className={box} value={hrRestUnknown ? '' : hrRest} disabled={hrRestUnknown} onChange={(e) => setHrRest(e.target.value)} placeholder="morgens im Bett, z. B. 52" />
            </label>
            <label className="flex items-center gap-1.5 text-xs text-muted-foreground">
              <input type="checkbox" checked={hrRestUnknown} onChange={(e) => setHrRestUnknown(e.target.checked)} /> weiß ich nicht – Beispielwert nutzen (markiert)
            </label>
          </div>
          <label className="grid gap-1 text-sm">Gewicht in kg (optional)
            <input inputMode="decimal" className={box} value={weight} onChange={(e) => setWeight(e.target.value)} />
            <span className="text-xs text-muted-foreground">Nur für die Kohlenhydrat-Mengen vor dem Rennen.</span>
          </label>
        </fieldset>

        <fieldset className="grid gap-3 sm:grid-cols-2">
          <legend className="mb-2 text-xs font-medium uppercase tracking-wider text-muted-foreground">Form</legend>
          <label className="grid gap-1 text-sm">Bestzeit oder letztes Rennen (optional)
            <select className={box} value={raceDistance} onChange={(e) => { setRaceDistance(e.target.value as RaceDistance | ''); setRaceTouched(true) }}>
              {storedRace && !raceTouched && <option value="">gespeichert – unverändert lassen</option>}
              {(!storedRace || raceTouched) && <option value="">keins</option>}
              {(Object.keys(RACE_LABEL) as RaceDistance[]).map((d) => <option key={d} value={d}>{RACE_LABEL[d]}</option>)}
            </select>
          </label>
          <label className="grid gap-1 text-sm">Zeit
            <input className={box} value={raceTime} onChange={(e) => setRaceTime(e.target.value)} placeholder="h:mm:ss oder mm:ss" disabled={!raceDistance} required={!!raceDistance} />
            <span className="text-xs text-muted-foreground">Daraus schätzen wir dein Schwellentempo. Ohne Zeit kommen die Trainingstempi aus deiner Zielzeit oder werden geschätzt.</span>
          </label>
          <label className="grid gap-1 text-sm">Kilometer pro Woche zurzeit
            <input inputMode="decimal" className={box} value={weeklyKm} onChange={(e) => setWeeklyKm(e.target.value)} placeholder="z. B. 35" />
          </label>
          <label className="grid gap-1 text-sm">Längster Lauf der letzten 4 Wochen (optional)
            <input inputMode="decimal" className={box} value={longest} onChange={(e) => setLongest(e.target.value)} placeholder="in km, z. B. 12" />
            <span className="text-xs text-muted-foreground">Von dort wächst dein Longrun, solange runmate noch keine Läufe von dir kennt.</span>
          </label>
          <label className="grid gap-1 text-sm">Lauferfahrung
            <select className={box} value={experience} onChange={(e) => setExperience(e.target.value as Experience | '')}>
              <option value="">keine Angabe</option>
              {(Object.keys(EXPERIENCE_LABEL) as Experience[]).map((x) => <option key={x} value={x}>{EXPERIENCE_LABEL[x].label} ({EXPERIENCE_LABEL[x].description})</option>)}
            </select>
          </label>
        </fieldset>

        <fieldset className="grid gap-3">
          <legend className="mb-2 text-xs font-medium uppercase tracking-wider text-muted-foreground">Woche</legend>
          <div className="flex flex-wrap gap-1.5" role="group" aria-label="Lauftage">
            {WEEKDAYS.map(({ d, short }) => (
              <button key={d} type="button" onClick={() => toggle(d)} aria-pressed={runDays.includes(d)}
                className={cn('w-11 rounded-lg border py-1.5 text-sm', runDays.includes(d) ? 'border-brand bg-brand-soft font-medium text-brand' : 'border-border text-muted-foreground')}>{short}</button>
            ))}
          </div>
          <label className="grid gap-1 text-sm sm:max-w-xs">Longrun am
            <select className={box} value={longDayOf(runDays, longRunDay)} onChange={(e) => setLongRunDay(Number(e.target.value) as Weekday)}>
              {WEEKDAYS.filter((w) => runDays.includes(w.d)).map((w) => <option key={w.d} value={w.d}>{w.long}</option>)}
            </select>
          </label>
          <label className="grid gap-1 text-sm sm:max-w-xs">Zeitzone
            <input className={box} value={timezone} onChange={(e) => setTimezone(e.target.value)} />
            <span className="text-xs text-muted-foreground">Von deinem Browser übernommen; bestimmt, wann für dich „heute“ ist.</span>
          </label>
        </fieldset>
        {runDays.length === MIN_RUN_DAYS && <p className="text-xs text-muted-foreground">{TWO_DAYS_NOTE}</p>}
        {runDays.length < MIN_RUN_DAYS && <p className="text-sm text-red-600">{RUN_DAYS_HINT}</p>}
        {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
        <button type="submit" disabled={busy || runDays.length < MIN_RUN_DAYS} className={cn(primary, 'w-fit')}>Speichern und weiter</button>
      </form>
    </Card>
  )
}

// ─── 3 Datenquelle (optional) ─────────────────────────────────────────────────

function SourceStep({ busy, onNext, onSkip }: { busy: boolean; onNext: () => void; onSkip: () => void }) {
  const { data } = useQuery<SourcesResponse>({ queryKey: ['sources'], queryFn: () => fetch('/api/sources').then((r) => r.json()) })
  const sources = data?.sources ?? []
  const pull = sources.filter((s) => s.available && s.capabilities.mode === 'pull')
  const otherRunSource = sources.some((s) => s.id !== 'apple-health' && s.available && s.capabilities.runs && s.capabilities.mode !== 'upload' && s.status.connected)
  return (
    <div className="space-y-4">
      <p className="text-sm text-muted-foreground">
        Woher sollen deine Läufe kommen? Verbinde eine Quelle oder lade Dateien hoch (z. B. den Garmin-Export). Mit deinen
        bisherigen Läufen misst runmate deinen aktuellen Umfang, statt ihn zu schätzen. Das geht auch später in den Einstellungen.
      </p>
      {pull.map((s) => <GarminSource key={s.id} source={s} />)}
      <HealthCard otherRunSource={otherRunSource} />
      <ImportCard />
      <div className="flex flex-wrap gap-2">
        <button onClick={onNext} disabled={busy} className={primary}>Weiter</button>
        <button onClick={onSkip} disabled={busy} className={secondary}>Überspringen</button>
      </div>
    </div>
  )
}

// ─── 4 Ziel und erster Plan (optional: Grundlage ohne Ziel) ───────────────────

type DraftsCtx = { goals: SeasonGoal[]; templates: MethodOption[]; defaultStart: string; drafts: { draft: { id: string; goalId: string } }[] }

async function json<T>(url: string, method: string, body?: unknown): Promise<T> {
  const r = await fetch(url, { method, headers: { 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined })
  const d = await r.json().catch(() => ({}))
  if (!r.ok) throw new Error(d.error ?? (r.status === 401 || r.status === 404 ? EXPIRED : FAILED))
  return d as T
}

type GoalProps = { view: View; busy: boolean; onLive: () => void; onBase: () => void; onProfile: () => void }

// What is typed in the race form, saved or not: a detour to the profile ("Lauftag hinzufügen") must not lose it.
interface RaceInput { name: string; date: string; kind: RaceKind; goalTime: string; currentKm: string; longestKm: string; editKm: boolean }
const RACE_INPUT = ['onboarding-race-input']

function GoalStep(props: GoalProps) {
  const { view, busy, onLive, onBase } = props
  const qc = useQueryClient()
  // Always fresh when the step opens: the profile, the runs or the race may have changed in the meantime.
  const ctx = useQuery<DraftsCtx>({ queryKey: ['drafts'], queryFn: () => load<DraftsCtx>('/api/running/drafts'), staleTime: 0, gcTime: 0 })
  // A race saved before (an earlier try, a reload) is opened again instead of standing in the way of a new one.
  const saved = ctx.data?.goals.find((g) => isRaceKind(g.kind)) ?? null
  const [picked, setPicked] = useState<'race' | 'base' | null>(null)
  const mode = picked ?? (saved || qc.getQueryData(RACE_INPUT) ? 'race' : null)
  const discard = useMutation({
    mutationFn: () => json('/api/running/drafts', 'POST', { action: 'offline', blockId: view.live[0].id }),
    onSuccess: () => Promise.all([qc.invalidateQueries({ queryKey: ['onboarding'] }), qc.invalidateQueries({ queryKey: ['drafts'] })]),
  })

  if (view.live.length) {
    return (
      <Card title="Dein Plan ist live">
        <p className="text-sm">{view.live[0].name}: ab {longDate(view.live[0].planStart)}.</p>
        <div className="mt-4 flex flex-wrap gap-2">
          <button onClick={onLive} disabled={busy || discard.isPending} className={primary}>Weiter</button>
          <button onClick={() => discard.mutate()} disabled={busy || discard.isPending} className={secondary}>Plan verwerfen und neu wählen</button>
        </div>
        {discard.error && <p className="mt-3 text-sm text-red-600">{(discard.error as Error).message}</p>}
      </Card>
    )
  }
  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-2">
        <button onClick={() => setPicked('race')} aria-pressed={mode === 'race'}
          className={cn('rounded-2xl border p-4 text-left', mode === 'race' ? 'border-brand bg-brand-soft' : 'border-border bg-card')}>
          <span className="block text-sm font-semibold">Auf ein Rennen hin</span>
          <span className="mt-1 block text-xs text-muted-foreground">Rennen eintragen, mit oder ohne Zielzeit; runmate rechnet den Plan bis zum Renntag, passend zu deinen Lauftagen.</span>
        </button>
        <button onClick={() => setPicked('base')} aria-pressed={mode === 'base'}
          className={cn('rounded-2xl border p-4 text-left', mode === 'base' ? 'border-brand bg-brand-soft' : 'border-border bg-card')}>
          <span className="block text-sm font-semibold">Erstmal ohne Ziel</span>
          <span className="mt-1 block text-xs text-muted-foreground">Grundlage: lockere Wochen auf deinem Niveau, eine Schlüsseleinheit, jede vierte Woche leichter.</span>
        </button>
      </div>

      {mode === 'base' && (
        <Card title="Grundlage ohne Ziel">
          <p className="text-sm text-muted-foreground">
            Ab {longDate(view.nextMonday)} plant runmate immer vier Wochen voraus: Umfang auf dem Niveau deiner letzten
            Wochen{view.hasRuns ? '' : ` (bis Läufe da sind: ${Math.max(view.athlete?.weeklyKm ?? 30, BASE_START_KM)} km${view.athlete?.weeklyKm != null ? ' aus deinem Profil' : ' als Annahme'})`}, nur langsam mehr.
            Sobald du ein Rennen anlegst und einen Plan übernimmst, löst er die Grundlage ab.
          </p>
          <button onClick={onBase} disabled={busy} className={cn(primary, 'mt-4')}>Grundlage starten</button>
        </Card>
      )}
      {mode === 'race' && (ctx.data ? <RaceForm {...props} ctx={ctx.data} saved={saved} />
        : ctx.error ? <LoadError error={ctx.error as Error} retry={() => ctx.refetch()} /> : <p className="text-sm text-muted-foreground">Lädt…</p>)}
    </div>
  )
}

// One form, one button. The race is saved (or updated) and the plan calculated together, so the method always belongs to
// the race on screen; every change afterwards drops the old preview.
function RaceForm({ view, busy, onLive, onBase, onProfile, ctx, saved }: GoalProps & { ctx: DraftsCtx; saved: SeasonGoal | null }) {
  const { features } = useEntitlements()
  const qc = useQueryClient()
  const [goalId, setGoalId] = useState(saved?.id)
  const [typed] = useState(() => qc.getQueryData<RaceInput>(RACE_INPUT))
  const [name, setName] = useState(typed?.name ?? saved?.name ?? '')
  const [date, setDate] = useState(typed?.date ?? saved?.date ?? '')
  const [kind, setKind] = useState<RaceKind>(typed ? typed.kind : saved && isRaceKind(saved.kind) ? saved.kind : 'half')
  const [goalTime, setGoalTime] = useState(typed?.goalTime ?? clockText(saved?.goalS ?? null))
  const [templateId, setTemplateId] = useState('')
  const [currentKm, setCurrentKm] = useState(typed?.currentKm ?? '')
  const [longestKm, setLongestKm] = useState(typed?.longestKm ?? '')
  const [editKm, setEditKm] = useState(typed?.editKm ?? false)
  useEffect(() => { qc.setQueryData<RaceInput>(RACE_INPUT, { name, date, kind, goalTime, currentKm, longestKm, editKm }) }, [qc, name, date, kind, goalTime, currentKm, longestKm, editKm])
  const start = ctx.defaultStart
  const kinds = RACE_KINDS.filter(([k]) => methodsFor(ctx.templates, k, start, '', features.ownMethod).length > 0 || k === kind)
  const methods = methodsFor(ctx.templates, kind, start, date, features.ownMethod)
  const method = methodFor(methods, templateId)
  const problem = raceProblem({ kind, date, start, methods, days: ctx.templates[0]?.fit.days ?? 0, tenK: kinds.some(([k]) => k === '10k') })
  const [pickMethod, setPickMethod] = useState(false)
  const askKm = editKm || (!view.hasRuns && view.athlete?.weeklyKm == null)

  const calculate = useMutation({
    mutationFn: async () => {
      const time = goalTimeS(goalTime, kind)
      if (!time.ok) throw new Error(time.error)
      const typedKm = askKm ? kmOverrides(currentKm, longestKm) : { ok: true as const, value: {} }
      if (!typedKm.ok) throw new Error(typedKm.error)
      const goal = { ...(goalId ? { id: goalId } : {}), kind, priority: 'A', name: name.trim(), date, confirmed: saved?.confirmed ?? true, distanceKm: null, goalS: time.value, loops: null }
      const r = await json<{ goals: SeasonGoal[] }>('/api/season', 'PUT', { goal })
      const stored = r.goals.find((x) => (goalId ? x.id === goalId : x.date === date && x.priority === 'A'))
      if (!stored) throw new Error(FAILED)
      const id = stored.id
      setGoalId(id)
      // Keep the method: another one could fit first on the date runmate suggests, and the suggestion was made for this one.
      setTemplateId(method!.id)
      // Leaving this step and coming back must show the race as saved last, not as first loaded.
      qc.setQueryData<DraftsCtx>(['drafts'], (c) => c && { ...c, goals: [stored, ...c.goals.filter((g) => g.id !== id)] })
      const choice = { goalId: id, templateId: method!.id, start, overrides: typedKm.value }
      return { choice, result: await json<DraftResult>('/api/running/drafts', 'POST', choice) }
    },
  })
  const goLive = useMutation({
    mutationFn: async () => {
      const { choice } = calculate.data!
      const old = ctx.drafts.find((d) => d.draft.goalId === choice.goalId)?.draft.id
      const { draft } = await json<{ draft: { id: string } }>('/api/running/drafts', 'PUT', { draft: { ...choice, ...(old ? { id: old } : {}) } })
      await json('/api/running/drafts', 'POST', { action: 'live', draftId: draft.id })
    },
    onSuccess: onLive,
  })
  const change = <T,>(set: (v: T) => void) => (v: T) => { set(v); calculate.reset(); goLive.reset() }
  // The goal time belonged to the longer race.
  const switchTo = (k: RaceKind) => { change(setKind)(k); setGoalTime('') }
  const result = calculate.data?.result
  const failed = refusal(result)
  const error = (calculate.error ?? goLive.error) as Error | null
  const pending = calculate.isPending || goLive.isPending || busy

  return (
    <Card title="Dein Rennen">
      <form onSubmit={(e) => { e.preventDefault(); goLive.reset(); calculate.mutate() }}>
        <fieldset disabled={pending} className="grid gap-3 sm:grid-cols-2">
          <label className="grid content-start gap-1 text-sm">Name<input className={box} value={name} onChange={(e) => change(setName)(e.target.value)} maxLength={40} required placeholder="z. B. Herbst-Halbmarathon" /></label>
          <label className="grid content-start gap-1 text-sm">Datum<input id="race-date" type="date" className={box} value={date} onChange={(e) => change(setDate)(e.target.value)} required /></label>
          <label className="grid content-start gap-1 text-sm">Distanz
            <select className={box} value={kind} onChange={(e) => change(setKind)(e.target.value as RaceKind)}>
              {kinds.map(([k, label]) => <option key={k} value={k}>{label}</option>)}
            </select>
          </label>
          <label className="grid content-start gap-1 text-sm">Zielzeit (optional)
            <input className={box} value={goalTime} onChange={(e) => change(setGoalTime)(e.target.value)} placeholder={kind === '10k' ? 'z. B. 52:30' : kind === 'half' ? 'z. B. 1:55:00' : 'z. B. 4:10:00'} />
            <span className="text-xs text-muted-foreground">Leer: runmate schätzt sie aus deinen Läufen und deinem Profil.</span>
          </label>
          {method && !problem && !pickMethod && (
            <div className="grid gap-1 text-xs text-muted-foreground sm:col-span-2">
              <p>
                Trainingsmethode: <span className="text-foreground">{method.name}</span>, von runmate passend zu Distanz, Termin und Lauftagen gewählt.
                {methods.length > 1 && <>{' '}<button type="button" onClick={() => setPickMethod(true)} className="underline hover:text-foreground">Andere Methode wählen</button></>}
              </p>
              {method.note && <p>{method.note}</p>}
            </div>
          )}
          {method && !problem && pickMethod && (
            <label className="grid gap-1 text-sm sm:col-span-2">Methode
              <select className={box} value={method.id} onChange={(e) => change(setTemplateId)(e.target.value)}>
                {methods.map((m) => <option key={m.id} value={m.id} disabled={!m.fits}>{m.name}{m.fits ? '' : ` – erst für Rennen ab ${dmy(m.from)}`}</option>)}
              </select>
              <span className="text-xs text-muted-foreground">{method.summary}</span>
              {method.note && <span className="rounded-lg bg-muted px-3 py-2 text-xs">{method.note}</span>}
            </label>
          )}
          {askKm ? (
            <>
              <label className="grid content-start gap-1 text-sm">Kilometer pro Woche zurzeit
                <input id="race-km" inputMode="decimal" className={box} value={currentKm} onChange={(e) => change(setCurrentKm)(e.target.value)} required placeholder="z. B. 35" />
                <span className="text-xs text-muted-foreground">Der Plan beginnt bei diesem Umfang.</span>
              </label>
              <label className="grid content-start gap-1 text-sm">Längster Lauf der letzten 4 Wochen (optional)
                <input inputMode="decimal" className={box} value={longestKm} onChange={(e) => change(setLongestKm)(e.target.value)} placeholder="in km" />
                <span className="text-xs text-muted-foreground">Von dort wächst der Longrun, höchstens 10 % auf einmal.</span>
              </label>
            </>
          ) : (
            <p className="text-xs text-muted-foreground sm:col-span-2">
              Startwert: {view.hasRuns ? 'aus deinen Läufen gemessen' : `${String(view.athlete?.weeklyKm).replace('.', ',')} km pro Woche aus deinem Profil`}.{' '}
              <button type="button" onClick={() => change(setEditKm)(true)} className="underline hover:text-foreground">Ändern</button>
              {' '}Planbeginn: {longDate(start)}.
            </p>
          )}
          {!problem && <button type="submit" className={cn(result?.ok ? secondary : primary, 'w-fit')}>{calculate.isPending ? 'Rechnet…' : result?.ok ? 'Neu berechnen' : 'Plan berechnen'}</button>}
        </fieldset>
      </form>
      {problem ? <ProblemNote problem={problem} fix={{ onBase, onProfile, onTenK: () => switchTo('10k'), onHalf: () => switchTo('half'), onKm: () => setEditKm(true) }} busy={pending} />
        : failed && <ProblemNote problem={failed} fix={{ onBase, onProfile, onTenK: () => switchTo('10k'), onHalf: () => switchTo('half'), onKm: () => { setEditKm(true); calculate.reset() } }} busy={pending} />}
      {result?.ok && <DraftPreview draft={result} />}
      {result?.ok && <button onClick={() => goLive.mutate()} disabled={pending} className={cn(primary, 'mt-4')}>{goLive.isPending ? 'Übernimmt…' : 'Plan übernehmen'}</button>}
      {error && <p className="mt-3 text-sm text-red-600">{error.message}</p>}
    </Card>
  )
}

// Why there is no plan, and a button for each way out.
function ProblemNote({ problem, fix, busy }: { problem: Problem; fix: { onBase: () => void; onProfile: () => void; onTenK: () => void; onHalf: () => void; onKm: () => void }; busy: boolean }) {
  const action: Record<DraftFix, { label: string; run: () => void } | null> = {
    race: { label: 'Datum ändern', run: () => document.getElementById('race-date')?.focus() },
    runDays: { label: 'Lauftag hinzufügen', run: fix.onProfile },
    weeklyKm: { label: 'Kilometer eintragen', run: fix.onKm },
    distance: { label: 'Zu 10 km wechseln', run: fix.onTenK },
    half: { label: 'Zu Halbmarathon wechseln', run: fix.onHalf },
    method: null,                                        // the select is right above
    base: { label: 'Ohne Ziel starten', run: fix.onBase },
  }
  return (
    <div role="alert" className="mt-4 rounded-xl border border-brand/40 bg-brand-soft px-4 py-3 text-sm">
      <p>{problem.text}</p>
      <div className="mt-3 flex flex-wrap gap-2">
        {problem.fixes.map((f) => action[f] && <button key={f} type="button" onClick={action[f].run} disabled={busy} className={cn(secondary, 'bg-card')}>{action[f].label}</button>)}
      </div>
    </div>
  )
}

function DraftPreview({ draft }: { draft: Extract<DraftResult, { ok: true }> }) {
  const weeks = draft.days.weeks
  const keys = (start: string, end: string) => draft.workouts.sessions.filter((s) => s.date >= start && s.date <= end && s.key).map((s) => s.title)
  const peak = Math.max(...weeks.map((w) => w.km))
  const long = Math.max(0, ...draft.workouts.sessions.filter((s) => s.type === 'long').map((s) => s.km ?? 0))
  const test = draft.workouts.sessions.find((s) => s.testKm)
  const de = (n: number) => String(n).replace('.', ',')
  return (
    <div className="mt-5 grid gap-3 border-t border-border pt-4">
      <p className="text-sm">{weeks.length} Wochen, Spitze {de(peak)} km{long ? `, längster Longrun ${de(long)} km` : ''}. {draft.goalFrom ? `Geplant auf etwa ${clockText(Math.round((draft.paces.racePaceS * RACE_KM[draft.distance]) / 60) * 60)} (geschätzt)${test ? '.' : ', '}` : ''}{test ? '' : `Renntempo ${fmtPace(draft.paces.racePaceS)}/km, locker ${draft.paces.fmt.easy}/km.`}</p>
      {test && <p className="text-sm">Die ersten zwei Wochen läufst du nach Gefühl. Am {format(parseISO(test.date), 'd.M.')} kommt ein kurzer Testlauf ({test.testKm} km), danach stehen deine Tempi im Plan.</p>}
      <ul className="grid gap-1.5 text-sm">
        {weeks.map((w, i) => (
          <li key={w.start} className="grid grid-cols-[3rem_1fr] gap-2">
            <span className="tabular-nums text-muted-foreground">W{i + 1}</span>
            <span><span className="tabular-nums">{String(w.km).replace('.', ',')} km</span> · {w.focus}{keys(w.start, w.end).length ? ` · ${keys(w.start, w.end).join(', ')}` : ''}</span>
          </li>
        ))}
      </ul>
      {draft.warnings.length > 0 && (
        <details className="text-xs text-muted-foreground">
          <summary className="cursor-pointer py-1">{draft.warnings.length === 1 ? 'Ein Hinweis' : `${draft.warnings.length} Hinweise`} zum Plan</summary>
          <ul className="mt-1 grid gap-1">{draft.warnings.map((w) => <li key={w.text}>{w.text}</li>)}</ul>
        </details>
      )}
    </div>
  )
}

// ─── Fertig ───────────────────────────────────────────────────────────────────

function DoneStep({ view, busy, onFinish }: { view: View; busy: boolean; onFinish: () => void }) {
  const e = useEntitlements()
  return (
    <Card title="Fertig">
      <p className="text-sm">
        {view.state.goal === 'base' ? `Deine Grundlage beginnt am ${longDate(view.baseStart ?? view.nextMonday)}.`
          : view.live[0] ? `${view.live[0].name}: dein Plan beginnt am ${longDate(view.live[0].planStart)}.` : 'Alles eingerichtet.'}
        {view.state.skipped.includes('source') ? ' Eine Datenquelle verbindest du jederzeit unter Einstellungen → Datenquellen.' : ''}
      </p>
      {e.state === 'trial' && e.trialEndsAt && (
        <p className="mt-2 text-sm text-muted-foreground">Deine Testphase läuft bis {format(new Date(e.trialEndsAt * 1000), 'd. MMMM yyyy', { locale: de })} – ohne Zahlungsdaten. Danach geht es kostenlos weiter.</p>
      )}
      <button onClick={onFinish} disabled={busy} className={cn(primary, 'mt-4')}>Zum Plan</button>
    </Card>
  )
}
