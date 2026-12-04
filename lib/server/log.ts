// One way to turn a caught error into a log line (12-06). drizzle-orm ≥ 0.44 wraps every driver error in a
// DrizzleQueryError whose message is "Failed query: <sql>\nparams: <values>" — the values can be health data, names or
// addresses. logText keeps the error's name, a code if it has one, and the first message in the `cause` chain that is
// not such a wrapper, cut before any "Failed query" or "params:" text. Never the error object itself.
const MAX = 300

function messageOf(err: unknown, depth = 0): { name: string; code: string | null; message: string } | null {
  if (!(err instanceof Error) || depth > 5) return null
  const code = (err as { code?: unknown }).code
  const own = { name: err.name || 'Error', code: typeof code === 'string' || typeof code === 'number' ? String(code) : null }
  const wrapped = /^Failed query/i.test(err.message) || err.name === 'DrizzleQueryError'
  if (wrapped) {
    const inner = messageOf(err.cause, depth + 1)
    return inner ?? { ...own, message: 'query failed' }
  }
  return { ...own, message: err.message }
}

export function logText(err: unknown): string {
  const m = messageOf(err)
  if (!m) return typeof err === 'string' ? 'non-error thrown' : 'unknown error'
  const clean = m.message.split(/Failed query|params:/i)[0].replace(/\s+/g, ' ').trim().slice(0, MAX)
  return `${m.name}${m.code ? ` (${m.code})` : ''}${clean ? `: ${clean}` : ''}`
}
