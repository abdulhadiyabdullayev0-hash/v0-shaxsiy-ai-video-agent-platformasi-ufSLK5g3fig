import { checkGeminiKey, checkHfToken } from '@/lib/agent/checks'
import { resolveSettings } from '@/lib/agent/settings'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

/** Tests the saved key for a provider without ever echoing it back. */
export async function POST(request: Request) {
  let body: { target?: unknown }
  try {
    body = (await request.json()) as { target?: unknown }
  } catch {
    return Response.json({ error: 'So‘rov tanasi JSON bo‘lishi kerak' }, { status: 400 })
  }

  const target = body?.target
  if (target !== 'gemini' && target !== 'hf') {
    return Response.json({ error: 'target “gemini” yoki “hf” bo‘lishi kerak' }, { status: 400 })
  }

  const settings = await resolveSettings()

  if (target === 'gemini') {
    if (!settings.geminiApiKey) return Response.json({ ok: false, message: 'Gemini kaliti saqlanmagan.' })
    const result = await checkGeminiKey(settings.geminiApiKey, settings.geminiModel)
    return Response.json(result, { headers: { 'Cache-Control': 'no-store' } })
  }

  if (!settings.hfToken) return Response.json({ ok: false, message: 'HF tokeni saqlanmagan.' })
  const result = await checkHfToken(settings.hfToken)
  return Response.json(result, { headers: { 'Cache-Control': 'no-store' } })
}
