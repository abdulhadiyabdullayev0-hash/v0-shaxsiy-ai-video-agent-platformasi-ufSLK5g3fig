// Smoke test for the Phase 1 engine against a running dev server:
//   node scripts/render-demo.ts [quality] [aspect]
// Prints job progress and the final output metadata.
import { buildDemoSpec, variantOptions } from '../lib/video/demo-spec.ts'
import type { AspectId, QualityId } from '../lib/video/types.ts'

const quality = (process.argv[2] ?? 'draft') as QualityId
const aspectArg = process.argv[3] as AspectId | undefined
const base = process.env.BASE_URL ?? 'http://localhost:3000'

const spec = buildDemoSpec()
const options = aspectArg ? variantOptions(aspectArg, quality) : { quality }

const created = await fetch(`${base}/api/render`, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ spec, options }),
})
const payload = (await created.json()) as { id?: string; error?: string }
if (!created.ok || !payload.id) {
  console.error('POST /api/render failed', created.status, payload)
  process.exit(1)
}
console.log('job', payload.id, 'quality', quality, 'aspect', options.aspect ?? spec.aspect)

let lastLine = ''
for (;;) {
  await new Promise((r) => setTimeout(r, 500))
  const res = await fetch(`${base}/api/render/${payload.id}`)
  const job = (await res.json()) as {
    status: string
    stage: string
    progress: number
    speed?: number
    error?: string
    log: { t: number; text: string }[]
    output?: Record<string, unknown>
  }
  const line = `${job.status.padEnd(10)} ${job.progress.toFixed(1).padStart(5)}% ${job.speed ? job.speed.toFixed(2) + 'x' : '   '} ${job.stage}`
  if (line !== lastLine) {
    console.log(line)
    lastLine = line
  }
  if (job.status === 'done') {
    console.log('log:', job.log.map((l) => l.text).join(' → '))
    console.log('output:', JSON.stringify(job.output, null, 2))
    break
  }
  if (job.status === 'error') {
    console.error('failed:', job.error)
    console.error('log:', job.log.map((l) => l.text).join(' → '))
    process.exit(1)
  }
}
