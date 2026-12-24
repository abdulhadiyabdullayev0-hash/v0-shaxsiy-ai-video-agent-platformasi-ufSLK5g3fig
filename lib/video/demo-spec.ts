import type { AspectId, CaptionLookId, PlatformId, RenderOptions, RenderSpec } from './types'

export const DEMO_SCENE_DURATION = [5.0, 4.5, 4.5] as const
export const DEMO_TRANSITION = 0.45

export const DEMO_TOTAL = DEMO_SCENE_DURATION.reduce((a, b) => a + b, 0) - DEMO_TRANSITION * 2

export type DemoLayerFlags = {
  captions: boolean
  karaoke: boolean
  motion: boolean
  music: boolean
}

export interface DemoFlags {
  captions?: boolean
  motion?: boolean
  music?: boolean
  platform?: PlatformId
  look?: CaptionLookId
  karaoke?: boolean
}

export function buildDemoSpec(flags: DemoFlags = {}): RenderSpec {
  const { captions = true, motion = true, music = true, platform = 'tiktok', look = 'outline', karaoke = true } = flags

  return {
    version: 1,
    title: 'Kuniga 1 ta video — 3 daqiqada',
    aspect: '9:16',
    platform,
    fps: 30,
    style: { look, highlight: '#FFE14D', karaoke, scale: 1 },
    scenes: [
      {
        id: 's1',
        label: 'Muammo',
        image: '/demo/scene-1.png',
        duration: DEMO_SCENE_DURATION[0],
        fit: 'cover',
        motion: motion ? 'in' : 'still',
        grade: 'warm',
      },
      {
        id: 's2',
        label: 'Yechim',
        image: '/demo/scene-2.png',
        duration: DEMO_SCENE_DURATION[1],
        fit: 'cover',
        motion: motion ? 'right' : 'still',
        grade: 'warm',
        transition: { type: 'smoothup', duration: DEMO_TRANSITION },
      },
      {
        id: 's3',
        label: 'Natija',
        image: '/demo/scene-3.png',
        duration: DEMO_SCENE_DURATION[2],
        fit: 'cover',
        motion: motion ? 'out' : 'still',
        grade: 'warm',
        transition: { type: 'smoothup', duration: DEMO_TRANSITION },
      },
    ],
    captions: captions
      ? [
          { id: 'hook', style: 'hook', start: 0.25, end: 3.45, text: 'Kuniga 1 ta video — 3 daqiqada' },
          {
            id: 'c1',
            style: 'caption',
            start: 0.9,
            end: 4.35,
            text: 'Ssenariy, ovoz va montajni endi agent bajaradi.',
            emphasis: ['agent'],
          },
          {
            id: 'c2',
            style: 'caption',
            start: 4.95,
            end: 8.2,
            text: '9:16 format — TikTok, Reels va Shorts uchun tayyor.',
            emphasis: ['9:16'],
          },
          {
            id: 'c3',
            style: 'caption',
            start: 8.95,
            end: 12.65,
            text: 'G‘oyani siz aytasiz — qolganini u bajaradi.',
            emphasis: ['siz', 'u'],
          },
        ]
      : [],
    audio: { voice: null, music: music ? '/demo/bed.mp3' : null, musicVolume: 0.55 },
    watermark: '@videostudio.uz',
  }
}

export function variantOptions(aspect: AspectId, quality: RenderOptions['quality'] = 'draft'): RenderOptions {
  if (aspect === '9:16') return { aspect, quality }
  if (aspect === '4:5') return { aspect, quality, fitOverride: 'cover' }
  return { aspect, quality, fitOverride: 'blur' }
}
