import { getPublicSettings, SettingsError, updateSettings, type SettingsPatch } from '@/lib/agent/settings'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function GET() {
  const settings = await getPublicSettings()
  return Response.json(settings, { headers: { 'Cache-Control': 'no-store' } })
}

function readKeyField(payload: Record<string, unknown>, field: 'geminiApiKey' | 'hfToken'): { present: boolean; value?: string | null; invalid?: boolean } {
  if (!(field in payload)) return { present: false }
  const raw = payload[field]
  if (raw === null || raw === '') return { present: true, value: null }
  if (typeof raw !== 'string') return { present: true, invalid: true }
  return { present: true, value: raw }
}

export async function POST(request: Request) {
  let body: unknown
  try {
    body = await request.json()
  } catch {
    return Response.json({ error: 'So‘rov tanasi JSON bo‘lishi kerak' }, { status: 400 })
  }
  const payload = (body ?? {}) as Record<string, unknown>
  const patch: SettingsPatch = {}

  for (const field of ['geminiApiKey', 'hfToken'] as const) {
    const entry = readKeyField(payload, field)
    if (!entry.present) continue
    if (entry.invalid) return Response.json({ error: 'Kalit matn ko‘rinishida bo‘lishi kerak' }, { status: 400 })
    patch[field] = entry.value ?? null
  }

  try {
    const settings = await updateSettings(patch)
    return Response.json(settings, { headers: { 'Cache-Control': 'no-store' } })
  } catch (error) {
    if (error instanceof SettingsError) return Response.json({ error: error.message }, { status: 400 })
    console.log('[v0] settings update failed:', error)
    return Response.json({ error: 'Sozlamalar saqlanmadi' }, { status: 500 })
  }
}
