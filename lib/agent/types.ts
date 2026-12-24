import type { AspectId, GradeId, MotionId, PlatformId, QualityId, RenderSpec } from '@/lib/video/types'

export type AgentLanguage = 'uz' | 'ru' | 'en'
export type VoiceGender = 'female' | 'male'
export type MediaMode = 'video' | 'image' | 'auto'

export type AgentStepKey = 'script' | 'voice' | 'media' | 'compose' | 'render'
export type AgentStepStatus = 'pending' | 'active' | 'done' | 'error' | 'skipped'

export interface AgentStep {
  key: AgentStepKey
  label: string
  status: AgentStepStatus
  detail: string
  startedAt?: number
  finishedAt?: number
}

/** Word boundary from Edge TTS, in seconds relative to the scene's own audio file. */
export interface TtsWord {
  text: string
  start: number
  end: number
}

export interface AgentScene {
  index: number
  label: string
  narration: string
  visualPrompt: string
  duration: number
  motion: MotionId
  media: 'image' | 'video'
  grade?: GradeId
  voiceDuration?: number
  words?: TtsWord[]
  /** `@data/assets/<runId>/...` sources the render engine resolves locally. */
  image?: string
  video?: string
  clipDurationSec?: number
  mediaSource?: 'hf-wan' | 'hf-ltx' | 'pollinations'
  note?: string
}

export interface DirectorScene {
  label: string
  narration: string
  visualPrompt: string
  duration: number
  motion: MotionId
  media: 'image' | 'video'
}

export interface DirectorDraft {
  title: string
  hook: string
  visualStyle: string
  scenes: DirectorScene[]
}

export interface AgentRunOptions {
  language: AgentLanguage
  gender: VoiceGender
  mediaMode: MediaMode
  aspect: AspectId
  platform: PlatformId
  quality: QualityId
  music: boolean
}

export interface AgentLogEntry {
  t: number
  text: string
}

export type AgentRunStatus = 'queued' | 'running' | 'done' | 'error'

export interface AgentRun {
  id: string
  status: AgentRunStatus
  idea: string
  options: AgentRunOptions
  createdAt: number
  startedAt?: number
  finishedAt?: number
  error?: string
  title?: string
  hook?: string
  scriptProvider?: 'gemini' | 'pollinations'
  scriptModel?: string
  voiceId?: string
  steps: AgentStep[]
  scenes: AgentScene[]
  spec?: RenderSpec
  renderJobId?: string
  log: AgentLogEntry[]
}

export const AGENT_STEP_KEYS: AgentStepKey[] = ['script', 'voice', 'media', 'compose', 'render']

export const AGENT_STEP_LABELS: Record<AgentStepKey, string> = {
  script: 'Ssenariy',
  voice: 'Ovoz',
  media: 'Kadr',
  compose: 'Montaj',
  render: 'Render',
}

export function initialSteps(): AgentStep[] {
  return AGENT_STEP_KEYS.map((key) => ({
    key,
    label: AGENT_STEP_LABELS[key],
    status: 'pending' as const,
    detail: '',
  }))
}
