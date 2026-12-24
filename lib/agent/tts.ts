import { readFile } from 'node:fs/promises'
import { EdgeTTS } from 'node-edge-tts'
import { probeVideo } from '@/lib/video/probe'
import type { TtsWord } from './types'

export interface TtsResult {
  file: string
  duration: number
  words: TtsWord[]
}

interface RawBoundary {
  part?: string
  start?: number
  end?: number
}

export function sanitizeNarration(text: string): string {
  return text
    .replace(/[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}]/gu, '')
    .replace(/[*_#`>~|]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

function cleanToken(value: string): string {
  return value.replace(/\s+/g, ' ').trim().slice(0, 42)
}

function evenWords(text: string, duration: number): TtsWord[] {
  const tokens = text.split(' ').filter(Boolean)
  if (!tokens.length) return []
  const weights = tokens.map((t) => Math.max(2, t.replace(/[^\p{L}\p{N}]/gu, '').length || t.length) + 1)
  const sum = weights.reduce((a, b) => a + b, 0) || 1
  const start = 0.05
  const span = Math.max(0.2, duration - 0.1)
  let cursor = start
  return tokens.map((token, i) => {
    const d = (weights[i] / sum) * span
    const word = { text: cleanToken(token), start: cursor, end: cursor + d }
    cursor += d
    return word
  })
}

function clampWords(words: TtsWord[], duration: number): TtsWord[] {
  const out: TtsWord[] = []
  let cursor = 0
  for (const word of words) {
    if (word.start >= duration) break
    const start = Math.min(Math.max(word.start, cursor), Math.max(0, duration - 0.05))
    const end = Math.min(Math.max(word.end, start + 0.05), duration)
    out.push({ text: word.text, start, end })
    cursor = end
  }
  return out
}

async function readBoundaries(jsonFile: string, text: string, duration: number): Promise<TtsWord[]> {
  try {
    const parsed = JSON.parse(await readFile(jsonFile, 'utf8')) as RawBoundary[]
    const words: TtsWord[] = []
    for (const item of parsed) {
      if (typeof item.part !== 'string') continue
      const token = cleanToken(item.part)
      if (!token) continue
      if (typeof item.start !== 'number' || typeof item.end !== 'number') continue
      words.push({ text: token, start: item.start / 1000, end: item.end / 1000 })
    }
    if (words.length) return clampWords(words, duration)
  } catch {
    // Subtitles JSON is optional — fall back to proportional timing below.
  }
  return clampWords(evenWords(text, duration), duration)
}

/**
 * Synthesizes one scene with Microsoft Edge's free neural TTS and measures the
 * resulting mp3. Word boundaries come from the same request, so karaoke
 * captions line up with the actual voice.
 */
export async function synthesizeNarration(args: {
  text: string
  voice: string
  locale: string
  outFile: string
  rate?: string
}): Promise<TtsResult> {
  const text = sanitizeNarration(args.text)
  if (!text) throw new Error('Diktor matni bo‘sh')

  try {
    const tts = new EdgeTTS({
      voice: args.voice,
      lang: args.locale,
      outputFormat: 'audio-24khz-48kbitrate-mono-mp3',
      rate: args.rate ?? '+0%',
      pitch: '+0Hz',
      saveSubtitles: true,
    })
    await tts.ttsPromise(text, args.outFile)
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error)
    throw new Error(`Edge TTS ovoz yozmadi (${args.voice}): ${reason.slice(0, 160)}`)
  }

  const probe = await probeVideo(args.outFile)
  if (!(probe.duration > 0.3)) throw new Error(`Ovoz fayli yaroqsiz (${args.voice})`)

  const words = await readBoundaries(`${args.outFile}.json`, text, probe.duration)
  return { file: args.outFile, duration: probe.duration, words }
}
