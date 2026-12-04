import { notFound } from 'next/navigation'

// Astryx page templates, unchanged (18-01, temporary): scaffolded with `npx astryx template <id> --type page`, only with
// the theme preview, so Livius can pick a professional layout before the Plan page is rebuilt on it. Removed afterwards.
export default function TemplatesLayout({ children }: { children: React.ReactNode }) {
  if (process.env.NEXT_PUBLIC_THEME_PREVIEW !== '1') notFound()
  return children
}
