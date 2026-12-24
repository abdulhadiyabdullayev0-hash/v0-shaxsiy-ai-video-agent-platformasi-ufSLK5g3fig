import { ASPECTS, FPS, LINEAR_GRADES, MOTIONS, QUALITY, XFADE, defaultFit } from './presets'
import type { Timeline } from './timeline'
import type { AspectId, FitId, MotionId, QualityId, RenderSpec } from './types'

export interface GraphFiles {
  scenes: string[]
  music: string | null
  voice: string | null
  /** Subtitle filename relative to the FFmpeg working directory, or null to skip burn-in. */
  subs: string | null
  fontsDir: string
}

export interface GraphInput {
  spec: RenderSpec
  timeline: Timeline
  aspect: AspectId
  quality: QualityId
  fitOverride?: FitId
  files: GraphFiles
}

const f = (value: number): string => Number(value.toFixed(4)).toString()

const VIDEO_EXT = /\.(mp4|webm|mov|m4v)(\?|$)/i

export function isVideoAsset(file: string): boolean {
  return VIDEO_EXT.test(file)
}

export function zoompanExpressions(motion: MotionId, strength: number, frames: number) {
  const den = Math.max(1, frames - 1)
  const centerX = 'iw/2-(iw/zoom/2)'
  const centerY = 'ih/2-(ih/zoom/2)'
  const s = strength

  switch (motion) {
    case 'in':
      return { z: `min(1+${f(s)}*on/${den},${f(1 + s)})`, x: centerX, y: centerY }
    case 'out':
      return { z: `max(${f(1 + s)}-${f(s)}*on/${den},1)`, x: centerX, y: centerY }
    case 'left':
      return { z: f(1 + s), x: `(iw-iw/zoom)*(1-on/${den})`, y: centerY }
    case 'right':
      return { z: f(1 + s), x: `(iw-iw/zoom)*on/${den}`, y: centerY }
    case 'up':
      return { z: f(1 + s), x: centerX, y: `(ih-ih/zoom)*(1-on/${den})` }
    case 'down':
      return { z: f(1 + s), x: centerX, y: `(ih-ih/zoom)*on/${den}` }
    default:
      return { z: '1', x: centerX, y: centerY }
  }
}

function sceneChain(index: number, input: GraphInput, W: number, H: number): string[] {
  const { spec, timeline, aspect, fitOverride } = input
  const scene = spec.scenes[index]
  const timing = timeline.scenes[index]
  const fit = fitOverride ?? scene.fit ?? defaultFit(aspect)
  const motion = scene.motion ?? 'in'
  const strength = scene.motionStrength ?? MOTIONS[motion].defaultStrength
  const frames = timing.frames
  const cw = W * 2
  const ch = H * 2
  const zp = zoompanExpressions(motion, strength, frames)
  const zoompan = `zoompan=z='${zp.z}':x='${zp.x}':y='${zp.y}':d=${frames}:s=${W}x${H}:fps=${FPS}`
  const grade = LINEAR_GRADES[scene.grade ?? 'none']
  // `fps=30` must be the last timing filter on the branch: xfade rejects inputs whose
  // frame-rate metadata was cleared (settb/setpts do that).
  const post = [zoompan, grade, 'setsar=1', `fps=${FPS}`, 'format=yuv420p'].filter(Boolean).join(',')
  const label = `v${index}`

  if (isVideoAsset(input.files.scenes[index])) {
    // AI clips loop on the input side (-stream_loop -1); trim brings each one to its
    // exact scene length so xfade offsets stay deterministic.
    const clipPost = [grade, 'setsar=1', `fps=${FPS}`, 'format=yuv420p'].filter(Boolean).join(',')
    return [
      `[${index}:v]scale=${W}:${H}:force_original_aspect_ratio=increase:force_divisible_by=2:flags=lanczos,crop=${W}:${H},trim=duration=${f(timing.clipDuration)},setpts=PTS-STARTPTS,${clipPost}[${label}]`,
    ]
  }

  if (fit === 'blur') {
    const bw = Math.max(16, Math.round(W / 8 / 2) * 2)
    const bh = Math.max(16, Math.round(H / 8 / 2) * 2)
    const sigma = Math.max(6, Math.round(Math.min(bw, bh) / 9))
    const factor = aspect === '16:9' ? 1 : 0.94
    const fgW = Math.round((cw * factor) / 2) * 2
    const fgH = Math.round((ch * factor) / 2) * 2
    return [
      `[${index}:v]split=2[bgs${index}][fgs${index}]`,
      `[bgs${index}]scale=${bw}:${bh}:force_original_aspect_ratio=increase:force_divisible_by=2,crop=${bw}:${bh},gblur=sigma=${sigma},scale=${cw}:${ch}:flags=bicubic,eq=brightness=-0.16:saturation=0.82[bgs${index}o]`,
      `[fgs${index}]scale=${fgW}:${fgH}:force_original_aspect_ratio=decrease:force_divisible_by=2:flags=lanczos[fgs${index}o]`,
      `[bgs${index}o][fgs${index}o]overlay=x='(W-w)/2':y='(H-h)/2':format=auto,${post}[${label}]`,
    ]
  }

  return [
    `[${index}:v]scale=${cw}:${ch}:force_original_aspect_ratio=increase:force_divisible_by=2:flags=lanczos,crop=${cw}:${ch},${post}[${label}]`,
  ]
}

export function buildFfmpegArgs(input: GraphInput): string[] {
  const { spec, timeline, aspect, quality, files } = input
  const { width: W, height: H } = ASPECTS[aspect]
  const q = QUALITY[quality]
  const n = spec.scenes.length
  const T = timeline.total

  const args: string[] = ['-y', '-hide_banner', '-loglevel', 'warning', '-progress', 'pipe:1', '-nostats']

  for (const scene of files.scenes) {
    if (isVideoAsset(scene)) args.push('-stream_loop', '-1')
    args.push('-i', scene)
  }
  const musicIdx = files.music ? n : null
  if (files.music && musicIdx !== null) args.push('-stream_loop', '-1', '-i', files.music)
  const voiceIdx = files.voice ? n + (musicIdx !== null ? 1 : 0) : null
  if (files.voice && voiceIdx !== null) args.push('-i', files.voice)

  const parts: string[] = []
  for (let i = 0; i < n; i++) parts.push(...sceneChain(i, input, W, H))

  let combined: string
  if (n === 1) {
    combined = 'v0'
  } else if (timeline.cut) {
    parts.push(`${timeline.scenes.map((_, i) => `[v${i}]`).join('')}concat=n=${n}:v=1:a=0[vcat]`)
    combined = 'vcat'
  } else {
    let last = 'v0'
    for (let i = 1; i < n; i++) {
      const t = timeline.scenes[i].transitionIn
      const transition = t ? t.type : 'fade'
      const duration = t ? t.duration : 0.3
      const offset = timeline.scenes[i].start
      const out = i === n - 1 ? 'vcat' : `x${i}`
      parts.push(
        `[${last}][v${i}]xfade=transition=${XFADE[transition]}:duration=${f(duration)}:offset=${f(offset)}[${out}]`,
      )
      last = out
    }
    combined = 'vcat'
  }

  if (files.subs) {
    parts.push(`[${combined}]ass=filename='${files.subs}':fontsdir='${files.fontsDir}',format=yuv420p[vout]`)
  } else {
    parts.push(`[${combined}]format=yuv420p[vout]`)
  }

  const musicVolume = spec.audio?.musicVolume ?? 0.35
  let mixLabel = 'mix'
  if (voiceIdx !== null) {
    parts.push(
      `[${voiceIdx}:a]aresample=48000:async=1,aformat=channel_layouts=stereo,apad=whole_dur=${f(T)},atrim=0:${f(T)},asetpts=PTS-STARTPTS[voice]`,
    )
    if (musicIdx !== null) {
      parts.push(
        `[${musicIdx}:a]aresample=48000,aformat=channel_layouts=stereo,atrim=0:${f(T)},asetpts=PTS-STARTPTS,volume=${f(musicVolume)},afade=t=in:st=0:d=0.35[mus]`,
      )
      // A filter pad can only feed one consumer, so the voice is split: one copy is
      // mixed in, the other keys the music ducking.
      parts.push('[voice]asplit=2[voice_main][voice_key]')
      parts.push('[mus][voice_key]sidechaincompress=threshold=0.02:ratio=6:attack=15:release=320[duck]')
      parts.push('[voice_main][duck]amix=inputs=2:normalize=0:duration=first[mix]')
    } else {
      parts.push('[voice]anull[mix]')
    }
  } else if (musicIdx !== null) {
    parts.push(
      `[${musicIdx}:a]aresample=48000,aformat=channel_layouts=stereo,atrim=0:${f(T)},asetpts=PTS-STARTPTS,volume=${f(musicVolume)},afade=t=in:st=0:d=0.4,afade=t=out:st=${f(Math.max(0, T - 1.2))}:d=1.2[mix]`,
    )
  } else {
    parts.push(`anullsrc=r=48000:cl=stereo,atrim=0:${f(T)}[mix]`)
  }
  parts.push(`[${mixLabel}]loudnorm=I=-14:TP=-1.5:LRA=11,aresample=48000,aformat=channel_layouts=stereo[aout]`)

  args.push(
    '-filter_complex',
    parts.join(';'),
    '-map',
    '[vout]',
    '-map',
    '[aout]',
    '-c:v',
    'libx264',
    '-preset',
    q.preset,
    '-crf',
    String(q.crf),
    '-profile:v',
    'high',
    '-level',
    '4.2',
    '-pix_fmt',
    'yuv420p',
    '-r',
    String(FPS),
    '-g',
    String(FPS * 2),
    '-keyint_min',
    String(FPS),
    '-c:a',
    'aac',
    '-b:a',
    '160k',
    '-ar',
    '48000',
    '-ac',
    '2',
    '-t',
    f(T),
    '-movflags',
    '+faststart',
    '-metadata',
    `title=${spec.title}`,
    'video.mp4',
  )

  return args
}
