// Writes a workout as a FIT file (file type "workout") for watches and training apps. Layout and field numbers: Garmin's
// public FIT protocol documentation (developer.garmin.com/fit, Workout File). Only what a workout needs, so no
// dependency; works in the browser. tests/workouts/fit.test.ts reads the files back with fit-file-parser.
import type { Step, Workout } from './steps'

const ENUM = 0x00, UINT16 = 0x84, UINT32 = 0x86, UINT32Z = 0x8c, STRING = 0x07
const NONE32 = 0xffffffff
const DURATION = { time: 0, distance: 1, open: 5, repeat: 6 }
const TARGET = { speed: 0, hr: 1, open: 2 }
const INTENSITY = { active: 0, warmup: 2, cooldown: 3, recovery: 4, interval: 5 }
const FIT_EPOCH_S = 631065600            // 1989-12-31T00:00:00Z
const NAME_BYTES = 40

type Field = { num: number; type: number; value: number | string }

const CRC = [0x0000, 0xcc01, 0xd801, 0x1400, 0xf001, 0x3c00, 0x2800, 0xe401, 0xa001, 0x6c00, 0x7800, 0xb401, 0x5000, 0x9c01, 0x8801, 0x4400]
export function crc16(bytes: ArrayLike<number>): number {
  let crc = 0
  for (let i = 0; i < bytes.length; i++) {
    crc = ((crc >> 4) & 0x0fff) ^ CRC[crc & 0xf] ^ CRC[bytes[i] & 0xf]
    crc = ((crc >> 4) & 0x0fff) ^ CRC[crc & 0xf] ^ CRC[(bytes[i] >> 4) & 0xf]
  }
  return crc
}

const le = (v: number, size: number) => Array.from({ length: size }, (_, i) => Math.floor(v / 2 ** (8 * i)) & 0xff)

// Null-terminated UTF-8 in a fixed size, never cut inside a character.
function text(s: string): number[] {
  const out: number[] = []
  for (const ch of s) {
    const b = new TextEncoder().encode(ch)
    if (out.length + b.length > NAME_BYTES - 1) break
    out.push(...b)
  }
  return [...out, ...Array<number>(NAME_BYTES - out.length).fill(0)]
}

const sizeOf = (f: Field) => (f.type === STRING ? NAME_BYTES : f.type === UINT16 ? 2 : f.type === UINT32 || f.type === UINT32Z ? 4 : 1)
const bytesOf = (f: Field) => (typeof f.value === 'string' ? text(f.value) : le(f.value, sizeOf(f)))

// A definition message (local type 0) followed by its data message.
const message = (global: number, fields: Field[]): number[] => [
  0x40, 0, 0, ...le(global, 2), fields.length, ...fields.flatMap((f) => [f.num, sizeOf(f), f.type]),
  0x00, ...fields.flatMap(bytesOf),
]

function stepMessage(index: number, s: Step): number[] {
  const [duration, value] = s.meters != null ? [DURATION.distance, s.meters * 100]
    : s.seconds != null ? [DURATION.time, s.seconds * 1000] : [DURATION.open, NONE32]
  const t = s.target
  // Custom ranges: speed in mm/s (slow = low), heart rate in bpm + 100.
  const [target, low, high] = t.kind === 'pace' ? [TARGET.speed, Math.round(1e6 / t.slowS), Math.round(1e6 / t.fastS)]
    : t.kind === 'hr' ? [TARGET.hr, t.min + 100, t.max + 100] : [TARGET.open, NONE32, NONE32]
  return message(27, [
    { num: 254, type: UINT16, value: index }, { num: 0, type: STRING, value: s.name },
    { num: 1, type: ENUM, value: duration }, { num: 2, type: UINT32, value },
    { num: 3, type: ENUM, value: target }, { num: 4, type: UINT32, value: t.kind === 'open' ? NONE32 : 0 },
    { num: 5, type: UINT32, value: low }, { num: 6, type: UINT32, value: high },
    { num: 7, type: ENUM, value: INTENSITY[s.intensity] },
  ])
}

const repeatMessage = (index: number, from: number, times: number) => message(27, [
  { num: 254, type: UINT16, value: index }, { num: 1, type: ENUM, value: DURATION.repeat },
  { num: 2, type: UINT32, value: from }, { num: 4, type: UINT32, value: times },
])

export function encodeWorkout(w: Workout, createdAt = new Date()): Uint8Array<ArrayBuffer> {
  const steps: number[][] = []
  for (const x of w.steps) {
    if (x.kind === 'step') { steps.push(stepMessage(steps.length, x)); continue }
    const from = steps.length
    for (const s of x.steps) steps.push(stepMessage(steps.length, s))
    if (x.times > 1) steps.push(repeatMessage(steps.length, from, x.times))
  }
  const created = Math.max(0, Math.floor(createdAt.getTime() / 1000) - FIT_EPOCH_S)
  const data = [
    // Watches tell workouts apart by type, maker, product and serial number: the day makes the serial number unique.
    ...message(0, [
      { num: 0, type: ENUM, value: 5 }, { num: 1, type: UINT16, value: 255 }, { num: 2, type: UINT16, value: 0 },
      { num: 3, type: UINT32Z, value: Number(w.date.replace(/-/g, '')) }, { num: 4, type: UINT32, value: created },
    ]),
    ...message(26, [{ num: 4, type: ENUM, value: 1 }, { num: 6, type: UINT16, value: steps.length }, { num: 8, type: STRING, value: w.name }]),
    ...steps.flat(),
  ]
  const head = [14, 0x10, ...le(2100, 2), ...le(data.length, 4), 0x2e, 0x46, 0x49, 0x54]
  const body = [...head, ...le(crc16(head), 2), ...data]
  return new Uint8Array([...body, ...le(crc16(body), 2)])
}

export const workoutFileName = (w: Workout) =>
  `${w.date}-${w.name.toLowerCase().replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')}.fit`
