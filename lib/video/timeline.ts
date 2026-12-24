import type { RenderSpec, TransitionId } from './types'

export interface SceneTiming {
  index: number
  /** Time in the final video where this scene starts (its incoming transition begins). */
  start: number
  /** Time in the final video where this scene ends. */
  end: number
  /** Length of the clip fed to FFmpeg for this scene. */
  clipDuration: number
  /** Frames generated for the clip at 30 fps. */
  frames: number
  /** Transition from the previous scene into this one (null for the first scene). */
  transitionIn: { type: TransitionId; duration: number } | null
}

export interface Timeline {
  scenes: SceneTiming[]
  total: number
  /** True when scenes are joined with hard cuts (concat) instead of xfade. */
  cut: boolean
}

const MIN_TRANSITION = 0.04

export function computeTimeline(spec: Pick<RenderSpec, 'scenes' | 'fps'>): Timeline {
  const { scenes, fps } = spec
  const incoming = scenes.map((s, i) => (i === 0 ? null : s.transition ?? null))
  const cut = incoming.slice(1).some((t) => !t || t.duration <= MIN_TRANSITION)

  const timings: SceneTiming[] = []
  let cursor = 0

  for (let i = 0; i < scenes.length; i++) {
    const duration = scenes[i].duration
    const transition = incoming[i]
    const overlap = i > 0 && transition && !cut ? transition.duration : 0
    const start = cursor - overlap
    const end = start + duration
    timings.push({
      index: i,
      start,
      end,
      clipDuration: duration,
      frames: Math.max(1, Math.round(duration * fps)),
      transitionIn: overlap > 0 && transition ? { type: transition.type, duration: overlap } : null,
    })
    cursor = end
  }

  return { scenes: timings, total: cursor, cut }
}

export function validateTimeline(timeline: Timeline): string | null {
  if (!timeline.scenes.length) return 'Kamida bitta sahna kerak'
  if (timeline.total < 1) return 'Video juda qisqa (kamida 1 soniya)'
  if (timeline.total > 180) return 'Video juda uzun (maksimum 180 soniya)'
  for (const s of timeline.scenes) {
    if (s.transitionIn) {
      const prev = timeline.scenes[s.index - 1]
      const shortest = Math.min(prev.clipDuration, s.clipDuration)
      if (s.transitionIn.duration > shortest - 0.15) {
        return `O‘tish (${s.transitionIn.duration}s) ${s.index + 1}-sahna davomiyligiga sig‘maydi`
      }
    }
  }
  return null
}
