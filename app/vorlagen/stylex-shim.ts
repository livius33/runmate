// Preview-only stand-in for StyleX source in the scaffolded Astryx templates (18-01, temporary): runmate has no StyleX
// compiler, so the templates' own few styles become inline styles. Pseudo-classes and media queries are dropped
// (`default` values kept). Astryx's own components stay pre-compiled and untouched.
type Style = Record<string, unknown>
const flat = (xs: unknown[]): Style[] => xs.flat(Infinity as 1).filter((x): x is Style => !!x && typeof x === 'object')
export const sx = (...xs: unknown[]): React.CSSProperties => {
  const out: Style = {}
  for (const s of flat(xs)) for (const [k, v] of Object.entries(s)) {
    if (k.startsWith(':') || k.startsWith('@')) continue
    const val = v && typeof v === 'object' ? (v as Style).default : v
    if (val !== undefined && val !== null && typeof val !== 'object') out[k] = val
  }
  return out as React.CSSProperties
}
export const create = <T,>(o: T) => o
export const props = (...xs: unknown[]) => ({ style: sx(...xs) })
