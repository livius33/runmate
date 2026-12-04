import { notFound } from 'next/navigation'
import { PlanDraft } from '@/components/entwurf/PlanDrafts'

// Layout drafts of the Plan page (18-01, temporary): /demo/entwurf/heute | woche | agenda, only with the theme preview.
const VARIANTS = ['heute', 'woche', 'agenda'] as const

export default async function DraftPage({ params }: { params: Promise<{ variant: string }> }) {
  const { variant } = await params
  if (process.env.NEXT_PUBLIC_THEME_PREVIEW !== '1' || !VARIANTS.includes(variant as never)) notFound()
  return <PlanDraft variant={variant as (typeof VARIANTS)[number]} />
}
