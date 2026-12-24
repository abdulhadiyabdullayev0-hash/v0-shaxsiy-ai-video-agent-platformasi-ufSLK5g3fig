import { execBinary, FFPROBE_BIN } from './ffmpeg'

export interface MediaProbe {
  width: number
  height: number
  duration: number
  fps: number
  videoCodec: string
  audioCodec: string
  bitrate: number
  sizeBytes: number
}

interface FfprobeStream {
  codec_type?: string
  codec_name?: string
  width?: number
  height?: number
  avg_frame_rate?: string
  r_frame_rate?: string
  duration?: string
}

interface FfprobeFormat {
  duration?: string
  bit_rate?: string
  size?: string
}

function parseRate(rate: string | undefined): number {
  if (!rate) return 0
  const [num, den] = rate.split('/').map(Number)
  if (!Number.isFinite(num) || !Number.isFinite(den) || den === 0) return 0
  return num / den
}

export async function probeVideo(file: string): Promise<MediaProbe> {
  const raw = await execBinary(FFPROBE_BIN, [
    '-v',
    'error',
    '-print_format',
    'json',
    '-show_format',
    '-show_streams',
    file,
  ])
  const data = JSON.parse(raw) as { streams?: FfprobeStream[]; format?: FfprobeFormat }
  const streams = data.streams ?? []
  const video = streams.find((s) => s.codec_type === 'video')
  const audio = streams.find((s) => s.codec_type === 'audio')
  const format = data.format ?? {}

  return {
    width: video?.width ?? 0,
    height: video?.height ?? 0,
    duration: Number(format.duration ?? video?.duration ?? 0),
    fps: parseRate(video?.avg_frame_rate) || parseRate(video?.r_frame_rate),
    videoCodec: video?.codec_name ?? 'noma’lum',
    audioCodec: audio?.codec_name ?? 'yo‘q',
    bitrate: Number(format.bit_rate ?? 0),
    sizeBytes: Number(format.size ?? 0),
  }
}
