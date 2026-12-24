export type AspectId = '9:16' | '4:5' | '1:1' | '16:9'
export type PlatformId = 'tiktok' | 'reels' | 'shorts' | 'feed' | 'youtube'
export type MotionId = 'in' | 'out' | 'left' | 'right' | 'up' | 'down' | 'still'
export type FitId = 'cover' | 'blur'
export type GradeId = 'none' | 'warm' | 'cool' | 'mono' | 'punch' | 'film'
export type TransitionId =
  | 'fade'
  | 'dissolve'
  | 'fadeblack'
  | 'slideleft'
  | 'slideup'
  | 'smoothup'
  | 'circleopen'
  | 'wipeleft'
export type QualityId = 'draft' | 'standard' | 'high'
export type CueStyleId = 'caption' | 'hook' | 'label'
export type CaptionLookId = 'outline' | 'box' | 'clean'

export interface SafeInsets {
  top: number
  bottom: number
  left: number
  right: number
}

export interface WordTiming {
  text: string
  start: number
  end: number
}

export interface CaptionCue {
  id?: string
  style?: CueStyleId
  start: number
  end: number
  text: string
  emphasis?: string[]
  words?: WordTiming[]
}

export interface SceneTransition {
  type: TransitionId
  duration: number
}

export interface Scene {
  id?: string
  label?: string
  /** Poster / still frame. Used for thumbnails and as the Ken Burns source when no clip is set. */
  image: string
  /** Optional looping video clip (mp4) for AI-generated motion scenes. */
  video?: string
  duration: number
  fit?: FitId
  motion?: MotionId
  motionStrength?: number
  grade?: GradeId
  transition?: SceneTransition
}

export interface CaptionStyle {
  look: CaptionLookId
  highlight: string
  karaoke: boolean
  scale: number
}

export interface AudioSpec {
  voice?: string | null
  music?: string | null
  musicVolume?: number
}

export interface RenderSpec {
  version: 1
  title: string
  aspect: AspectId
  platform: PlatformId
  fps: 30
  style: CaptionStyle
  scenes: Scene[]
  captions: CaptionCue[]
  audio?: AudioSpec
  watermark?: string | null
}

export interface RenderOptions {
  aspect?: AspectId
  quality?: QualityId
  fitOverride?: FitId
}

export type JobStatus = 'queued' | 'preparing' | 'rendering' | 'finalizing' | 'done' | 'error'

export interface RenderOutput {
  aspect: AspectId
  platform: PlatformId
  width: number
  height: number
  duration: number
  fps: number
  videoCodec: string
  audioCodec: string
  bitrate: number
  sizeBytes: number
  renderMs: number
  crf: number
  preset: string
  scenes: number
  cues: number
  hasSubtitles: boolean
  safe: SafeInsets
}

export interface JobLogEntry {
  t: number
  text: string
}

export interface RenderJob {
  id: string
  status: JobStatus
  stage: string
  progress: number
  speed?: number
  createdAt: number
  startedAt?: number
  finishedAt?: number
  error?: string
  title: string
  options: { aspect: AspectId; quality: QualityId; fitOverride?: FitId }
  log: JobLogEntry[]
  output?: RenderOutput
}
