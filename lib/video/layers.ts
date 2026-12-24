import type { DemoLayerFlags } from './demo-spec'
import type { RenderSpec } from './types'

/** Applies the studio layer toggles to any recipe (agent or demo) without mutating it. */
export function applyLayerFlags(spec: RenderSpec, flags: DemoLayerFlags): RenderSpec {
  return {
    ...spec,
    style: { ...spec.style, karaoke: spec.style.karaoke && flags.karaoke },
    captions: flags.captions ? spec.captions : [],
    scenes: flags.motion ? spec.scenes : spec.scenes.map((scene) => ({ ...scene, motion: 'still' as const })),
    audio: spec.audio ? { ...spec.audio, music: flags.music ? spec.audio.music : null } : spec.audio,
  }
}
