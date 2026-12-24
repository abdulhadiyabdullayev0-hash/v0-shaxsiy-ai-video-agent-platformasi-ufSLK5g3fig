import { mkdir, stat, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { buildAss } from './ass'
import { FONTS_DIR, resolveAsset } from './assets'
import { runFfmpeg } from './ffmpeg'
import { buildFfmpegArgs } from './graph'
import { ASPECTS, QUALITY, safeInsets } from './presets'
import { probeVideo } from './probe'
import { applyOptions } from './spec'
import { computeTimeline, validateTimeline } from './timeline'
import type { RenderOptions, RenderOutput, RenderSpec } from './types'

export type RenderStage = 'preparing' | 'rendering' | 'finalizing'

export interface RenderRequest {
  spec: RenderSpec
  options: RenderOptions
  outDir: string
  onStage?: (stage: RenderStage) => void
  onProgress?: (progress: { percent: number; speed?: number }) => void
  signal?: AbortSignal
}

export async function renderVideo(req: RenderRequest): Promise<RenderOutput> {
  const startedAt = Date.now()
  const spec = applyOptions(req.spec, req.options)
  const aspect = spec.aspect
  const quality = req.options.quality ?? 'standard'
  const q = QUALITY[quality]

  const timeline = computeTimeline(spec)
  const timelineError = validateTimeline(timeline)
  if (timelineError) throw new Error(timelineError)

  req.onStage?.('preparing')
  await mkdir(req.outDir, { recursive: true })

  const sceneFiles = spec.scenes.map((scene) => resolveAsset(scene.video ?? scene.image))
  const music = spec.audio?.music ? resolveAsset(spec.audio.music) : null
  const voice = spec.audio?.voice ? resolveAsset(spec.audio.voice) : null

  const { width, height } = ASPECTS[aspect]
  const safe = safeInsets(spec.platform, aspect)
  const needsSubs = spec.captions.length > 0 || Boolean(spec.watermark?.trim())
  let subs: string | null = null

  if (needsSubs) {
    const ass = buildAss(spec.captions, {
      width,
      height,
      safe,
      style: spec.style,
      total: timeline.total,
      watermark: spec.watermark,
    })
    await writeFile(path.join(req.outDir, 'subs.ass'), ass, 'utf8')
    subs = 'subs.ass'
  }

  const args = buildFfmpegArgs({
    spec,
    timeline,
    aspect,
    quality,
    fitOverride: req.options.fitOverride,
    files: { scenes: sceneFiles, music, voice, subs, fontsDir: FONTS_DIR },
  })
  await writeFile(path.join(req.outDir, 'ffmpeg-args.json'), JSON.stringify(args, null, 2), 'utf8')

  req.onStage?.('rendering')
  await runFfmpeg(args, {
    cwd: req.outDir,
    totalDuration: timeline.total,
    onProgress: req.onProgress,
    signal: req.signal,
  })

  req.onStage?.('finalizing')
  const videoFile = path.join(req.outDir, 'video.mp4')
  const probe = await probeVideo(videoFile)

  const posterAt = Math.min(2.4, Math.max(0.6, timeline.total * 0.18))
  await runFfmpeg(
    ['-y', '-hide_banner', '-loglevel', 'error', '-ss', posterAt.toFixed(3), '-i', 'video.mp4', '-frames:v', '1', '-q:v', '3', 'poster.jpg'],
    { cwd: req.outDir, totalDuration: 1 },
  )

  const fileStat = await stat(videoFile)

  return {
    aspect,
    platform: spec.platform,
    width: probe.width,
    height: probe.height,
    duration: probe.duration,
    fps: probe.fps,
    videoCodec: probe.videoCodec,
    audioCodec: probe.audioCodec,
    bitrate: probe.bitrate,
    sizeBytes: fileStat.size,
    renderMs: Date.now() - startedAt,
    crf: q.crf,
    preset: q.preset,
    scenes: spec.scenes.length,
    cues: spec.captions.length,
    hasSubtitles: subs !== null,
    safe,
  }
}
