// Server side of lib/scope.ts: one AsyncLocalStorage store per request, entered by runAsUser(). Importing this module
// installs the resolver, so every server entry point that runs as a user imports it (directly or via withUser).
// Node only (async_hooks): a client bundle importing it fails the build.
import { AsyncLocalStorage } from 'node:async_hooks'
import { NextResponse } from 'next/server'
import { NotAllowedError, UnauthorizedError, createScope, installScopeResolver, type Scope, type ScopeFlags } from '@/lib/scope'
import type { ResolvedProfile, UserProfile } from '@/lib/profile'
import { BodyTooLargeError, tooLargeResponse } from './body'

const als = new AsyncLocalStorage<Scope>()
installScopeResolver(() => als.getStore())

export interface RunAsOptions extends ScopeFlags {
  profile?: Partial<UserProfile> | ResolvedProfile | null   // skip loading it (tests, or already loaded)
}

// Run `fn` as this user: their profile, their blocks, their rows. Scopes never nest into each other: a nested call
// for another user gets its own store. Read-only is sticky (Phase 5 demo): nothing run inside a read-only scope can
// open a writable one.
export async function runAsUser<T>(userId: string, fn: () => Promise<T>, opts: RunAsOptions = {}): Promise<T> {
  if (!userId) throw new UnauthorizedError()
  const outer = als.getStore()
  const profile = opts.profile !== undefined ? opts.profile : await (await import('@/lib/profile-store')).loadResolvedProfile(userId)
  return als.run(createScope(userId, profile, [], { readOnly: opts.readOnly || !!outer?.readOnly, demo: opts.demo }), fn)
}

// The Clerk user of this request (or of the scope already entered); throws UnauthorizedError without a session and
// NotAllowedError when ALLOWED_EMAILS is set and the user is not on it. A scope already entered (the demo dispatcher,
// the cron, the token routes) was established by its own check and is not asked again.
export async function getUserId(): Promise<string> {
  const inScope = als.getStore()?.userId
  if (inScope) return inScope
  const { auth } = await import('@clerk/nextjs/server')
  const { userId, sessionClaims } = await auth()
  if (!userId) throw new UnauthorizedError()
  const { userAllowed } = await import('./allowlist')
  if (!(await userAllowed(userId, sessionClaims?.email))) throw new NotAllowedError()
  return userId
}

// Route handler wrapper: 401 without a session, 403 off the allowlist, otherwise the handler runs as the signed-in user.
export function withUser<A extends unknown[]>(handler: (...args: A) => Promise<Response> | Response) {
  return async (...args: A): Promise<Response> => {
    let userId: string
    try {
      userId = await getUserId()
    } catch (err) {
      if (err instanceof UnauthorizedError) return NextResponse.json({ error: 'Nicht angemeldet' }, { status: 401 })
      if (err instanceof NotAllowedError) return NextResponse.json({ error: 'Dieses Konto hat keinen Zugang.' }, { status: 403 })
      throw err
    }
    // Already running as this user (the demo's dispatcher, lib/demo/serve.ts): keep that scope and its flags.
    // A body over its limit (lib/server/body.ts jsonBody) becomes 413 here, for every route.
    try {
      if (als.getStore()?.userId === userId) return await handler(...args)
      return await runAsUser(userId, async () => handler(...args))
    } catch (err) {
      if (err instanceof BodyTooLargeError) return tooLargeResponse(err.maxBytes)
      throw err
    }
  }
}
