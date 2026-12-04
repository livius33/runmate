'use client'

// Pulszonen: the table the app works with (lib/analytics/hr.ts), where it comes from, and the runner's own limits.
// Shares the ['user-profile'] query with ProfileCard.
import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { HeartPulse } from 'lucide-react'
import type { HrZone } from '@/lib/analytics/hr'
import { describeZones, type ResolvedProfile } from '@/lib/profile'

type View = { resolved: ResolvedProfile; zones: HrZone[] }

const PURPOSE = ['Aufwärmen, Auslaufen', 'lockere Läufe, Grundlage', 'zügige Dauerläufe', 'Schwelle, Tempodauerlauf', 'Intervalle, kurze harte Läufe']

export function ZonesCard() {
  const qc = useQueryClient()
  const router = useRouter()
  const { data } = useQuery<View>({ queryKey: ['user-profile'], queryFn: () => fetch('/api/profile').then((r) => r.json()) })
  const [editing, setEditing] = useState(false)
  const [floors, setFloors] = useState<string[]>(['', '', '', ''])
  useEffect(() => { if (data && !editing) setFloors(data.zones.slice(1).map((z) => String(z.min))) }, [data, editing])
  const done = () => { setEditing(false); qc.invalidateQueries(); router.refresh() }
  const save = useMutation({
    mutationFn: async () => {
      const r = await fetch('/api/profile/zones', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ floors }) })
      const d = await r.json()
      if (!r.ok) throw new Error(d.error ?? 'Speichern fehlgeschlagen')
    },
    onSuccess: done,
  })
  const reset = useMutation({
    mutationFn: async () => { const r = await fetch('/api/profile/zones', { method: 'DELETE' }); if (!r.ok) throw new Error('Zurücksetzen fehlgeschlagen') },
    onSuccess: done,
  })
  if (!data) return null
  const { resolved, zones } = data
  const custom = resolved.zonesSourceUsed === 'own' || resolved.zonesSourceUsed === 'garmin'
  return (
    <div className="rounded-2xl border border-border bg-card p-5">
      <h2 className="flex items-center gap-2 text-[15px] font-semibold"><HeartPulse className="h-4 w-4 text-brand" /> Pulszonen</h2>
      <div className="mt-3 overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left text-xs text-muted-foreground">
              <th className="py-1 pr-3 font-normal">Zone</th><th className="py-1 pr-3 font-normal">Name</th>
              <th className="py-1 pr-3 font-normal">bpm</th><th className="py-1 font-normal">wofür</th>
            </tr>
          </thead>
          <tbody>
            {zones.map((z, i) => (
              <tr key={z.zone} className="border-t border-border/60">
                <td className="py-1.5 pr-3 font-medium">{z.name}</td>
                <td className="py-1.5 pr-3">{z.label}</td>
                <td className="py-1.5 pr-3 tabular-nums">{z.max === 999 ? `ab ${z.min}` : `${z.min}–${z.max - 1}`}</td>
                <td className="py-1.5 text-muted-foreground">{PURPOSE[i]}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="mt-3 text-xs text-muted-foreground">Quelle: {describeZones(resolved)}.</p>
      {resolved.zonesSourceUsed === 'garmin' && (
        <p className="mt-1 text-xs text-muted-foreground">Die Garmin-Zonen werden bei der nächsten Synchronisierung aktualisiert, solange du keine eigenen setzt.</p>
      )}
      {editing ? (
        <form className="mt-4" onSubmit={(e) => { e.preventDefault(); save.mutate() }}>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {['Z2', 'Z3', 'Z4', 'Z5'].map((n, i) => (
              <label key={n} className="text-xs">
                <span className="text-muted-foreground">{n} ab (bpm)</span>
                <input className="mt-1 w-full rounded-md border border-border bg-background px-2 py-1.5 text-sm" inputMode="numeric" value={floors[i]}
                  onChange={(e) => setFloors(floors.map((f, j) => (j === i ? e.target.value : f)))} />
              </label>
            ))}
          </div>
          <p className="mt-1.5 text-[11px] text-muted-foreground">Streng aufsteigend, Z2 mindestens 80, Z5 unter deiner HFmax ({resolved.hrMax}).</p>
          <div className="mt-3 flex items-center gap-3">
            <button type="submit" disabled={save.isPending} className="rounded-md bg-secondary px-3 py-1.5 text-xs hover:bg-secondary/80 disabled:opacity-50">Speichern</button>
            <button type="button" onClick={() => setEditing(false)} className="text-xs text-muted-foreground hover:text-foreground">Abbrechen</button>
            {save.isError && <span className="text-xs text-red-400">{(save.error as Error).message}</span>}
          </div>
        </form>
      ) : (
        <div className="mt-4 flex flex-wrap items-center gap-3">
          <button type="button" onClick={() => setEditing(true)} className="rounded-md bg-secondary px-3 py-1.5 text-xs hover:bg-secondary/80">Zonen anpassen</button>
          {custom && (
            <button type="button" disabled={reset.isPending} onClick={() => reset.mutate()} className="text-xs text-muted-foreground hover:text-foreground disabled:opacity-50">
              Auf berechnete Zonen zurücksetzen
            </button>
          )}
          {reset.isError && <span className="text-xs text-red-400">{(reset.error as Error).message}</span>}
        </div>
      )}
    </div>
  )
}
