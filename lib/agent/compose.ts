import { runFfmpeg } from '@/lib/video/ffmpeg'
import { defaultFit } from '@/lib/video/presets'
import type { CaptionCue, RenderSpec, Scene, WordTiming } from '@/lib/video/types'
import type { AgentRunOptions, AgentScene, TtsWord } from './types'

/** Silence before the narrator starts inside a scene. */
export const LEAD_IN = 0.18
/** Breathing room after the narrator finishes, before the next scene's voice starts. */
export const TAIL_OUT = 0.42
export const TRANSITION = 0.45

export interface ScenePlan {
  index: number
  /** Scene start in the final timeline (incoming transition begins here). */
  start: number
  duration: number
  /** Absolute time where this scene's narration begins. */
  voiceStart: number
  voiceDuration: number
}

export interface Plan {
  scenes: ScenePlan[]
  total: number
}

/**
 * Scene duration follows the measured voice length:
 * duration_i = LEAD + voice_i + TAIL (+ TRANSITION for i > 0, because xfade overlaps).
 * That makes voice i+1 start exactly LEAD + TAIL after voice i ends, whatever the TTS speed was.
 */
export function planFromVoices(voiceDurations: number[]): Plan {
  const n = voiceDurations.length
  if (!n) return { scenes: [], total: 0 }
  const scenes: ScenePlan[] = []
  let cursor = 0
  for (let i = 0; i < n; i++) {
    const voice = Math.max(1, voiceDurations[i])
    const duration = Math.round((LEAD_IN + voice + TAIL_OUT + (i > 0 ? TRANSITION : 0)) * 100) / 100
    const start = i === 0 ? 0 : cursor - TRANSITION
    scenes.push({ index: i, start, duration, voiceStart: start + LEAD_IN, voiceDuration: voice })
    cursor = start + duration
  }
  return { scenes, total: cursor }
}

const MAX_LINE_WORDS = 4
const MAX_LINE_CHARS = 26

function chunkWords(words: TtsWord[]): TtsWord[][] {
  const lines: TtsWord[][] = []
  let current: TtsWord[] = []
  for (const word of words) {
    if (!current.length) {
      current.push(word)
      continue
    }
    const chars = [...current, word].map((w) => w.text).join(' ').length
    const prevEnds = /[.!?…:;]$/.test(current[current.length - 1].text)
    if (current.length >= MAX_LINE_WORDS || chars > MAX_LINE_CHARS || prevEnds) {
      lines.push(current)
      current = [word]
    } else {
      current.push(word)
    }
  }
  if (current.length) lines.push(current)
  return lines
}

export function buildCaptions(plan: Plan, scenes: AgentScene[], hook: string | undefined): CaptionCue[] {
  const cues: CaptionCue[] = []
  const total = plan.total

  for (const timing of plan.scenes) {
    const scene = scenes[timing.index]
    const words = scene.words ?? []
    if (!words.length) continue
    const sceneEnd = Math.min(total, timing.start + timing.duration)

    for (const line of chunkWords(words)) {
      const start = Math.min(sceneEnd, timing.voiceStart + line[0].start)
      const end = Math.min(sceneEnd, timing.voiceStart + line[line.length - 1].end + 0.08)
      if (end - start < 0.12) continue
      const timings: WordTiming[] = line.map((word) => ({
        text: word.text,
        start: Math.min(end, Math.max(start, timing.voiceStart + word.start)),
        end: Math.min(end, Math.max(start + 0.05, timing.voiceStart + word.end)),
      }))
      cues.push({
        id: `s${timing.index + 1}-c${cues.length}`,
        style: 'caption',
        start: Math.round(start * 100) / 100,
        end: Math.round(end * 100) / 100,
        text: timings.map((w) => w.text).join(' ').slice(0, 170),
        words: timings,
      })
    }
  }

  const cleanHook = hook?.trim()
  if (cleanHook) {
    const hookEnd = Math.min(Math.max(1.6, plan.scenes[0].duration - 0.15), 3.6, total)
    if (hookEnd > 0.6) {
      cues.push({ id: 'hook', style: 'hook', start: 0.1, end: Math.round(hookEnd * 100) / 100, text: cleanHook.slice(0, 80) })
    }
  }

  return cues.sort((a, b) => a.start - b.start)
}

/** Mixes per-scene voice files onto one track at the planned offsets. */
export async function buildVoiceTrack(args: {
  voiceFiles: string[]
  plan: Plan
  outFile: string
  cwd: string
}): Promise<void> {
  const { voiceFiles, plan, outFile, cwd } = args
  if (!voiceFiles.length) throw new Error('Ovoz fayllari yo‘q')
  const inputs: string[] = ['-y', '-hide_banner', '-loglevel', 'error']
  for (const file of voiceFiles) inputs.push('-i', file)

  const parts = plan.scenes.map((scene, i) => {
    const delayMs = Math.max(0, Math.round(scene.voiceStart * 1000))
    return `[${i}:a]aresample=48000,aformat=channel_layouts=stereo,adelay=${delayMs}:all=1[a${i}]`
  })
  const mixInputs = plan.scenes.map((_, i) => `[a${i}]`).join('')
  parts.push(
    `${mixInputs}amix=inputs=${plan.scenes.length}:normalize=0:duration=longest,atrim=0:${plan.total.toFixed(3)},asetpts=PTS-STARTPTS[out]`,
  )

  inputs.push(
    '-filter_complex',
    parts.join(';'),
    '-map',
    '[out]',
    '-c:a',
    'aac',
    '-b:a',
    '160k',
    '-ar',
    '48000',
    '-ac',
    '2',
    outFile,
  )
  await runFfmpeg(inputs, { cwd, totalDuration: Math.max(1, plan.total) })
}

export interface ComposeSpecInput {
  title: string
  hook?: string
  options: AgentRunOptions
  scenes: AgentScene[]
  plan: Plan
  voiceFile: string
  watermark?: string | null
}

export function composeRenderSpec(input: ComposeSpecInput): RenderSpec {
  const { options, scenes, plan } = input
  const aspect = options.aspect
  const fit = defaultFit(aspect)

  const specScenes: Scene[] = plan.scenes.map((timing, i) => {
    const scene = scenes[i]
    if (!scene.image) throw new Error(`${i + 1}-sahna kadri tayyor emas`)
    return {
      id: `s${i + 1}`,
      label: scene.label,
      image: scene.image,
      video: scene.video,
      duration: timing.duration,
      fit,
      motion: scene.video ? 'still' : scene.motion,
      grade: 'none',
      transition: i === 0 ? undefined : { type: 'smoothup', duration: TRANSITION },
    }
  })

  const captions = buildCaptions(plan, scenes, input.hook)

  return {
    version: 1,
    title: input.title,
    aspect,
    platform: options.platform,
    fps: 30,
    style: { look: 'outline', highlight: '#FFE14D', karaoke: true, scale: 1 },
    scenes: specScenes,
    captions,
    audio: {
      voice: input.voiceFile,
      music: options.music ? '/demo/bed.mp3' : null,
      musicVolume: 0.32,
    },
    watermark: input.watermark ?? '@videostudio.uz',
  }
}
