import { chmod, mkdir, readFile, rename, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { DATA_DIR } from '@/lib/video/assets'

export const DEFAULT_GEMINI_MODEL = 'gemini-2.5-flash'
export const DEFAULT_WAN_SPACE = 'prithivMLmods/Wan2.2-Fast'
export const DEFAULT_LTX_SPACE = 'Lightricks/ltx-video-distilled'

const SETTINGS_FILE = path.join(DATA_DIR, 'settings.json')

export const GEMINI_KEY_PATTERN = /^[A-Za-z0-9_-]{20,120}$/
export const HF_TOKEN_PATTERN = /^(hf|api)_[A-Za-z0-9]{20,120}$/

export type KeySource = 'env' | 'studio' | null

export interface KeyStatus {
  configured: boolean
  source: KeySource
  hint: string | null
}

export interface ResolvedSettings {
  geminiApiKey: string | null
  geminiSource: KeySource
  geminiModel: string
  hfToken: string | null
  hfSource: KeySource
  wanSpace: string
  ltxSpace: string
}

export interface PublicSettings {
  gemini: KeyStatus
  hf: KeyStatus
  providers: { script: 'gemini' | 'pollinations' }
  defaults: { geminiModel: string; wanSpace: string; ltxSpace: string }
}

interface StoredSettings {
  geminiApiKey?: string
  hfToken?: string
}

function clean(value: unknown): string | null {
  return typeof value === 'string' && value.trim() ? value.trim() : null
}

function maskKey(key: string | null): string | null {
  if (!key) return null
  return `••••${key.slice(-4)}`
}

async function readStored(): Promise<StoredSettings> {
  try {
    const raw = await readFile(SETTINGS_FILE, 'utf8')
    const parsed = JSON.parse(raw) as StoredSettings
    return {
      geminiApiKey: clean(parsed.geminiApiKey) ?? undefined,
      hfToken: clean(parsed.hfToken) ?? undefined,
    }
  } catch {
    return {}
  }
}

async function writeStored(data: StoredSettings): Promise<void> {
  await mkdir(DATA_DIR, { recursive: true })
  const tmp = `${SETTINGS_FILE}.${Math.random().toString(36).slice(2)}.tmp`
  await writeFile(tmp, JSON.stringify(data, null, 2), { encoding: 'utf8', mode: 0o600 })
  await rename(tmp, SETTINGS_FILE)
  await chmod(SETTINGS_FILE, 0o600).catch(() => {})
}

// Server env vars are the default; a key pasted in the studio overrides them
// so the user can rotate keys without touching the deployment config.
export async function resolveSettings(): Promise<ResolvedSettings> {
  const stored = await readStored()
  const envGemini = clean(process.env.GEMINI_API_KEY)
  const envHf = clean(process.env.HF_TOKEN)
  const studioGemini = clean(stored.geminiApiKey)
  const studioHf = clean(stored.hfToken)

  return {
    geminiApiKey: studioGemini ?? envGemini,
    geminiSource: studioGemini ? 'studio' : envGemini ? 'env' : null,
    geminiModel: clean(process.env.GEMINI_MODEL) ?? DEFAULT_GEMINI_MODEL,
    hfToken: studioHf ?? envHf,
    hfSource: studioHf ? 'studio' : envHf ? 'env' : null,
    wanSpace: clean(process.env.HF_SPACE_WAN) ?? DEFAULT_WAN_SPACE,
    ltxSpace: clean(process.env.HF_SPACE_LTX) ?? DEFAULT_LTX_SPACE,
  }
}

export async function getPublicSettings(): Promise<PublicSettings> {
  const resolved = await resolveSettings()
  return {
    gemini: {
      configured: Boolean(resolved.geminiApiKey),
      source: resolved.geminiSource,
      hint: maskKey(resolved.geminiApiKey),
    },
    hf: {
      configured: Boolean(resolved.hfToken),
      source: resolved.hfSource,
      hint: maskKey(resolved.hfToken),
    },
    providers: { script: resolved.geminiApiKey ? 'gemini' : 'pollinations' },
    defaults: {
      geminiModel: resolved.geminiModel,
      wanSpace: resolved.wanSpace,
      ltxSpace: resolved.ltxSpace,
    },
  }
}

export interface SettingsPatch {
  geminiApiKey?: string | null
  hfToken?: string | null
}

export class SettingsError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'SettingsError'
  }
}

export async function updateSettings(patch: SettingsPatch): Promise<PublicSettings> {
  const stored = await readStored()
  const next: StoredSettings = { ...stored }

  if (patch.geminiApiKey !== undefined) {
    const value = clean(patch.geminiApiKey)
    if (value === null) delete next.geminiApiKey
    else if (!GEMINI_KEY_PATTERN.test(value)) {
      throw new SettingsError('Gemini kaliti formati noto‘g‘ri: AI Studio’dagi kalitni to‘liq nusxalang.')
    } else next.geminiApiKey = value
  }

  if (patch.hfToken !== undefined) {
    const value = clean(patch.hfToken)
    if (value === null) delete next.hfToken
    else if (!HF_TOKEN_PATTERN.test(value)) {
      throw new SettingsError('Hugging Face tokeni “hf_...” bilan boshlanishi va kamida 23 belgi bo‘lishi kerak.')
    } else next.hfToken = value
  }

  await writeStored(next)
  return getPublicSettings()
}
