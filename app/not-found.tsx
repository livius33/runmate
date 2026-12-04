import type { Metadata } from 'next'
import { EmptyState } from '@astryxdesign/core/EmptyState'
import { Button } from '@astryxdesign/core/Button'
import { Center } from '@astryxdesign/core/Center'
import { LogoMark } from '@/components/Logo'

export const metadata: Metadata = { title: 'Seite nicht gefunden · runmate' }

// Every unknown path (18-01). Replaces Next's default 404, whose dark-mode black background met the light Astryx theme
// (dark text on black: only the divider was visible).
export default function NotFound() {
  return (
    <Center className="min-h-screen p-6">
      <EmptyState
        icon={<LogoMark className="h-10 w-10" />}
        title="Seite nicht gefunden"
        description="Diese Adresse gibt es bei runmate nicht (mehr)."
        actions={<>
          <Button variant="primary" label="Zum Plan" href="/plan" />
          <Button label="Startseite" href="/" />
        </>}
      />
    </Center>
  )
}
