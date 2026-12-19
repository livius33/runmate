import { SignUp } from '@clerk/nextjs'
import { redirect } from 'next/navigation'
import { Logo } from '@/components/Logo'
import { signUpPageOpen } from '@/lib/server/invite'

// Read per request: whether sign-up is open follows BILLING_ENABLED / SIGN_UP_OPEN / ALLOWED_EMAILS on the server, not their values at build time.
export const dynamic = 'force-dynamic'

// Sign-up (12-04): open once billing is live (the trial starts here), with SIGN_UP_OPEN, or in invite mode (ALLOWED_EMAILS
// set; only listed addresses get into the app); otherwise the landing page, which says that sign-up is not open yet.
export default function SignUpPage() {
  if (!signUpPageOpen()) redirect('/')
  return (
    <div className="min-h-screen flex flex-col items-center justify-center gap-6 bg-background">
      <Logo className="scale-125" />
      <SignUp />
    </div>
  )
}
