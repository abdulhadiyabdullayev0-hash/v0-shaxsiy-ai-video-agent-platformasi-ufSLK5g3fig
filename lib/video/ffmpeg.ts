import { execFile, spawn } from 'node:child_process'

export const FFMPEG_BIN = process.env.FFMPEG_PATH || 'ffmpeg'
export const FFPROBE_BIN = process.env.FFPROBE_PATH || 'ffprobe'

export interface FfmpegProgress {
  percent: number
  time: number
  speed?: number
}

export interface RunFfmpegOptions {
  cwd: string
  totalDuration: number
  onProgress?: (progress: FfmpegProgress) => void
  signal?: AbortSignal
}

export function runFfmpeg(args: string[], options: RunFfmpegOptions): Promise<{ stderr: string }> {
  return new Promise((resolve, reject) => {
    const child = spawn(FFMPEG_BIN, args, { cwd: options.cwd, stdio: ['ignore', 'pipe', 'pipe'] })
    let stdout = ''
    let stderr = ''
    let lastPercent = -1
    let lastEmit = 0
    let currentSpeed: number | undefined

    const onAbort = () => {
      child.kill('SIGKILL')
    }
    if (options.signal) {
      if (options.signal.aborted) onAbort()
      else options.signal.addEventListener('abort', onAbort, { once: true })
    }

    const emit = (timeUs: number, speed: number | undefined) => {
      const time = timeUs / 1_000_000
      const percent = Math.max(0, Math.min(100, (time / Math.max(0.01, options.totalDuration)) * 100))
      const now = Date.now()
      if (percent - lastPercent < 0.4 && now - lastEmit < 400 && percent < 100) return
      lastPercent = percent
      lastEmit = now
      options.onProgress?.({ percent, time, speed })
    }

    child.stdout.setEncoding('utf8')
    child.stdout.on('data', (chunk: string) => {
      stdout += chunk
      const lines = stdout.split('\n')
      stdout = lines.pop() ?? ''
      for (const line of lines) {
        const trimmed = line.trim()
        if (trimmed.startsWith('out_time_us=')) {
          const value = Number(trimmed.slice('out_time_us='.length))
          if (Number.isFinite(value)) emit(value, currentSpeed)
        } else if (trimmed.startsWith('speed=')) {
          const raw = trimmed.slice('speed='.length).replace('x', '')
          const parsed = Number(raw)
          currentSpeed = Number.isFinite(parsed) ? parsed : undefined
        }
      }
    })

    child.stderr.setEncoding('utf8')
    child.stderr.on('data', (chunk: string) => {
      stderr += chunk
      if (stderr.length > 12_000) stderr = stderr.slice(-12_000)
    })

    child.on('error', (err) => {
      options.signal?.removeEventListener('abort', onAbort)
      reject(new Error(`FFmpeg ishga tushmadi: ${err.message}`))
    })

    child.on('close', (code) => {
      options.signal?.removeEventListener('abort', onAbort)
      if (options.signal?.aborted) {
        reject(new Error('Render bekor qilindi'))
        return
      }
      if (code !== 0) {
        const tail = stderr
          .split('\n')
          .map((l) => l.trim())
          .filter(Boolean)
          .slice(-6)
          .join(' | ')
        reject(new Error(`FFmpeg xatosi (kod ${code}): ${tail || 'sabab noma’lum'}`))
        return
      }
      resolve({ stderr })
    })
  })
}

export function execBinary(bin: string, args: string[]): Promise<string> {
  return new Promise((resolve, reject) => {
    execFile(bin, args, { maxBuffer: 4 * 1024 * 1024 }, (error, stdout, stderr) => {
      if (error) reject(new Error(stderr || error.message))
      else resolve(stdout)
    })
  })
}

export interface EngineInfo {
  version: string
  libass: boolean
  libx264: boolean
  path: string
}

const ENGINE_KEY = '__videoAgentEngineInfo'

export async function getEngineInfo(): Promise<EngineInfo> {
  const g = globalThis as unknown as Record<string, Promise<EngineInfo> | undefined>
  if (!g[ENGINE_KEY]) {
    g[ENGINE_KEY] = execBinary(FFMPEG_BIN, ['-hide_banner', '-version'])
      .then((out) => {
        const version = /ffmpeg version (\S+)/.exec(out)?.[1]?.replace(/-static$/, '') ?? 'noma’lum'
        return {
          version,
          libass: out.includes('--enable-libass'),
          libx264: out.includes('--enable-libx264'),
          path: FFMPEG_BIN,
        }
      })
      .catch(() => ({ version: 'topilmadi', libass: false, libx264: false, path: FFMPEG_BIN }))
  }
  return g[ENGINE_KEY]!
}
