'use client'

// "Workout für die Uhr": builds the session's FIT file in the browser and saves it. Nothing is sent anywhere.
import { useState } from 'react'
import { Watch } from 'lucide-react'
import type { PlanSession } from '@/lib/plan/types'
import { encodeWorkout, workoutFileName } from '@/lib/workouts/fit'
import { workoutOf } from '@/lib/workouts/steps'

export function WatchWorkout({ session, className }: { session: PlanSession; className?: string }) {
  const [saved, setSaved] = useState(false)
  const workout = workoutOf(session)
  if (!workout) return null
  const save = () => {
    const url = URL.createObjectURL(new Blob([encodeWorkout(workout)], { type: 'application/octet-stream' }))
    const a = document.createElement('a')
    a.href = url
    a.download = workoutFileName(workout)
    a.click()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
    setSaved(true)
  }
  return (
    <>
      <button type="button" onClick={save} className={className}><Watch className="h-4 w-4 shrink-0" aria-hidden />Workout für die Uhr</button>
      {saved && (
        <p className="basis-full text-sm leading-relaxed text-muted-foreground" role="status">
          FIT-Datei gespeichert, mit Zielpace oder Zielpuls je Abschnitt. Garmin: Uhr per USB verbinden, Datei in den Ordner GARMIN/NewFiles legen, Uhr trennen. Danach steht sie bei den Trainings.
        </p>
      )}
    </>
  )
}
