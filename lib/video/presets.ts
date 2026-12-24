import type {
  AspectId,
  CaptionLookId,
  FitId,
  GradeId,
  MotionId,
  PlatformId,
  QualityId,
  SafeInsets,
  TransitionId,
} from './types'

export const ASPECT_IDS: AspectId[] = ['9:16', '4:5', '1:1', '16:9']

export interface AspectPreset {
  id: AspectId
  label: string
  hint: string
  width: number
  height: number
}

export const ASPECTS: Record<AspectId, AspectPreset> = {
  '9:16': { id: '9:16', label: '9:16', hint: 'Vertikal', width: 1080, height: 1920 },
  '4:5': { id: '4:5', label: '4:5', hint: 'Feed', width: 1080, height: 1350 },
  '1:1': { id: '1:1', label: '1:1', hint: 'Kvadrat', width: 1080, height: 1080 },
  '16:9': { id: '16:9', label: '16:9', hint: 'Gorizontal', width: 1920, height: 1080 },
}

export interface PlatformPreset {
  id: PlatformId
  label: string
  /** Insets (px) on a 1080×1920 canvas where the platform's own UI covers the video. */
  safe: SafeInsets
  note: string
}

export const PLATFORMS: Record<PlatformId, PlatformPreset> = {
  tiktok: {
    id: 'tiktok',
    label: 'TikTok',
    safe: { top: 160, bottom: 500, left: 72, right: 140 },
    note: 'O‘ng ustun va pastdagi tavsif UI ostida qoladi',
  },
  reels: {
    id: 'reels',
    label: 'Reels',
    safe: { top: 140, bottom: 440, left: 72, right: 140 },
    note: 'Pastda tavsif, o‘ngda tugmalar',
  },
  shorts: {
    id: 'shorts',
    label: 'Shorts',
    safe: { top: 150, bottom: 400, left: 72, right: 72 },
    note: 'Pastda sarlavha va kanal nomi',
  },
  feed: {
    id: 'feed',
    label: 'Feed',
    safe: { top: 64, bottom: 140, left: 72, right: 72 },
    note: 'Instagram / Facebook feed',
  },
  youtube: {
    id: 'youtube',
    label: 'YouTube',
    safe: { top: 64, bottom: 110, left: 72, right: 72 },
    note: 'Gorizontal pleyer',
  },
}

export const PLATFORM_IDS: PlatformId[] = ['tiktok', 'reels', 'shorts', 'feed', 'youtube']

export function safeInsets(platform: PlatformId, aspect: AspectId): SafeInsets {
  if (aspect === '9:16') return PLATFORMS[platform].safe
  const { width, height } = ASPECTS[aspect]
  const m = Math.round(Math.min(width, height) * 0.065)
  return { top: m, bottom: Math.round(m * 1.15), left: m, right: m }
}

export interface MotionPreset {
  id: MotionId
  label: string
  defaultStrength: number
}

export const MOTIONS: Record<MotionId, MotionPreset> = {
  in: { id: 'in', label: 'Yaqinlashish', defaultStrength: 0.11 },
  out: { id: 'out', label: 'Uzoqlashish', defaultStrength: 0.11 },
  left: { id: 'left', label: 'Chapga surish', defaultStrength: 0.1 },
  right: { id: 'right', label: 'O‘ngga surish', defaultStrength: 0.1 },
  up: { id: 'up', label: 'Yuqoriga', defaultStrength: 0.1 },
  down: { id: 'down', label: 'Pastga', defaultStrength: 0.1 },
  still: { id: 'still', label: 'Sokin', defaultStrength: 0 },
}

/** xfade transition names supported by FFmpeg 7. */
export const XFADE: Record<TransitionId, string> = {
  fade: 'fade',
  dissolve: 'dissolve',
  fadeblack: 'fadeblack',
  slideleft: 'slideleft',
  slideup: 'slideup',
  smoothup: 'smoothup',
  circleopen: 'circleopen',
  wipeleft: 'wipeleft',
}

export const TRANSITION_LABELS: Record<TransitionId, string> = {
  fade: 'fade',
  dissolve: 'dissolve',
  fadeblack: 'fadeblack',
  slideleft: 'slideleft',
  slideup: 'slideup',
  smoothup: 'smoothup',
  circleopen: 'circleopen',
  wipeleft: 'wipeleft',
}

export const LINEAR_GRADES: Record<GradeId, string> = {
  none: '',
  warm: 'colorbalance=rs=0.05:gs=0.01:bs=-0.05:rm=0.03:bm=-0.03,eq=contrast=1.04:saturation=1.08',
  cool: 'colorbalance=rs=-0.04:bs=0.06:rm=-0.02:bm=0.04,eq=contrast=1.05:saturation=1.05',
  mono: 'hue=s=0,eq=contrast=1.1:brightness=-0.01',
  punch: 'eq=contrast=1.1:saturation=1.18:gamma=0.98',
  film: 'eq=contrast=1.06:saturation=0.94:gamma=0.97,vignette=PI/5',
}

export interface QualityPreset {
  id: QualityId
  label: string
  preset: string
  crf: number
}

export const QUALITY: Record<QualityId, QualityPreset> = {
  draft: { id: 'draft', label: 'Qoralama', preset: 'veryfast', crf: 26 },
  standard: { id: 'standard', label: 'Standart', preset: 'medium', crf: 20 },
  high: { id: 'high', label: 'Yuqori', preset: 'slow', crf: 18 },
}

export const QUALITY_IDS: QualityId[] = ['draft', 'standard', 'high']

export const LOOKS: Record<CaptionLookId, { label: string; hint: string }> = {
  outline: { label: 'Kontur', hint: 'Qalin qora kontur, har qanday fonda o‘qiladi' },
  box: { label: 'Plashka', hint: 'To‘q plashka ustida oq matn' },
  clean: { label: 'Yengil', hint: 'Yarim shaffof plashka' },
}

/**
 * Fit strategy per aspect: vertical canvases crop to fill, wider canvases show the
 * full vertical frame over a blurred copy so the subject is never cut off.
 */
export function defaultFit(aspect: AspectId): FitId {
  return aspect === '4:5' ? 'cover' : aspect === '9:16' ? 'cover' : 'blur'
}

export const FPS = 30
