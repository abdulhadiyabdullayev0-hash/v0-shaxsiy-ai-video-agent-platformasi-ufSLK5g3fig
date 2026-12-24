import { createRenderJob } from '@/lib/video/jobs'
import { SpecError } from '@/lib/video/spec'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function POST(request: Request) {
  let body: unknown
  try {
    body = await request.json()
  } catch {
    return Response.json({ error: 'So‘rov tanasi JSON bo‘lishi kerak' }, { status: 400 })
  }

  const payload = (body ?? {}) as { spec?: unknown; options?: unknown }

  try {
    const job = await createRenderJob({ spec: payload.spec, options: payload.options })
    return Response.json({ id: job.id, status: job.status }, { status: 201 })
  } catch (error) {
    if (error instanceof SpecError) {
      return Response.json({ error: error.message }, { status: 400 })
    }
    console.log('[v0] render job creation failed:', error)
    return Response.json({ error: 'Render navbatga qo‘yilmadi' }, { status: 500 })
  }
}
