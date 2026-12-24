import { createAgentRun, RunInputError } from '@/lib/agent/runs'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function POST(request: Request) {
  let body: unknown
  try {
    body = await request.json()
  } catch {
    return Response.json({ error: 'So‘rov tanasi JSON bo‘lishi kerak' }, { status: 400 })
  }

  try {
    const run = await createAgentRun(body)
    return Response.json({ id: run.id, status: run.status }, { status: 201 })
  } catch (error) {
    if (error instanceof RunInputError) return Response.json({ error: error.message }, { status: 400 })
    console.log('[v0] agent run creation failed:', error)
    return Response.json({ error: 'Agent navbatga qo‘yilmadi' }, { status: 500 })
  }
}
