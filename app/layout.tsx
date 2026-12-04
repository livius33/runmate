import type { Metadata, Viewport } from 'next'
import { Inter } from 'next/font/google'
// Astryx (18-01): reset → components → runmate theme, each in its own cascade layer; then the app's Tailwind CSS
// (unlayered, so its utilities win; Tailwind's preflight sits in the reset layer, see globals.css).
import '@astryxdesign/core/reset.css'
import '@astryxdesign/core/astryx.css'
import '@/lib/ui/theme/runmate.css'
import './globals.css'
import { AstryxRoot } from '@/components/ui/AstryxRoot'

const inter = Inter({ subsets: ['latin'], variable: '--font-inter' })

export const metadata: Metadata = {
  title: 'runmate',
  description: 'Trainingsplan, Läufe und Analyse',
  appleWebApp: { capable: true, title: 'runmate', statusBarStyle: 'default' },
  icons: { apple: '/icons/apple-touch-icon.png' },
}

// Installed app (09-01): brand-red status bar, content under the notch / home indicator handled by safe-area padding.
export const viewport: Viewport = { themeColor: '#E5484D', viewportFit: 'cover' }

// ClerkProvider lives in the dashboard and sign-in layouts (Phase 4), React Query in the dashboard layout (Phase 6):
// the public pages (landing, methods, Impressum, Datenschutz, AGB, Kündigung) load neither.
export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="de" className={inter.variable} data-theme="light" data-astryx-theme="runmate">
      <body>
        <AstryxRoot>{children}</AstryxRoot>
      </body>
    </html>
  )
}
