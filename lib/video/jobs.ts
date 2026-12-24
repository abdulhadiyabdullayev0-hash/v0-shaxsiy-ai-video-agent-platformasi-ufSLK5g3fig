import { randomUUID } from 'node:crypto'
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { JOB_ID_PATTERN, jobDir } from './assets'
import { formatBytes } from './format'
import { QUALITY } from './presets'
import { renderVideo, type RenderStage } from './render'
import { parseRenderOptions, parseRenderSpec } from './spec'
import type { RenderJob, RenderOptions, RenderSpec } from './types'

interface QueueState {
  chain: Promise<void>
  active: Map<string, AbortController>
  queued: Set<string>
}

const STATE_KEY = '__videoAgentQueue'

function queueState(): QueueState {
  const store = globalThis as unknown as Record<string, QueueState | undefined>
  if (!store[STATE_KEY]) store[STATE_KEY] = { chain: Promise.resolve(), active: new Map(), queued: new Set() }
  return store[STATE_KEY]!
}

async function writeJsonAtomic(file: string, value: unknown): Promise<void> {
  const tmp = `${file}.${Math.random().toString(36).slice(2)}.tmp`
  await writeFile(tmp, JSON.stringify(value, null, 2), 'utf8')
  await rename(tmp, file)
}

const STAGE_STATUS: Record<RenderStage, RenderJob['status']> = {
  preparing: 'preparing',
  rendering: 'rendering',
  finalizing: 'finalizing',
}

const STAGE_TEXT: Record<RenderStage, string> = {
  preparing: 'Fayllar tayyorlanmoqda',
  rendering: 'FFmpeg video kodlamoqda',
  finalizing: 'Poster va metama’lumot',
}

export async function createRenderJob(input: { spec: unknown; options?: unknown }): Promise<RenderJob> {
  const spec = parseRenderSpec(input.spec)
  const options = parseRenderOptions(input.options)
  const id = `r${Date.now().toString(36)}${randomUUID().replace(/-/g, '').slice(0, 8)}`
  const dir = jobDir(id)
  await mkdir(dir, { recursive: true })

  const job: RenderJob = {
    id,
    status: 'queued',
    stage: 'Navbatga qo‘yildi',
    progress: 0,
    createdAt: Date.now(),
    title: spec.title,
    options: {
      aspect: options.aspect ?? spec.aspect,
      quality: options.quality ?? 'standard',
      fitOverride: options.fitOverride,
    },
    log: [],
  }

  await writeJsonAtomic(path.join(dir, 'job.json'), job)
  await writeJsonAtomic(path.join(dir, 'spec.json'), { spec, options })

  const state = queueState()
  state.queued.add(id)
  state.chain = state.chain.then(() => runJob(job, spec, options)).catch(() => {})
  return job
}

async function runJob(job: RenderJob, spec: RenderSpec, options: RenderOptions): Promise<void> {
  const dir = jobDir(job.id)
  const jobFile = path.join(dir, 'job.json')
  const state = queueState()
  const abort = new AbortController()
  state.queued.delete(job.id)
  state.active.set(job.id, abort)

  job.startedAt = Date.now()
  let lastPersist = 0
  let writes: Promise<void> = Promise.resolve()

  const addLog = (text: string) => {
    job.log.push({ t: Date.now() - (job.startedAt ?? Date.now()), text })
    if (job.log.length > 30) job.log = job.log.slice(-30)
  }
  const persist = (force = false): Promise<void> => {
    const now = Date.now()
    if (!force && now - lastPersist < 250) return writes
    lastPersist = now
    const snapshot = JSON.parse(JSON.stringify(job)) as RenderJob
    writes = writes
      .then(() => writeJsonAtomic(jobFile, snapshot))
      .catch(() => {})
    return writes
  }

  try {
    job.status = 'preparing'
    job.stage = 'Retsept tekshirilmoqda'
    addLog(`Retsept qabul qilindi · ${spec.scenes.length} sahna · ${spec.captions.length} subtitr`)
    await persist(true)

    const output = await renderVideo({
      spec,
      options,
      outDir: dir,
      signal: abort.signal,
      onStage: (stage) => {
        job.status = STAGE_STATUS[stage]
        job.stage = STAGE_TEXT[stage]
        if (stage === 'rendering') {
          const q = QUALITY[options.quality ?? 'standard']
          addLog(`FFmpeg boshlandi · ${q.preset} · crf ${q.crf}`)
        }
        if (stage === 'finalizing') addLog('Poster kadri va ffprobe tekshiruvi')
        void persist(true)
      },
      onProgress: (p) => {
        job.progress = p.percent
        if (typeof p.speed === 'number') job.speed = p.speed
        void persist()
      },
    })

    job.status = 'done'
    job.stage = 'Tayyor'
    job.progress = 100
    job.output = output
    job.finishedAt = Date.now()
    addLog(`Tayyor · ${output.duration.toFixed(2)} s · ${formatBytes(output.sizeBytes)} · ${(output.renderMs / 1000).toFixed(1)} s`)
    await writeJsonAtomic(path.join(dir, 'result.json'), output)
    await persist(true)
  } catch (error) {
    job.status = 'error'
    job.stage = 'Xato'
    job.finishedAt = Date.now()
    job.error = error instanceof Error ? error.message : String(error)
    addLog(`Xato: ${job.error}`)
    await persist(true)
  } finally {
    state.active.delete(job.id)
  }
}

export async function getRenderJob(id: string): Promise<RenderJob | null> {
  if (!JOB_ID_PATTERN.test(id)) return null
  try {
    const raw = await readFile(path.join(jobDir(id), 'job.json'), 'utf8')
    const job = JSON.parse(raw) as RenderJob
    const inFlight = job.status === 'queued' || job.status === 'preparing' || job.status === 'rendering' || job.status === 'finalizing'
    const state = queueState()
    if (inFlight && !state.active.has(id) && !state.queued.has(id)) {
      const age = Date.now() - (job.startedAt ?? job.createdAt)
      if (age > 15_000) {
        job.status = 'error'
        job.stage = 'Uzildi'
        job.error = 'Render jarayoni uzildi (server qayta ishga tushdi). Qayta urinib ko‘ring.'
        job.finishedAt = Date.now()
      }
    }
    return job
  } catch {
    return null
  }
}
