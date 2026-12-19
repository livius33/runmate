// Is the /sign-up page open? With billing (the trial starts there), with SIGN_UP_OPEN (everything free) or in invite mode: ALLOWED_EMAILS is set, so anyone
// may create a Clerk account but only listed addresses get into the app (middleware/withUser via userAllowed).
// Read per request. What the marketing pages offer: signUpState in lib/marketing/site.ts.
import { billingEnabled, signUpOpen } from '@/lib/billing/config'
import { allowedEmails } from '@/lib/server/allowlist'

export const inviteMode = (raw = process.env.ALLOWED_EMAILS) => allowedEmails(raw).length > 0
export const signUpPageOpen = () => billingEnabled() || signUpOpen() || inviteMode()
