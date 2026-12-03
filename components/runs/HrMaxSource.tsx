import { describeHrMax } from '@/lib/profile'
import { currentScope } from '@/lib/scope'

// One line under every zone display: which HFmax the zones rest on and where it comes from (own / runs / age /
// example), so an estimate never passes for a measured value. Follows the signed-in runner's profile.
export function HrMaxSource({ className = 'text-xs text-muted-foreground' }: { className?: string }) {
  const p = currentScope().profile
  const d = describeHrMax(p)
  return (
    <p className={className}>
      Zonen aus HFmax {p.hrMax}: {d.source}.{d.note ? ` ${d.note}` : ''}
    </p>
  )
}
