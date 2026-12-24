import { randomUUID } from 'node:crypto'
import { mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { z } from 'zod'
import { DATA_DIR, JOB_ID_PATTERN } from '@/lib/video/assets'
import { formatBytes, formatSeconds } from '@/lib/video/format'
import { createRenderJob, getRenderJob } from '@/lib/video/jobs'
import { ASPECTS } from '@/lib/video/presets'
import { probeVideo } from '@/lib/video/probe'
import { parseRenderSpec, SpecError } from '@/lib/video/spec'
import type { AspectId, RenderOutput } from '@/lib/video/types'
import { buildCaptions, buildVoiceTrack, composeRenderSpec, planFromVoices } from './compose'
import { buildImagePrompt, generateScript, ScriptError } from './director'
import {
  animateWithLtx,
  animateWithWan,
  extractPoster,
  generateImage,
  HfSpaceError,
  normalizeImage,
  prepareKeyframe,
} from './media'
import { resolveSettings } from './settings'
import { synthesizeNarration } from './tts'
import {
  initialSteps,
  type AgentLogEntry,
  type AgentRun,
  type AgentRunOptions,
  type AgentScene,
  type AgentStepKey,
} from './types'
import { VOICE_LOCALES, voiceFor, voiceShortName } from './voices'

export const AGENT_RUNS_DIR = path.join(DATA_DIR, 'runs')
export const AGENT_ASSETS_DIR = path.join(DATA_DIR, 'assets')

const IMAGE_REQUEST_SIZE: Record<AspectId, { width: number; height: number }> = {
  '9:16': { width: 768, height: 1344 },
  '4:5': { width: 800, height: 1000 },
  '1:1': { width: 896, height: 896 },
  '16:9': { width: 1280, height: 720 },
}

const LTX_SIZE: Record<AspectId, { width: number; height: number }> = {
  '9:16': { width: 512, height: 896 },
  '4:5': { width: 640, height: 800 },
  '1:1': { width: 640, height: 640 },
  '16:9': { width: 896, height: 512 },
}

const RENDER_TIMEOUT_MS = 10 * 60_000
const STALE_RUN_MS = 25_000

export class RunInputError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'RunInputError'
  }
}

const runInputSchema = z.object({
  idea: z
    .string()
    .trim()
    .min(8, 'G‘oyani kamida 8 belgi bilan yozing')
    .max(600, 'G‘oya juda uzun (maksimum 600 belgi)'),
  options: z
    .object({
      language: z.enum(['uz', 'ru', 'en']).optional(),
      gender: z.enum(['female', 'male']).optional(),
      mediaMode: z.enum(['video', 'image', 'auto']).optional(),
      aspect: z.enum(['9:16', '4:5', '1:1', '16:9']).optional(),
      platform: z.enum(['tiktok', 'reels', 'shorts', 'feed', 'youtube']).optional(),
      quality: z.enum(['draft', 'standard', 'high']).optional(),
      music: z.boolean().optional(),
    })
    .optional(),
})

/* --------------------------------- storage --------------------------------- */

interface QueueState {
  chain: Promise<void>
  active: Set<string>
  queued: Set<string>
}

const QUEUE_KEY = '__videoAgentRunQueue'

function queueState(): QueueState {
  const store = globalThis as unknown as Record<string, QueueState | undefined>
  if (!store[QUEUE_KEY]) store[QUEUE_KEY] = { chain: Promise.resolve(), active: new Set(), queued: new Set() }
  return store[QUEUE_KEY]!
}

function runDir(id: string): string {
  return path.join(AGENT_RUNS_DIR, id)
}

function assetSrc(runId: string, name: string): string {
  return `@data/assets/${runId}/${name}`
}

function runAssetPath(runId: string, name: string): string {
  return path.join(AGENT_ASSETS_DIR, runId, name)
}

async function writeJsonAtomic(file: string, value: unknown): Promise<void> {
  const tmp = `${file}.${Math.random().toString(36).slice(2)}.tmp`
  await writeFile(tmp, JSON.stringify(value, null, 2), 'utf8')
  await rename(tmp, file)
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}

function seedFor(id: string, index: number, salt = 0): number {
  let hash = 2166136261 ^ salt
  for (const char of `${id}:${index}`) {
    hash ^= char.charCodeAt(0)
    hash = Math.imul(hash, 16777619)
  }
  return Math.abs(hash % 900000) + 1000
}

/* ----------------------------------- API ----------------------------------- */

export async function createAgentRun(input: unknown): Promise<AgentRun> {
  const parsed = runInputSchema.safeParse(input ?? {})
  if (!parsed.success) {
    throw new RunInputError(parsed.error.issues[0]?.message ?? 'So‘rov noto‘g‘ri')
  }
  const options: AgentRunOptions = {
    language: parsed.data.options?.language ?? 'uz',
    gender: parsed.data.options?.gender ?? 'female',
    mediaMode: parsed.data.options?.mediaMode ?? 'auto',
    aspect: parsed.data.options?.aspect ?? '9:16',
    platform: parsed.data.options?.platform ?? 'tiktok',
    quality: parsed.data.options?.quality ?? 'standard',
    music: parsed.data.options?.music ?? true,
  }

  const id = `a${Date.now().toString(36)}${randomUUID().replace(/-/g, '').slice(0, 6)}`
  const dir = runDir(id)
  await mkdir(dir, { recursive: true })
  await mkdir(path.join(AGENT_ASSETS_DIR, id), { recursive: true })

  const run: AgentRun = {
    id,
    status: 'queued',
    idea: parsed.data.idea,
    options,
    createdAt: Date.now(),
    steps: initialSteps(),
    scenes: [],
    log: [],
  }

  await writeJsonAtomic(path.join(dir, 'run.json'), run)

  const state = queueState()
  state.queued.add(id)
  state.chain = state.chain.then(() => executeRun(run)).catch(() => {})
  return run
}

export async function getAgentRun(id: string): Promise<AgentRun | null> {
  if (!JOB_ID_PATTERN.test(id)) return null
  try {
    const raw = await readFile(path.join(runDir(id), 'run.json'), 'utf8')
    const run = JSON.parse(raw) as AgentRun
    if (run.status === 'queued' || run.status === 'running') {
      const state = queueState()
      const busy = state.active.has(id) || state.queued.has(id)
      const age = Date.now() - (run.startedAt ?? run.createdAt)
      if (!busy && age > STALE_RUN_MS) {
        run.status = 'error'
        run.error = 'Agent jarayoni uzildi (server qayta ishga tushdi). Qayta urinib ko‘ring.'
        run.finishedAt = Date.now()
        for (const step of run.steps) {
          if (step.status === 'active') {
            step.status = 'error'
            step.detail = 'Uzildi'
          }
        }
      }
    }
    return run
  } catch {
    return null
  }
}

/* --------------------------------- pipeline -------------------------------- */

async function executeRun(run: AgentRun): Promise<void> {
  const state = queueState()
  state.queued.delete(run.id)
  state.active.add(run.id)

  const dir = runDir(run.id)
  const assetsDir = path.join(AGENT_ASSETS_DIR, run.id)
  const runFile = path.join(dir, 'run.json')
  let lastPersist = 0
  let writes: Promise<void> = Promise.resolve()

  run.startedAt = Date.now()
  run.status = 'running'

  const log = (text: string) => {
    const entry: AgentLogEntry = { t: Date.now() - (run.startedAt ?? Date.now()), text }
    run.log.push(entry)
    if (run.log.length > 60) run.log = run.log.slice(-60)
  }
  const persist = (force = false): Promise<void> => {
    const now = Date.now()
    if (!force && now - lastPersist < 250) return writes
    lastPersist = now
    const snapshot = JSON.parse(JSON.stringify(run)) as AgentRun
    writes = writes
      .then(() => writeJsonAtomic(runFile, snapshot))
      .catch(() => {})
    return writes
  }
  const stepOf = (key: AgentStepKey) => {
    const step = run.steps.find((s) => s.key === key)
    if (!step) throw new Error(`Qadam topilmadi: ${key}`)
    return step
  }
  const begin = (key: AgentStepKey, detail: string) => {
    const step = stepOf(key)
    step.status = 'active'
    step.startedAt = Date.now()
    step.detail = detail
    log(`${step.label}: boshlandi`)
    return persist(true)
  }
  const finish = (key: AgentStepKey, detail: string) => {
    const step = stepOf(key)
    step.status = 'done'
    step.finishedAt = Date.now()
    step.detail = detail
    log(`${step.label}: ${detail}`)
    return persist(true)
  }

  let activeKey: AgentStepKey = 'script'

  try {
    const settings = await resolveSettings()
    await mkdir(assetsDir, { recursive: true })
    await persist(true)

    /* ------------------------------- 1. Ssenariy ------------------------------ */
    activeKey = 'script'
    await begin('script', settings.geminiApiKey ? `Gemini · ${settings.geminiModel}` : 'Kalitsiz Rejissyor')

    const script = await generateScript({
      idea: run.idea,
      language: run.options.language,
      platform: run.options.platform,
      aspect: run.options.aspect,
      mediaMode: run.options.mediaMode,
      settings,
    })
    const draft = script.draft
    run.title = draft.title
    run.hook = draft.hook
    run.scriptProvider = script.provider
    run.scriptModel = script.model
    run.scenes = draft.scenes.map((scene, index): AgentScene => ({
      index,
      label: scene.label,
      narration: scene.narration,
      visualPrompt: draft.visualStyle ? `${scene.visualPrompt}. ${draft.visualStyle}` : scene.visualPrompt,
      duration: scene.duration,
      motion: scene.motion,
      media: scene.media,
    }))
    if (script.note) log(script.note)
    const plannedTotal = draft.scenes.reduce((sum, scene) => sum + scene.duration, 0)
    await finish(
      'script',
      `${script.provider === 'gemini' ? 'Gemini' : 'Pollinations'} · ${draft.scenes.length} sahna · ~${Math.round(plannedTotal)} s`,
    )

    /* --------------------------------- 2. Ovoz -------------------------------- */
    activeKey = 'voice'
    const locale = VOICE_LOCALES[run.options.language]
    const voiceId = voiceFor(run.options.language, run.options.gender)
    run.voiceId = voiceId
    const sceneCount = run.scenes.length
    await begin('voice', `0/${sceneCount} · ${voiceShortName(voiceId)}`)

    for (const scene of run.scenes) {
      const step = stepOf('voice')
      step.detail = `Ovoz ${scene.index + 1}/${sceneCount} · ${voiceShortName(voiceId)}`
      await persist()
      const result = await synthesizeNarration({
        text: scene.narration,
        voice: voiceId,
        locale: locale.locale,
        outFile: runAssetPath(run.id, `voice-${scene.index + 1}.mp3`),
      })
      scene.voiceDuration = Math.round(result.duration * 100) / 100
      scene.words = result.words
      log(`Ovoz ${scene.index + 1}: ${result.duration.toFixed(2)} s · ${result.words.length} so‘z`)
      await persist(true)
    }

    const plan = planFromVoices(run.scenes.map((scene) => scene.voiceDuration ?? 4))
    run.scenes.forEach((scene, index) => {
      scene.duration = plan.scenes[index].duration
    })
    if (plan.total > 170) throw new Error(`Video juda uzun (${Math.round(plan.total)} s). G‘oyani qisqartiring.`)

    const voiceTotal = run.scenes.reduce((sum, scene) => sum + (scene.voiceDuration ?? 0), 0)
    await finish('voice', `${sceneCount} sahna · nutq ${formatSeconds(voiceTotal, 1)} · ${voiceShortName(voiceId)}`)

    /* --------------------------------- 3. Kadr -------------------------------- */
    activeKey = 'media'
    await begin('media', `0/${sceneCount} kadr`)
    const canvas = ASPECTS[run.options.aspect]
    const request = IMAGE_REQUEST_SIZE[run.options.aspect]
    const wantVideo = run.options.mediaMode !== 'image'
    let wanQuota = false
    let ltxQuota = false
    let videoCount = 0
    let stillCount = 0

    for (const scene of run.scenes) {
      const step = stepOf('media')
      const tag = `Kadr ${scene.index + 1}/${sceneCount}`
      const imagePath = runAssetPath(run.id, `scene-${scene.index + 1}.jpg`)
      const rawPath = runAssetPath(run.id, `scene-${scene.index + 1}.raw`)

      step.detail = `${tag} · rasm chizilmoqda`
      await persist(true)

      try {
        await generateImage({
          prompt: buildImagePrompt(scene.visualPrompt, '', run.options.aspect),
          width: request.width,
          height: request.height,
          seed: seedFor(run.id, scene.index),
          outFile: rawPath,
          onAttempt: (text) => {
            step.detail = `${tag} · ${text}`
            void persist()
          },
        })
        await normalizeImage({ src: rawPath, dest: imagePath, width: canvas.width, height: canvas.height })
        await rm(rawPath, { force: true })
      } catch (error) {
        throw new Error(`${tag}: rasm yaratilmadi — ${errorMessage(error)}`)
      }
      scene.image = assetSrc(run.id, `scene-${scene.index + 1}.jpg`)
      log(`Kadr ${scene.index + 1}: rasm tayyor (Pollinations, ${canvas.width}×${canvas.height})`)

      const wantsClip = wantVideo && (run.options.mediaMode === 'video' || scene.media === 'video') && !(wanQuota && ltxQuota)
      let animated = false

      if (wantsClip) {
        const clipPath = runAssetPath(run.id, `scene-${scene.index + 1}.mp4`)
        const onStatus = (text: string) => {
          step.detail = `${tag} · ${text}`
          void persist()
        }

        if (!wanQuota) {
          const keyframePath = runAssetPath(run.id, `scene-${scene.index + 1}-key.jpg`)
          try {
            step.detail = `${tag} · Wan 2.2 ga yuborilmoqda`
            await persist(true)
            await prepareKeyframe({ src: imagePath, dest: keyframePath, width: canvas.width, height: canvas.height, maxSide: 960 })
            const seconds = Math.min(5, Math.max(3, Math.round(scene.voiceDuration ?? scene.duration)))
            await animateWithWan({
              imageFile: keyframePath,
              prompt: scene.visualPrompt,
              seconds,
              seed: seedFor(run.id, scene.index, 7),
              token: settings.hfToken,
              space: settings.wanSpace,
              outFile: clipPath,
              onStatus,
            })
            scene.video = assetSrc(run.id, `scene-${scene.index + 1}.mp4`)
            scene.mediaSource = 'hf-wan'
            animated = true
            log(`Kadr ${scene.index + 1}: Wan 2.2 klip tayyor (${seconds} s)`)
          } catch (error) {
            const reason = errorMessage(error)
            if (error instanceof HfSpaceError && error.code === 'quota') wanQuota = true
            log(`Kadr ${scene.index + 1}: Wan ishlamadi — ${reason}`)
            await persist(true)
          } finally {
            await rm(keyframePath, { force: true }).catch(() => {})
          }
        }

        if (!animated && !ltxQuota) {
          try {
            step.detail = `${tag} · LTX ga yuborilmoqda`
            await persist(true)
            const ltx = LTX_SIZE[run.options.aspect]
            await animateWithLtx({
              prompt: scene.visualPrompt,
              width: ltx.width,
              height: ltx.height,
              seconds: 2,
              seed: seedFor(run.id, scene.index, 13),
              token: settings.hfToken,
              space: settings.ltxSpace,
              outFile: clipPath,
              onStatus,
            })
            scene.video = assetSrc(run.id, `scene-${scene.index + 1}.mp4`)
            scene.mediaSource = 'hf-ltx'
            animated = true
            log(`Kadr ${scene.index + 1}: LTX-Video klip tayyor (2 s)`)
          } catch (error) {
            const reason = errorMessage(error)
            if (error instanceof HfSpaceError && error.code === 'quota') ltxQuota = true
            log(`Kadr ${scene.index + 1}: LTX ishlamadi — ${reason}`)
            await persist(true)
          }
        }
      }

      if (animated) {
        videoCount++
        try {
          const probe = await probeVideo(runAssetPath(run.id, `scene-${scene.index + 1}.mp4`))
          scene.clipDurationSec = Math.round(probe.duration * 100) / 100
          const posterPath = runAssetPath(run.id, `scene-${scene.index + 1}-poster.jpg`)
          await extractPoster({ video: clipPathFor(run.id, scene), dest: posterPath })
          scene.image = assetSrc(run.id, `scene-${scene.index + 1}-poster.jpg`)
        } catch (error) {
          log(`Kadr ${scene.index + 1}: poster olinmadi (${errorMessage(error)}) — rasm qoldirildi`)
        }
        step.detail = `${tag} · ${scene.mediaSource === 'hf-wan' ? 'Wan 2.2 klip' : 'LTX klip'} tayyor`
      } else {
        stillCount++
        scene.mediaSource = 'pollinations'
        scene.note = wantsClip ? (wanQuota && ltxQuota ? 'HF bepul navbati band — Ken Burns' : 'Klip chiqmadi — Ken Burns') : undefined
        if (wantsClip) log(`Kadr ${scene.index + 1}: Ken Burns (rasm + zoom) ishlatiladi`)
        step.detail = `${tag} · rasm + Ken Burns tayyor`
      }
      await persist(true)
    }

    await finish(
      'media',
      `${videoCount} video klip · ${stillCount} rasm (Ken Burns)${wanQuota ? ' · HF navbati band' : ''}`,
    )

    /* -------------------------------- 4. Montaj ------------------------------- */
    activeKey = 'compose'
    await begin('compose', 'Ovoz yo‘li va subtitrlar yig‘ilmoqda')

    const voiceTrack = runAssetPath(run.id, 'voice.m4a')
    await buildVoiceTrack({
      voiceFiles: run.scenes.map((scene) => runAssetPath(run.id, `voice-${scene.index + 1}.mp3`)),
      plan,
      outFile: voiceTrack,
      cwd: assetsDir,
    })

    const spec = composeRenderSpec({
      title: run.title ?? 'AI video',
      hook: run.hook,
      options: run.options,
      scenes: run.scenes,
      plan,
      voiceFile: assetSrc(run.id, 'voice.m4a'),
    })
    const captions = buildCaptions(plan, run.scenes, run.hook)
    try {
      parseRenderSpec(spec)
    } catch (error) {
      if (error instanceof SpecError) throw new Error(`Retsept tekshiruvdan o‘tmadi: ${error.message}`)
      throw error
    }
    run.spec = spec
    await writeJsonAtomic(path.join(dir, 'spec.json'), spec)
    await finish(
      'compose',
      `Retsept tayyor · ${plan.scenes.length} sahna · ${formatSeconds(plan.total, 1)} · ${captions.length} subtitr`,
    )

    /* -------------------------------- 5. Render ------------------------------- */
    activeKey = 'render'
    await begin('render', 'FFmpeg navbatga qo‘yilmoqda')
    const job = await createRenderJob({ spec, options: { aspect: run.options.aspect, quality: run.options.quality } })
    run.renderJobId = job.id
    log(`Render ishi: ${job.id}`)
    await persist(true)

    const output = await waitForRender(job.id, async (current) => {
      const step = stepOf('render')
      step.detail = `FFmpeg ${Math.round(current.progress)}% · ${current.stage}`
      await persist()
    })

    run.status = 'done'
    run.finishedAt = Date.now()
    stepOf('render').status = 'done'
    stepOf('render').finishedAt = Date.now()
    stepOf('render').detail = `${formatSeconds(output.duration, 1)} · ${formatBytes(output.sizeBytes)} · ${(output.renderMs / 1000).toFixed(1)} s`
    log(`Tayyor · ${job.id} · ${formatBytes(output.sizeBytes)}`)
    await persist(true)
  } catch (error) {
    const message = error instanceof ScriptError || error instanceof HfSpaceError ? error.message : errorMessage(error)
    const step = run.steps.find((s) => s.key === activeKey)
    if (step && step.status === 'active') {
      step.status = 'error'
      step.detail = message
      step.finishedAt = Date.now()
    }
    run.status = 'error'
    run.error = message
    run.finishedAt = Date.now()
    log(`Xato: ${message}`)
    await persist(true)
  } finally {
    state.active.delete(run.id)
  }
}

function clipPathFor(runId: string, scene: AgentScene): string {
  return runAssetPath(runId, `scene-${scene.index + 1}.mp4`)
}

async function waitForRender(
  jobId: string,
  onTick: (job: { progress: number; stage: string }) => Promise<void>,
): Promise<RenderOutput> {
  const deadline = Date.now() + RENDER_TIMEOUT_MS
  for (;;) {
    await sleep(700)
    const current = await getRenderJob(jobId)
    if (!current) throw new Error('Render holati topilmadi')
    if (current.status === 'done' && current.output) return current.output
    if (current.status === 'error') throw new Error(current.error ?? 'Render xatosi')
    await onTick({ progress: current.progress, stage: current.stage })
    if (Date.now() > deadline) throw new Error('Render vaqti tugadi (10 daqiqa)')
  }
}
