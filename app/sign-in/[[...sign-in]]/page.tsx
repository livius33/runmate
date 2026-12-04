import { SignIn, SignOutButton } from '@clerk/nextjs'
import { Logo } from '@/components/Logo'
import { SIGN_UP_PATH, WAITLIST_PATH } from '@/lib/marketing/site'
import { signUpPageOpen } from '@/lib/server/invite'

// Read per request: the sign-up link follows BILLING_ENABLED / ALLOWED_EMAILS on the server.
export const dynamic = 'force-dynamic'

export default async function SignInPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const { error } = await searchParams
  const open = signUpPageOpen()
  return (
    <div className="min-h-screen flex flex-col items-center justify-center gap-6 bg-background">
      <Logo className="scale-125" />
      {error === 'unauthorized' ? (
        // Signed in at Clerk but not on ALLOWED_EMAILS: no sign-in form here (it would send the session straight back).
        <div className="max-w-sm rounded-lg border bg-card p-6 text-center space-y-4">
          <h1 className="text-lg font-semibold">Noch nicht freigeschaltet</h1>
          <p className="text-sm text-muted-foreground">
            Dieses Konto ist (noch) nicht freigeschaltet. Trag dich in die Warteliste ein, wir melden uns, sobald ein Platz frei ist.
          </p>
          <div className="flex flex-col gap-2 text-sm">
            <a href={WAITLIST_PATH} className="underline">Zur Warteliste</a>
            <SignOutButton redirectUrl={WAITLIST_PATH}><button type="button" className="underline">Abmelden</button></SignOutButton>
          </div>
        </div>
      ) : (
        <SignIn signUpUrl={open ? SIGN_UP_PATH : undefined} appearance={open ? undefined : { elements: { footerAction: { display: 'none' } } }} />
      )}
    </div>
  )
}
