import { z } from 'zod'
import { ASPECT_IDS } from './presets'
import { computeTimeline, validateTimeline } from './timeline'
import type { RenderOptions, RenderSpec } from './types'

export class SpecError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'SpecError'
  }
}

const hexColor = z.string().regex(/^#[0-9a-fA-F]{6}$/, 'Rang #RRGGBB formatida bo‘lishi kerak')
const motion = z.enum(['in', 'out', 'left', 'right', 'up', 'down', 'still'])
const grade = z.enum(['none', 'warm', 'cool', 'mono', 'punch', 'film'])
const transition = z.enum(['fade', 'dissolve', 'fadeblack', 'slideleft', 'slideup', 'smoothup', 'circleopen', 'wipeleft'])

const wordSchema = z.object({
  text: z.string().min(1).max(48),
  start: z.number().min(0).max(600),
  end: z.number().min(0).max(600),
})

const cueSchema = z.object({
  id: z.string().max(48).optional(),
  style: z.enum(['caption', 'hook', 'label']).optional(),
  start: z.number().min(0).max(600),
  end: z.number().min(0).max(600),
  text: z.string().min(1).max(180),
  emphasis: z.array(z.string().min(1).max(48)).max(12).optional(),
  words: z.array(wordSchema).max(40).optional(),
})

const sceneSchema = z.object({
  id: z.string().max(48).optional(),
  label: z.string().max(60).optional(),
  image: z.string().min(1).max(300),
  video: z.string().min(1).max(300).optional(),
  duration: z.number().min(1).max(30),
  fit: z.enum(['cover', 'blur']).optional(),
  motion: motion.optional(),
  motionStrength: z.number().min(0.02).max(0.3).optional(),
  grade: grade.optional(),
  transition: z.object({ type: transition, duration: z.number().min(0).max(1.5) }).optional(),
})

export const renderSpecSchema = z.object({
  version: z.literal(1),
  title: z.string().min(1).max(120),
  aspect: z.enum(['9:16', '4:5', '1:1', '16:9']),
  platform: z.enum(['tiktok', 'reels', 'shorts', 'feed', 'youtube']),
  fps: z.literal(30),
  style: z.object({
    look: z.enum(['outline', 'box', 'clean']),
    highlight: hexColor,
    karaoke: z.boolean(),
    scale: z.number().min(0.8).max(1.3),
  }),
  scenes: z.array(sceneSchema).min(1).max(12),
  captions: z.array(cueSchema).max(80),
  audio: z
    .object({
      voice: z.string().max(300).nullable().optional(),
      music: z.string().max(300).nullable().optional(),
      musicVolume: z.number().min(0).max(1).optional(),
    })
    .optional(),
  watermark: z.string().max(40).nullable().optional(),
})

export const renderOptionsSchema = z.object({
  aspect: z.enum(['9:16', '4:5', '1:1', '16:9']).optional(),
  quality: z.enum(['draft', 'standard', 'high']).optional(),
  fitOverride: z.enum(['cover', 'blur']).optional(),
})

function checkSpec(spec: RenderSpec): void {
  const timeline = computeTimeline(spec)
  const timelineError = validateTimeline(timeline)
  if (timelineError) throw new SpecError(timelineError)

  for (const cue of spec.captions) {
    if (cue.end <= cue.start) throw new SpecError(`Subtitr vaqt oralig‘i noto‘g‘ri: "${cue.text.slice(0, 24)}"`)
    if (cue.words?.length) {
      for (const w of cue.words) {
        if (w.end <= w.start) throw new SpecError('Subtitr so‘z vaqtlari noto‘g‘ri')
      }
    }
  }

  for (const scene of spec.scenes) {
    if (!/^(\/|@data\/)/.test(scene.image)) {
      throw new SpecError(`Rasm manbasi loyiha ichida bo‘lishi kerak (/...) : ${scene.image}`)
    }
    if (scene.video && !/^(\/|@data\/)/.test(scene.video)) {
      throw new SpecError(`Video manbasi loyiha ichida bo‘lishi kerak (/...) : ${scene.video}`)
    }
  }
}

export function parseRenderSpec(input: unknown): RenderSpec {
  const parsed = renderSpecSchema.safeParse(input)
  if (!parsed.success) {
    const first = parsed.error.issues[0]
    const path = first?.path?.join('.') || 'spec'
    throw new SpecError(`Retsept xatosi (${path}): ${first?.message ?? 'noto‘g‘ri qiymat'}`)
  }
  const spec = parsed.data as unknown as RenderSpec
  checkSpec(spec)
  return spec
}

export function parseRenderOptions(input: unknown): RenderOptions {
  const parsed = renderOptionsSchema.safeParse(input ?? {})
  if (!parsed.success) throw new SpecError('Render sozlamalari noto‘g‘ri')
  return parsed.data
}

export function applyOptions(spec: RenderSpec, options: RenderOptions): RenderSpec {
  const aspect = options.aspect ?? spec.aspect
  return {
    ...spec,
    aspect,
    scenes: spec.scenes.map((scene) => ({
      ...scene,
      fit: options.fitOverride ?? scene.fit,
    })),
  }
}

export { ASPECT_IDS }
