import { z } from 'zod'
import { MOTIONS } from '@/lib/video/presets'
import type { AspectId, MotionId, PlatformId } from '@/lib/video/types'
import type { ResolvedSettings } from './settings'
import type { AgentLanguage, DirectorDraft, DirectorScene, MediaMode } from './types'
import { VOICE_LOCALES } from './voices'

const MOTION_IDS = Object.keys(MOTIONS) as MotionId[]

const LANGUAGE_NAMES: Record<AgentLanguage, string> = {
  uz: 'Uzbek (Latin script)',
  ru: 'Russian',
  en: 'English',
}

const ASPECT_WORDS: Record<AspectId, string> = {
  '9:16': 'vertical 9:16',
  '4:5': 'vertical 4:5',
  '1:1': 'square 1:1',
  '16:9': 'horizontal 16:9',
}

const SCENE_COUNT_HINT: Record<MediaMode, string> = {
  video: '3 to 4',
  image: '3 to 5',
  auto: '3 to 5',
}

export const GEMINI_SCRIPT_SCHEMA = {
  type: 'OBJECT',
  properties: {
    title: { type: 'STRING' },
    hook: { type: 'STRING' },
    visual_style: { type: 'STRING' },
    scenes: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        properties: {
          label: { type: 'STRING' },
          narration: { type: 'STRING' },
          visual_prompt: { type: 'STRING' },
          duration: { type: 'NUMBER' },
          motion: { type: 'STRING', enum: MOTION_IDS },
          media: { type: 'STRING', enum: ['image', 'video'] },
        },
        required: ['label', 'narration', 'visual_prompt', 'duration', 'motion', 'media'],
        propertyOrdering: ['label', 'narration', 'visual_prompt', 'duration', 'motion', 'media'],
      },
    },
  },
  required: ['title', 'hook', 'visual_style', 'scenes'],
  propertyOrdering: ['title', 'hook', 'visual_style', 'scenes'],
} as const

const DIRECTOR_SYSTEM_PROMPT = `You are "Rejissyor" — a senior short-form video director and scriptwriter for TikTok, Reels and YouTube Shorts.
You turn a rough idea into a tight, scroll-stopping script of 3 to 5 scenes (12-35 seconds total). A neural TTS voice will read the narration over AI-generated frames.

Rules:
- narration: exactly what the narrator says out loud, in the requested language. Write the way people actually speak: short sentences, concrete words, no emoji, no markdown, no quotation marks, no stage directions, no hashtags. Scene 1 opens with a hook in its first 6-8 words. The last scene ends with a clear call to action. Each scene is 9-18 words (uz/ru) or 8-16 words (en) — roughly 2.2 words per second of its duration.
- label: 1-3 word chapter name in the requested language (e.g. "Muammo", "Yechim", "Natija").
- visual_prompt: ALWAYS in English, 60-220 characters. ONE concrete shot: subject, action, setting, lighting, camera. Keep the same protagonist, wardrobe and colour palette across scenes so the video feels continuous. Never ask for text, captions, letters, logos, watermarks, collage, split screens, UI or real celebrities.
- visual_style: one English phrase (max 120 characters) describing the shared look of every scene (e.g. "cinematic photo, teal and amber grade, shallow depth of field, 35mm").
- duration: how long the scene should stay on screen, in seconds, between 3.5 and 8, matched to the narration length.
- motion: camera move when the scene is shown as a still image: "in" | "out" | "left" | "right" | "up" | "down" | "still".
- media: "video" when the shot needs real movement (walking, water, wind, traffic, gestures); "image" when a still photo with a slow push-in is enough.
- hook: a very short on-screen headline (max 48 characters, requested language) shown at the top during the first seconds.
- title: max 70 characters, working title in the requested language.

Return only JSON that matches the schema. No commentary.`

function buildDirectorPrompt(req: {
  idea: string
  language: AgentLanguage
  platform: PlatformId
  aspect: AspectId
  mediaMode: MediaMode
}): { system: string; user: string } {
  const locale = VOICE_LOCALES[req.language]
  const user = [
    `IDEA (written by the creator, may be in any language): ${req.idea}`,
    `LANGUAGE of narration, labels, hook and title: ${LANGUAGE_NAMES[req.language]} (${locale.locale}).`,
    `PLATFORM: ${req.platform}. FRAME: ${ASPECT_WORDS[req.aspect]}.`,
    `NUMBER OF SCENES: ${SCENE_COUNT_HINT[req.mediaMode]} (video frames are slow to generate, so fewer scenes is better when media is "video").`,
    'Write the script now.',
    'Reply with a single JSON object shaped like:',
    '{"title":"...","hook":"...","visual_style":"...","scenes":[{"label":"...","narration":"...","visual_prompt":"...","duration":5.2,"motion":"in","media":"video"}]}',
  ].join('\n')
  return { system: DIRECTOR_SYSTEM_PROMPT, user }
}

/* ---------------------------------- errors --------------------------------- */

export class ScriptError extends Error {
  readonly retryable: boolean
  readonly status?: number
  constructor(message: string, opts: { retryable?: boolean; status?: number } = {}) {
    super(message)
    this.name = 'ScriptError'
    this.retryable = opts.retryable ?? false
    this.status = opts.status
  }
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}

function describeGeminiError(status: number, body: string, model: string): string {
  const lower = body.toLowerCase()
  if (lower.includes('api_key_invalid') || lower.includes('api key not valid') || lower.includes('api key expired')) {
    return 'Gemini API kaliti noto‘g‘ri yoki bekor qilingan.'
  }
  if (status === 403) return 'Gemini kaliti ruxsat bermadi — AI Studio’dagi bepul kalitni qayta tekshiring.'
  if (status === 404) return `Gemini modeli topilmadi: ${model}`
  if (status === 429) return 'Gemini bepul limiti tugadi — bir daqiqadan so‘ng qayta urinib ko‘ring.'
  if (status >= 500) return 'Gemini vaqtincha ishlamayapti.'
  let detail = ''
  try {
    const parsed = JSON.parse(body) as { error?: { message?: string } }
    detail = parsed.error?.message ?? ''
  } catch {
    detail = body
  }
  return `Gemini so‘rovi rad etildi${detail ? `: ${detail.slice(0, 140)}` : ''}`
}

/* ---------------------------------- Gemini --------------------------------- */

interface GeminiResponse {
  candidates?: { content?: { parts?: { text?: string }[] } }[]
  promptFeedback?: { blockReason?: string }
}

async function callGemini(
  apiKey: string,
  model: string,
  system: string,
  user: string,
): Promise<string> {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`
  const body = {
    systemInstruction: { parts: [{ text: system }] },
    contents: [{ role: 'user', parts: [{ text: user }] }],
    generationConfig: {
      temperature: 0.85,
      topP: 0.95,
      maxOutputTokens: 2048,
      responseMimeType: 'application/json',
      responseSchema: GEMINI_SCRIPT_SCHEMA,
    },
  }

  let lastError: Error | null = null
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const response = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(90_000),
      })
      if (!response.ok) {
        const text = await response.text().catch(() => '')
        const retryable = response.status === 429 || response.status >= 500
        throw new ScriptError(describeGeminiError(response.status, text, model), { retryable, status: response.status })
      }
      const json = (await response.json()) as GeminiResponse
      if (json.promptFeedback?.blockReason) {
        throw new ScriptError('Gemini bu g‘oyani rad etdi (xavfsizlik filtri). G‘oyani boshqacha yozib ko‘ring.')
      }
      const text = (json.candidates?.[0]?.content?.parts ?? []).map((p) => p.text ?? '').join('').trim()
      if (!text) throw new ScriptError('Gemini bo‘sh javob qaytardi.', { retryable: true })
      return text
    } catch (error) {
      lastError = error instanceof ScriptError && !error.retryable ? error : error instanceof Error ? error : new Error(String(error))
      if (error instanceof ScriptError && !error.retryable) throw error
      if (attempt === 0) await sleep(1500)
    }
  }
  if (lastError instanceof ScriptError) throw lastError
  if (lastError?.name === 'TimeoutError') throw new ScriptError('Gemini javob bermadi (vaqt tugadi).')
  throw new ScriptError(`Gemini bilan aloqa uzildi: ${errorMessage(lastError)}`)
}

/* ------------------------- Pollinations text (keyless) ---------------------- */

async function callPollinationsText(system: string, user: string): Promise<string> {
  const hint = 'Use short, simple, grammatically correct sentences in the requested language.'
  let lastError: unknown = null
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const response = await fetch('https://text.pollinations.ai/openai', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model: 'openai',
          messages: [
            { role: 'system', content: system },
            { role: 'user', content: `${user}\n${hint}` },
          ],
          temperature: 0.9,
          response_format: { type: 'json_object' },
        }),
        signal: AbortSignal.timeout(60_000),
      })
      if (response.ok) {
        const json = (await response.json()) as { choices?: { message?: { content?: string } }[] }
        const content = json.choices?.[0]?.message?.content?.trim()
        if (!content) throw new Error('Pollinations bo‘sh javob qaytardi')
        return content
      }
      const body = await response.text().catch(() => '')
      // Anonymous tier: "Free limit reached: 1 reply every 45 seconds per network. Retry after Ns"
      const wait = /retry after (\d+)\s*s/i.exec(body)
      if ((response.status === 402 || response.status === 429) && wait && attempt < 2) {
        await sleep(Math.min(60_000, Number(wait[1]) * 1000 + 1200))
        continue
      }
      throw new Error(`Pollinations matn xizmati ${response.status} qaytardi`)
    } catch (error) {
      lastError = error
      if (attempt < 2) await sleep(1200 * (attempt + 1))
    }
  }
  throw new ScriptError(
    `Kalitsiz Rejissyor javob bermadi (${errorMessage(lastError)}). Gemini kalitini kiritib qayta urinib ko‘ring.`,
  )
}

/* --------------------------------- parsing --------------------------------- */

function parseJsonLoose(text: string): unknown {
  const cleaned = text.replace(/^\s*```(?:json)?/i, '').replace(/```\s*$/, '').trim()
  try {
    return JSON.parse(cleaned)
  } catch {
    const start = cleaned.indexOf('{')
    const end = cleaned.lastIndexOf('}')
    if (start >= 0 && end > start) {
      try {
        return JSON.parse(cleaned.slice(start, end + 1))
      } catch {
        /* fallthrough */
      }
    }
  }
  throw new ScriptError('Rejissyor javobi JSON formatida emas. Qayta urinib ko‘ring.')
}

const rawSceneSchema = z.object({
  label: z.string().optional(),
  narration: z.string(),
  visual_prompt: z.string().optional(),
  visualPrompt: z.string().optional(),
  duration: z.union([z.number(), z.string()]).optional(),
  motion: z.string().optional(),
  media: z.string().optional(),
})

const rawDraftSchema = z.object({
  title: z.string().optional(),
  hook: z.string().optional(),
  visual_style: z.string().optional(),
  visualStyle: z.string().optional(),
  scenes: z.array(rawSceneSchema).min(2).max(8),
})

function cleanLine(value: string, max: number): string {
  return value
    .replace(/[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}]/gu, '')
    .replace(/[*_#`>~]/g, ' ')
    .replace(/\s+/g, ' ')
    .replace(/^["'“”«»]+|["'“”«»]+$/g, '')
    .trim()
    .slice(0, max)
}

function firstWords(text: string, count: number): string {
  return text.split(' ').slice(0, count).join(' ')
}

export function normalizeDraft(raw: unknown, opts: { idea: string; language: AgentLanguage; mediaMode: MediaMode }): DirectorDraft {
  const parsed = rawDraftSchema.safeParse(raw)
  if (!parsed.success) {
    throw new ScriptError('Rejissyor ssenariysi kutilgan sxemaga mos kelmadi. Qayta urinib ko‘ring.')
  }
  const data = parsed.data
  const visualStyle = cleanLine(data.visual_style ?? data.visualStyle ?? '', 140)

  const scenes: DirectorScene[] = []
  for (let i = 0; i < data.scenes.length && scenes.length < 5; i++) {
    const item = data.scenes[i]
    const narration = cleanLine(item.narration, 220)
    if (narration.split(' ').length < 2) continue
    const promptSource = cleanLine(item.visual_prompt ?? item.visualPrompt ?? '', 260) || narration
    const rawDuration = typeof item.duration === 'string' ? Number.parseFloat(item.duration) : item.duration
    const duration = Number.isFinite(rawDuration) ? Math.min(8, Math.max(3.5, rawDuration as number)) : 5
    const motion = (MOTION_IDS as string[]).includes(item.motion ?? '') ? (item.motion as MotionId) : MOTION_IDS[scenes.length % 4]
    const media: DirectorScene['media'] =
      item.media === 'video' || item.media === 'image'
        ? item.media
        : opts.mediaMode === 'video'
          ? 'video'
          : 'image'
    scenes.push({
      label: cleanLine(item.label ?? '', 32) || `Sahna ${scenes.length + 1}`,
      narration,
      visualPrompt: promptSource,
      duration,
      motion,
      media,
    })
  }

  if (scenes.length < 2) throw new ScriptError('Rejissyor kamida 2 sahna yozmadi. G‘oyani kengaytirib qayta urinib ko‘ring.')

  const title = cleanLine(data.title ?? '', 70) || cleanLine(firstWords(opts.idea, 7), 70) || 'AI video'
  const hook = cleanLine(data.hook ?? '', 60) || cleanLine(firstWords(scenes[0].narration, 5), 60)

  return { title, hook, visualStyle, scenes }
}

/* ------------------------------- orchestration ------------------------------ */

export interface ScriptRequest {
  idea: string
  language: AgentLanguage
  platform: PlatformId
  aspect: AspectId
  mediaMode: MediaMode
  settings: ResolvedSettings
}

export interface ScriptResult {
  draft: DirectorDraft
  provider: 'gemini' | 'pollinations'
  model: string
  note?: string
}

export async function generateScript(req: ScriptRequest): Promise<ScriptResult> {
  const prompt = buildDirectorPrompt(req)
  let note: string | undefined

  if (req.settings.geminiApiKey) {
    try {
      const raw = await callGemini(req.settings.geminiApiKey, req.settings.geminiModel, prompt.system, prompt.user)
      const draft = normalizeDraft(parseJsonLoose(raw), req)
      return { draft, provider: 'gemini', model: req.settings.geminiModel }
    } catch (error) {
      note = `Gemini ishlamadi (${errorMessage(error)}) → kalitsiz Pollinations Rejissyor ishlatildi.`
    }
  }

  const raw = await callPollinationsText(prompt.system, prompt.user)
  const draft = normalizeDraft(parseJsonLoose(raw), req)
  return { draft, provider: 'pollinations', model: 'openai', note }
}

/** Adds the shared look, framing and negative hints to the director's shot description. */
export function buildImagePrompt(visualPrompt: string, visualStyle: string, aspect: AspectId): string {
  const parts = [visualPrompt, visualStyle, `${ASPECT_WORDS[aspect]} framing, cinematic photography, sharp focus, no text, no watermark, no logo`]
    .map((part) => part.trim())
    .filter(Boolean)
  return parts.join(', ').slice(0, 700)
}
