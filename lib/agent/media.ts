import { readFile, writeFile } from 'node:fs/promises'
import { Client } from '@gradio/client'
import { runFfmpeg } from '@/lib/video/ffmpeg'

export type HfErrorCode = 'quota' | 'timeout' | 'failed'

export class HfSpaceError extends Error {
  readonly code: HfErrorCode
  constructor(code: HfErrorCode, message: string) {
    super(message)
    this.name = 'HfSpaceError'
    this.code = code
  }
}

export class ImageGenError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'ImageGenError'
  }
}

const IMAGE_HOST = 'image.pollinations.ai'
const MEDIA_MAX_BYTES = 64 * 1024 * 1024
const ALLOWED_DOWNLOAD_HOSTS = [/(^|\.)hf\.space$/i, /(^|\.)huggingface\.co$/i, /(^|\.)gradio\.live$/i, /(^|\.)gradio\.app$/i]

const NEGATIVE_PROMPT = 'blurry, jittery, distorted, deformed, text, watermark, logo, low quality, static frame'

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}

/* ------------------------------- Pollinations ------------------------------- */

function looksLikeImage(buffer: Buffer): boolean {
  if (buffer.length < 12) return false
  const jpeg = buffer[0] === 0xff && buffer[1] === 0xd8
  const png = buffer.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))
  const webp = buffer.subarray(0, 4).toString('latin1') === 'RIFF' && buffer.subarray(8, 12).toString('latin1') === 'WEBP'
  return jpeg || png || webp
}

function looksLikeMp4(buffer: Buffer): boolean {
  return buffer.length > 16 && buffer.subarray(4, 8).toString('latin1') === 'ftyp'
}

/** Anonymous Pollinations asks for a pause: "Free limit reached: 1 image every 45 seconds ... Retry after 9s". */
function parseRetryAfterMs(body: string, header: string | null): number | null {
  const match = /retry after (\d+)\s*s/i.exec(body)
  if (match) return Math.min(75_000, Number(match[1]) * 1000 + 1200)
  const seconds = header ? Number(header) : NaN
  if (Number.isFinite(seconds) && seconds >= 0) return Math.min(75_000, seconds * 1000 + 1200)
  return null
}

async function waitWithTicker(ms: number, tick?: (text: string) => void): Promise<void> {
  const until = Date.now() + ms
  while (Date.now() < until) {
    const remaining = Math.max(1, Math.ceil((until - Date.now()) / 1000))
    tick?.(`Pollinations bepul navbati (1 rasm / 45 s) — ${remaining} s`)
    await sleep(Math.min(1000, Math.max(50, until - Date.now())))
  }
}

/**
 * Keyless Pollinations image generation. The anonymous tier serves one image
 * every 45 seconds per network and answers 402 with an exact "Retry after Ns",
 * so we wait out the free queue (with a live ticker) instead of hammering it.
 */
export async function generateImage(args: {
  prompt: string
  width: number
  height: number
  seed: number
  outFile: string
  onAttempt?: (text: string) => void
}): Promise<{ model: string }> {
  const url = new URL(`https://${IMAGE_HOST}/prompt/${encodeURIComponent(args.prompt)}`)
  url.searchParams.set('width', String(args.width))
  url.searchParams.set('height', String(args.height))
  url.searchParams.set('nologo', 'true')
  url.searchParams.set('seed', String(args.seed))
  url.searchParams.set('enhance', 'false')
  const explicitModel = process.env.POLLINATIONS_MODEL?.trim()
  if (explicitModel) url.searchParams.set('model', explicitModel)

  let lastReason = ''
  let waits = 0
  const maxWaits = 6

  for (let attempt = 0; attempt < 12; attempt++) {
    let waitMs = 0
    try {
      const response = await fetch(url, {
        headers: { Accept: 'image/jpeg,image/png,image/webp' },
        signal: AbortSignal.timeout(100_000),
      })

      if (response.ok) {
        const type = response.headers.get('content-type') ?? ''
        if (!type.startsWith('image/')) {
          lastReason = 'javob rasm emas'
          waitMs = 4000
        } else {
          const buffer = Buffer.from(await response.arrayBuffer())
          if (!buffer.length || buffer.length > MEDIA_MAX_BYTES) throw new ImageGenError('Rasm hajmi noto‘g‘ri')
          if (!looksLikeImage(buffer)) throw new ImageGenError('Rasm fayli buzilgan')
          await writeFile(args.outFile, buffer)
          return { model: explicitModel ?? 'sana' }
        }
      } else {
        const bodyText = await response.text().catch(() => '')
        lastReason = `HTTP ${response.status}`
        if (response.status === 402 || response.status === 429) {
          if (waits >= maxWaits) break
          waits++
          // "Retry after Ns" is rounded down server-side, so add a margin that
          // grows with each refused attempt instead of re-hitting the limit.
          const retry = parseRetryAfterMs(bodyText, response.headers.get('retry-after')) ?? 15_000
          waitMs = Math.min(90_000, retry + 1500 + waits * 2500)
        } else if (response.status >= 500) {
          if (waits >= maxWaits) break
          waits++
          waitMs = 3000 * waits + 2000
        } else {
          break
        }
      }
    } catch (error) {
      if (error instanceof ImageGenError) throw error
      lastReason = errorMessage(error)
      if (waits >= maxWaits) break
      waits++
      waitMs = 3000 * waits
    }

    if (waitMs > 0) await waitWithTicker(waitMs, args.onAttempt)
  }

  throw new ImageGenError(
    `Pollinations rasm xizmati javob bermadi (${lastReason || 'sabab noma’lum'}). Bepul navbat band — birozdan so‘ng qayta urinib ko‘ring.`,
  )
}

/* ---------------------------------- ffmpeg ---------------------------------- */

/** Anonymous Pollinations burns a small logo into the bottom-right corner even with nologo=true. */
const WATERMARK_TRIM = 0.05

/**
 * Scales/crops a generated image to the exact canvas so Ken Burns and clips share
 * one framing, trims the bottom strip that carries Pollinations' logo, and adds a
 * light unsharp pass to counter upscaling softness.
 */
export async function normalizeImage(args: { src: string; dest: string; width: number; height: number }): Promise<void> {
  const stagedH = Math.round((args.height * (1 + WATERMARK_TRIM)) / 2) * 2
  const filter = [
    `scale=${args.width}:${stagedH}:force_original_aspect_ratio=increase:flags=lanczos`,
    `crop=${args.width}:${stagedH}`,
    'unsharp=5:5:0.55:5:5:0.0',
    `crop=${args.width}:${args.height}:0:0`,
    'format=yuvj420p',
  ].join(',')
  await runFfmpeg(
    ['-y', '-hide_banner', '-loglevel', 'error', '-i', args.src, '-vf', filter, '-frames:v', '1', '-q:v', '2', args.dest],
    { cwd: process.cwd(), totalDuration: 1 },
  )
}

/** Small JPEG keyframe (long side ≤ maxSide) used as the image-to-video conditioning frame. */
export async function prepareKeyframe(args: { src: string; dest: string; width: number; height: number; maxSide: number }): Promise<void> {
  const scale = Math.min(1, args.maxSide / Math.max(args.width, args.height))
  const w = Math.max(2, Math.round((args.width * scale) / 2) * 2)
  const h = Math.max(2, Math.round((args.height * scale) / 2) * 2)
  await runFfmpeg(
    ['-y', '-hide_banner', '-loglevel', 'error', '-i', args.src, '-vf', `scale=${w}:${h}:flags=lanczos`, '-frames:v', '1', '-q:v', '3', args.dest],
    { cwd: process.cwd(), totalDuration: 1 },
  )
}

export async function extractPoster(args: { video: string; dest: string }): Promise<void> {
  await runFfmpeg(
    ['-y', '-hide_banner', '-loglevel', 'error', '-ss', '0.15', '-i', args.video, '-frames:v', '1', '-q:v', '2', args.dest],
    { cwd: process.cwd(), totalDuration: 1 },
  )
}

/* ------------------------------ Hugging Face -------------------------------- */

/**
 * Runs one Space endpoint. `predict()` is used instead of iterating `submit()`
 * events because the free ZeroGPU quota error arrives as a rejected promise —
 * the event stream just closes, which would hide the reason from the studio log.
 */
async function runPrediction(
  client: Client,
  endpoint: string,
  payload: Record<string, unknown>,
  opts: { timeoutMs: number; onStatus?: (text: string) => void },
): Promise<unknown[]> {
  opts.onStatus?.('HF Space navbatiga yuborildi…')
  let timer: ReturnType<typeof setTimeout> | undefined
  try {
    const result = await Promise.race([
      client.predict(endpoint, payload),
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new HfSpaceError('timeout', 'HF Space belgilangan vaqtda javob bermadi')), opts.timeoutMs)
      }),
    ])
    const data = (result as { data?: unknown[] } | null)?.data
    if (!Array.isArray(data)) throw new HfSpaceError('failed', 'HF Space bo‘sh javob qaytardi')
    opts.onStatus?.('video tayyor')
    return data
  } catch (error) {
    if (error instanceof HfSpaceError) throw error
    const reason = errorMessage(error)
    const lower = reason.toLowerCase()
    if (lower.includes('zerogpu') || lower.includes('quota') || lower.includes('exceeded') || lower.includes('limit')) {
      throw new HfSpaceError('quota', 'HF Space bepul navbati tugadi (ZeroGPU limiti). HF token kiritilsa navbat kengayadi.')
    }
    throw new HfSpaceError('failed', `HF Space xatosi: ${reason.slice(0, 180)}`)
  } finally {
    if (timer) clearTimeout(timer)
  }
}

async function connectSpace(space: string, token: string | null): Promise<Client> {
  if (!/^[\w.-]+\/[\w.-]+$/.test(space)) throw new HfSpaceError('failed', `Space nomi noto‘g‘ri: ${space}`)
  try {
    return token ? await Client.connect(space, { token: token as `hf_${string}` }) : await Client.connect(space)
  } catch (error) {
    throw new HfSpaceError('failed', `HF Space ochilmadi (${space}): ${errorMessage(error).slice(0, 120)}`)
  }
}

function findVideoSource(value: unknown, depth = 0): { kind: 'data' | 'url'; value: string } | null {
  if (depth > 5 || value == null) return null
  if (typeof value === 'string') {
    if (value.startsWith('data:video/')) return { kind: 'data', value }
    if (/^https:\/\//.test(value) && /\.mp4(\?|$)/i.test(value)) return { kind: 'url', value }
    return null
  }
  if (Array.isArray(value)) {
    for (const item of value) {
      const found = findVideoSource(item, depth + 1)
      if (found) return found
    }
    return null
  }
  if (typeof value === 'object') {
    const record = value as Record<string, unknown>
    if (typeof record.video === 'string') {
      const found = findVideoSource(record.video, depth + 1)
      if (found) return found
    }
    if (record.video && typeof record.video === 'object') {
      const nested = findVideoSource(record.video, depth + 1)
      if (nested) return nested
    }
    for (const key of ['url', 'path']) {
      if (typeof record[key] === 'string') {
        const found = findVideoSource(record[key], depth + 1)
        if (found) return found
      }
    }
  }
  return null
}

async function downloadVideo(source: { kind: 'data' | 'url'; value: string }): Promise<Buffer> {
  let buffer: Buffer
  if (source.kind === 'data') {
    const comma = source.value.indexOf(',')
    if (comma < 0) throw new HfSpaceError('failed', 'Video ma’lumoti buzuq')
    buffer = Buffer.from(source.value.slice(comma + 1), 'base64')
  } else {
    const url = new URL(source.value)
    if (url.protocol !== 'https:' || !ALLOWED_DOWNLOAD_HOSTS.some((pattern) => pattern.test(url.hostname))) {
      throw new HfSpaceError('failed', `Video manbasi ruxsat etilmagan host: ${url.hostname}`)
    }
    const response = await fetch(url, { signal: AbortSignal.timeout(120_000) })
    if (!response.ok) throw new HfSpaceError('failed', `Videoni yuklab bo‘lmadi (HTTP ${response.status})`)
    buffer = Buffer.from(await response.arrayBuffer())
  }
  if (!buffer.length || buffer.length > MEDIA_MAX_BYTES) throw new HfSpaceError('failed', 'Video hajmi noto‘g‘ri')
  if (!looksLikeMp4(buffer)) throw new HfSpaceError('failed', 'Video fayli MP4 emas')
  return buffer
}

/** Wan 2.2 image-to-video on Hugging Face Spaces (free ZeroGPU queue). */
export async function animateWithWan(args: {
  imageFile: string
  prompt: string
  seconds: number
  seed: number
  token: string | null
  space: string
  outFile: string
  onStatus?: (text: string) => void
  timeoutMs?: number
}): Promise<{ clipSeconds: number }> {
  const image = await readFile(args.imageFile)
  const dataUrl = `data:image/jpeg;base64,${image.toString('base64')}`
  const client = await connectSpace(args.space, args.token)
  const data = await runPrediction(
    client,
    '/generate_video',
    {
      image_b64: dataUrl,
      prompt: args.prompt.slice(0, 380),
      steps: 4,
      negative_prompt: NEGATIVE_PROMPT,
      duration_seconds: args.seconds,
      guidance_scale: 1,
      guidance_scale_2: 1,
      seed: args.seed,
      randomize_seed: false,
    },
    { timeoutMs: args.timeoutMs ?? 240_000, onStatus: args.onStatus },
  )
  const source = findVideoSource(data)
  if (!source) throw new HfSpaceError('failed', 'Wan javobida video topilmadi')
  await writeFile(args.outFile, await downloadVideo(source))
  client.close()
  return { clipSeconds: args.seconds }
}

/** LTX-Video distilled text-to-video on Hugging Face Spaces — backup when image-to-video is unavailable. */
export async function animateWithLtx(args: {
  prompt: string
  width: number
  height: number
  seconds: number
  seed: number
  token: string | null
  space: string
  outFile: string
  onStatus?: (text: string) => void
  timeoutMs?: number
}): Promise<{ clipSeconds: number }> {
  const client = await connectSpace(args.space, args.token)
  const data = await runPrediction(
    client,
    '/text_to_video',
    {
      prompt: args.prompt.slice(0, 380),
      negative_prompt: NEGATIVE_PROMPT,
      input_image_filepath: '',
      input_video_filepath: '',
      height_ui: args.height,
      width_ui: args.width,
      mode: 'text-to-video',
      duration_ui: args.seconds,
      ui_frames_to_use: 9,
      seed_ui: args.seed,
      randomize_seed: false,
      ui_guidance_scale: 1,
      improve_texture_flag: true,
    },
    { timeoutMs: args.timeoutMs ?? 240_000, onStatus: args.onStatus },
  )
  const source = findVideoSource(data)
  if (!source) throw new HfSpaceError('failed', 'LTX javobida video topilmadi')
  await writeFile(args.outFile, await downloadVideo(source))
  client.close()
  return { clipSeconds: args.seconds }
}
