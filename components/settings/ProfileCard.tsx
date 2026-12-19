'use client'

// Mein Profil (Phase 2): the numbers zones, race HR caps, TRIMP and "today" derive from. Empty = example default,
// marked as such. Saving refreshes the page so every card follows the new profile.
import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { UserRound } from 'lucide-react'
import type { HrZone } from '@/lib/analytics/hr'
import { HrMaxNotice, type HrMaxHints } from '@/components/plan/HrMaxNotice'
import { LTHR_ZONES_ENABLED, HRMAX_TEST_NOTE, describeHrMax, type ProfileField, type ResolvedProfile, type UserProfile } from '@/lib/profile'

type View = Pick<HrMaxHints, 'hrMaxSuggestion' | 'hrMaxNotice'> & { stored: UserProfile | null; resolved: ResolvedProfile; zones: HrZone[]; warnings?: string[]; raceHr: Record<'marathon' | 'half' | 'tenK', { cap: number; hard: number }> }

// LTHR_ZONES_ENABLED = false hides the LTHR field and the zone-model choice.
const ALL_FIELDS: { key: ProfileField; label: string; hint?: string; type?: 'number' | 'text' }[] = [
  { key: 'hrMax', label: 'HFmax', type: 'number' },
  { key: 'hrRest', label: 'Ruhepuls', type: 'number' },
  { key: 'lthr', label: 'LTHR (Schwellenpuls)', type: 'number', hint: 'optional, für das LTHR-Zonenmodell' },
  { key: 'pbTime', label: 'Marathon-Bestzeit', hint: 'h:mm oder h:mm:ss' },
  { key: 'pbRace', label: 'Bestzeit-Rennen' },
  { key: 'pbHr', label: 'Ø Puls der Bestzeit', type: 'number' },
  { key: 'vo2max', label: 'VO2max', type: 'number' },
  { key: 'weightKg', label: 'Gewicht (kg)', type: 'number', hint: 'für die Kohlenhydrat-Mengen' },
  { key: 'easyPace', label: 'Lockeres Tempo', hint: 'm:ss pro km' },
  { key: 'timezone', label: 'Zeitzone', hint: 'z. B. Europe/Berlin' },
]
const FIELDS = ALL_FIELDS.filter((f) => LTHR_ZONES_ENABLED || f.key !== 'lthr')

export function ProfileCard() {
  const qc = useQueryClient()
  const router = useRouter()
  const { data } = useQuery<View>({ queryKey: ['user-profile'], queryFn: () => fetch('/api/profile').then((r) => r.json()) })
  const [form, setForm] = useState<Record<string, string>>({})
  useEffect(() => {
    if (!data) return
    const s = data.stored
    // A hidden LTHR is kept as stored; the zone model falls back to HFmax while LTHR is off.
    const zoneModel = LTHR_ZONES_ENABLED ? s?.zoneModel ?? 'hrmax' : 'hrmax'
    setForm(Object.fromEntries([...ALL_FIELDS.map((f) => [f.key, s?.[f.key] == null ? '' : String(s[f.key])]), ['zoneModel', zoneModel]]))
  }, [data])
  const save = useMutation({
    mutationFn: async () => {
      const r = await fetch('/api/profile', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(form) })
      const d = await r.json()
      if (!r.ok) throw new Error(d.error ?? 'Speichern fehlgeschlagen')
      return d as View
    },
    onSuccess: (d) => { qc.setQueryData(['user-profile'], d); qc.invalidateQueries(); router.refresh() },
  })
  if (!data) return null
  const isDefault = (k: ProfileField) => data.resolved.defaults.includes(k)
  // An HFmax estimated from the age is not an "example value" (it is flagged at the field itself).
  const exampleFields = ALL_FIELDS.filter((f) => isDefault(f.key) && !(f.key === 'hrMax' && ['age', 'runs'].includes(data.resolved.hrMaxSource)))
  return (
    <div className="rounded-2xl border border-border bg-card p-5">
      <h2 className="flex items-center gap-2 text-[15px] font-semibold"><UserRound className="h-4 w-4 text-brand" /> Mein Profil</h2>
      <p className="mt-1.5 text-sm text-muted-foreground">
        Pulszonen, Renn-Pulsgrenzen, Belastung (TRIMP) und „heute“ richten sich nach diesen Werten. Leere Felder nutzen
        Beispielwerte (markiert) – bitte durch die eigenen ersetzen.
      </p>
      <div className="mt-3 empty:hidden"><HrMaxNotice /></div>
      <form className="mt-4 grid gap-3 sm:grid-cols-2" onSubmit={(e) => { e.preventDefault(); save.mutate() }}>
        {FIELDS.map((f) => (
          <label key={f.key} className="text-xs">
            <span className="text-muted-foreground">{f.label}</span>
            <input
              className="mt-1 w-full rounded-md border border-border bg-background px-2 py-1.5 text-sm"
              inputMode={f.type === 'number' ? 'decimal' : undefined}
              value={form[f.key] ?? ''}
              placeholder={isDefault(f.key) ? `${f.key === 'hrMax' && ['age', 'runs'].includes(data.resolved.hrMaxSource) ? 'Geschätzt' : 'Beispielwert'}: ${data.resolved[f.key] ?? ''}` : undefined}
              onChange={(e) => setForm({ ...form, [f.key]: e.target.value })}
            />
            {f.key === 'hrMax' && data.resolved.hrMaxSource === 'age' && !form.hrMax?.trim() && (
              <span className="mt-0.5 block text-[11px] text-amber-400">
                Geschätzt aus dem Alter (208 − 0,7 × Alter): {data.resolved.hrMax} (±10 Schläge). Ein eigener Wert aus einem Feldtest oder einem harten Rennen ist besser.
              </span>
            )}
            {f.key === 'hrMax' && data.resolved.hrMaxSource === 'runs' && !form.hrMax?.trim() && (
              <span className="mt-0.5 block text-[11px] text-amber-400">
                {data.resolved.hrMax}: {describeHrMax(data.resolved).source}. Eine Untergrenze deiner echten HFmax. {HRMAX_TEST_NOTE}
              </span>
            )}
            {f.key === 'hrMax' && data.resolved.hrMaxSource === 'default' && !form.hrMax?.trim() && (
              <span className="mt-0.5 block text-[11px] text-muted-foreground">
                Ohne Alter und eigenen Wert gilt der Beispielwert. Mit deinem Alter (Plan-Profil) schätzen wir die HFmax (±10 Schläge); ein eigener Wert ist besser.
              </span>
            )}
            {f.hint && <span className="mt-0.5 block text-[11px] text-muted-foreground">{f.hint}</span>}
          </label>
        ))}
        {LTHR_ZONES_ENABLED && <label className="text-xs">
          <span className="text-muted-foreground">Zonenmodell</span>
          <select className="mt-1 w-full rounded-md border border-border bg-background px-2 py-1.5 text-sm" value={form.zoneModel ?? 'hrmax'}
            onChange={(e) => setForm({ ...form, zoneModel: e.target.value })}>
            <option value="hrmax">Anteile der HFmax</option>
            <option value="lthr">Anteile der LTHR (Friel)</option>
          </select>
        </label>}
        <div className="sm:col-span-2 flex items-center gap-3">
          <button type="submit" disabled={save.isPending} className="rounded-md bg-secondary px-3 py-1.5 text-xs hover:bg-secondary/80 disabled:opacity-50">Speichern</button>
          {save.isError && <span className="text-xs text-red-400">{(save.error as Error).message}</span>}
          {save.isSuccess && !save.isPending && <span className="text-xs text-muted-foreground">Gespeichert</span>}
        </div>
        {/* Hints that do not block the save (an implausible LTHR/HFmax ratio). */}
        {!save.isPending && save.data?.warnings?.map((w) => <p key={w} role="status" className="sm:col-span-2 text-xs text-amber-700">{w}</p>)}
      </form>
      <p className="mt-4 text-xs text-muted-foreground">
        Marathon-Block unter {data.raceHr.marathon.cap} (Pulszonen: siehe unten)
        {exampleFields.length > 0 && <span className="block">Noch Beispielwerte, bis du sie einträgst: {exampleFields.map((f) => f.label).join(', ')}</span>}
        <span className="block">HFmax {data.resolved.hrMax}: {describeHrMax(data.resolved).source}.{describeHrMax(data.resolved).note ? ` ${describeHrMax(data.resolved).note}` : ''}</span>
      </p>
    </div>
  )
}
