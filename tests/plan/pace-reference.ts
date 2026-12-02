// Independent reference for the generated training paces (does not call trainingPaces): built from vdot.ts only.
//   · source vdot: Daniels' zones of the VDOT (research vdot-paces.md 3)
//   · other templates: each own offset is read as "race pace + offset at VDOT of a 3:00 marathon" and carried to the
//     runner's VDOT (intensity names by their fraction of VDOT, race-pace names by the race prediction).
// `v` is the VDOT, `racePaceS` the anchor pace of the template's distance; names without an own offset are skipped.
import type { Methodology, Distance } from '@/lib/plan/methodology/schema'
import { FRACTION, REPETITION_BELOW_INTERVALS_S, paceAt, racePaceAt, vdot, vo2 } from '@/lib/plan/generator/vdot'

const KM: Record<Distance, number> = { marathon: 42.195, half: 21.0975, '10k': 10 }
const REF = vdot(42195, 10800)

export function referencePaces(t: Methodology, distance: Distance, v: number, racePaceS: number): Record<string, number> {
  const out: Record<string, number> = {}
  if (t.paces.source === 'vdot') {
    const mid = (FRACTION.easyFast + FRACTION.easySlow) / 2
    out.easy = paceAt(v, mid); out.long = out.easy; out.recovery = paceAt(v, FRACTION.easySlow)
    out.threshold = paceAt(v, FRACTION.threshold); out.intervals_vo2 = paceAt(v, FRACTION.intervals)
    out.strides = out.intervals_vo2 - REPETITION_BELOW_INTERVALS_S
    out.marathon_pace = distance === 'marathon' ? racePaceS : racePaceAt(v, KM.marathon)
    out.half_marathon_pace = distance === 'half' ? racePaceS : racePaceAt(v, KM.half)
    return out
  }
  const refRace = racePaceAt(REF, KM[distance])
  for (const [name, off] of Object.entries(t.paces.offsets)) {
    if (off == null) continue
    const refPace = refRace + off
    if (name === 'marathon_pace' || name === 'half_marathon_pace') {
      const km = name === 'marathon_pace' ? KM.marathon : KM.half
      out[name] = racePaceAt(v, km) + refPace - racePaceAt(REF, km)
    } else {
      out[name] = paceAt(v, vo2(60000 / refPace) / REF)
    }
  }
  return out
}
