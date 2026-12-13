'use client'

// "Heute anpassen" on the Today card: time, body and temperature in three taps → preview with reasons → apply.
// Rules: lib/plan/today-fit.ts (research today-fit.md). Nothing is saved before "Übernehmen".
import { useState } from 'react'
import { ArrowRight } from 'lucide-react'
import { fmtKm } from '@/lib/plan/format'
import { fitToday, type Body, type TodayCheck, type TodayFit as Fit } from '@/lib/plan/today-fit'
import type { PlanSession } from '@/lib/plan/types'

const CHIP = 'rounded-full border px-3 py-1.5 text-sm font-medium transition focus-visible:outline-2 focus-visible:outline-offset-2 disabled:pointer-events-none disabled:opacity-50'
const BODY: [Body, string][] = [['ok', 'Gut'], ['heavy', 'Schwere Beine'], ['pain', 'Schmerzen'], ['sick', 'Krank']]
const MINUTES = [30, 45, 60, 75, 90]
const TEMPS: [number, string][] = [[15, 'Kühl'], [20, 'um 20 °C'], [25, 'um 25 °C'], [30, '30 °C und mehr']]

function Choice<T>({ label, options, value, onChange }: { label: string; options: [T, string][]; value: T; onChange: (v: T) => void }) {
  return (
    <fieldset className="space-y-2">
      <legend className="text-sm text-muted-foreground">{label}</legend>
      <div className="flex flex-wrap gap-2">
        {options.map(([v, text]) => (
          <button key={text} type="button" aria-pressed={v === value} onClick={() => onChange(v)}
            className={`${CHIP} ${v === value ? 'border-foreground bg-foreground text-background' : 'border-border bg-card hover:bg-muted'}`}>{text}</button>
        ))}
      </div>
    </fieldset>
  )
}

const size = (s: PlanSession, minutes: number | null) => (s.type === 'rest' ? 'kein Lauf' : `${fmtKm(s.km ?? 0)} km${minutes ? `, etwa ${minutes} Min.` : ''}`)

export function TodayFit({ session, busy, preview, onApply }: {
  session: PlanSession
  busy?: boolean
  preview?: boolean                  // demo: show the result, save nothing
  onApply: (fit: Fit) => void
}) {
  const [check, setCheck] = useState<TodayCheck>({ minutes: null, body: 'ok', tempC: 15 })
  const set = (p: Partial<TodayCheck>) => setCheck((c) => ({ ...c, ...p }))
  const touched = check.minutes != null || check.body !== 'ok' || check.tempC !== 15
  const now = fitToday(session, {})
  const fit = fitToday(session, check)
  const stop = check.body === 'pain' || check.body === 'sick'
  return (
    <div className="space-y-5 rounded-xl bg-muted/50 p-4 md:p-5">
      <Choice label="Wie fühlt sich dein Körper an?" options={BODY} value={check.body ?? 'ok'} onChange={(body) => set({ body })} />
      {!stop && <Choice<number | null> label="Wie viel Zeit hast du?" options={[[null, 'Genug'], ...MINUTES.map((m): [number, string] => [m, `${m} Min.`])]} value={check.minutes ?? null} onChange={(minutes) => set({ minutes })} />}
      {!stop && <Choice label="Wie warm ist es?" options={TEMPS} value={check.tempC ?? 15} onChange={(tempC) => set({ tempC })} />}
      {touched && (
        <div className="space-y-3 border-t border-border pt-4" aria-live="polite">
          {fit.changed && (
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm tabular-nums">
              <span className="text-muted-foreground">{session.title}, {size(session, now.minutes)}</span>
              <ArrowRight className="h-4 w-4 shrink-0 text-muted-foreground" aria-label="wird zu" />
              <span className="font-semibold">{fit.session.title}, {size(fit.session, fit.minutes)}</span>
            </div>
          )}
          <ul className="space-y-1 text-sm leading-relaxed">{fit.why.map((w) => <li key={w}>{w}</li>)}</ul>
          {fit.changed && fit.session.pace && fit.session.notes && <p className="text-sm text-muted-foreground">{fit.session.notes}</p>}
          {fit.changed && (preview
            ? <p className="text-sm text-muted-foreground">In der Demo siehst du nur die Vorschau.</p>
            : <button type="button" disabled={busy} onClick={() => onApply(fit)} className={`${CHIP} border-foreground bg-foreground text-background hover:opacity-90`}>Für heute übernehmen</button>)}
        </div>
      )}
    </div>
  )
}
