import { getRenderJob } from '@/lib/video/jobs'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params
  const job = await getRenderJob(id)
  if (!job) return Response.json({ error: 'Render topilmadi' }, { status: 404 })
  return Response.json(job, { headers: { 'Cache-Control': 'no-store' } })
}
