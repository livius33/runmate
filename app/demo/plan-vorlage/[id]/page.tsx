import { notFound } from 'next/navigation'
import { PlanTemplatePage } from '@/components/entwurf/PlanTemplates'

// The Plan page on three Astryx templates with the demo data (18-01, temporary), only with the theme preview.
const IDS = ['neu', 'summary', 'status', 'monitor'] as const

export default async function PlanTemplateRoute({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  if (process.env.NEXT_PUBLIC_THEME_PREVIEW !== '1' || !IDS.includes(id as never)) notFound()
  return <PlanTemplatePage id={id as (typeof IDS)[number]} />
}
