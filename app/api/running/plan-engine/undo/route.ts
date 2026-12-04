import { NextResponse } from 'next/server'
import { z } from 'zod'
import { undoAndSave } from '@/lib/plan/engine-store'
import { ensureLiveBlocks } from '@/lib/plan/live-blocks'
import { withUser } from '@/lib/server/scope'
import { jsonBody } from '@/lib/server/body'
import { logText } from '@/lib/server/log'

export const runtime = 'nodejs'

const Body = z.object({ id: z.string().min(1).max(200) })

export const POST = withUser(async (req: Request) => {
  await ensureLiveBlocks()
  const parsed = Body.safeParse(await jsonBody(req))
  if (!parsed.success) return NextResponse.json({ error: 'Ungültige Anfrage' }, { status: 400 })
  try {
    const r = await undoAndSave(parsed.data.id)
    if ('error' in r) return NextResponse.json(r, { status: 409 })
    return NextResponse.json(r)
  } catch (err: any) {
    console.error('[plan-engine undo]', logText(err))
    return NextResponse.json({ error: 'Zurücknehmen fehlgeschlagen' }, { status: 500 })
  }
})
