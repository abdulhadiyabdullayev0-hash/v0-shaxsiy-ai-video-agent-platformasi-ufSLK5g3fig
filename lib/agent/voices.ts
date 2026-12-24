import type { AgentLanguage, VoiceGender } from './types'

export interface VoiceLocale {
  label: string
  /** BCP-47 locale passed to Edge TTS. */
  locale: string
  female: string
  male: string
}

/** Microsoft Edge neural voices (free, no key). Names verified against the Edge voice list. */
export const VOICE_LOCALES: Record<AgentLanguage, VoiceLocale> = {
  uz: { label: 'O‘zbekcha', locale: 'uz-UZ', female: 'uz-UZ-MadinaNeural', male: 'uz-UZ-SardorNeural' },
  ru: { label: 'Русский', locale: 'ru-RU', female: 'ru-RU-SvetlanaNeural', male: 'ru-RU-DmitryNeural' },
  en: { label: 'English', locale: 'en-US', female: 'en-US-AvaNeural', male: 'en-US-AndrewNeural' },
}

export const AGENT_LANGUAGES: AgentLanguage[] = ['uz', 'ru', 'en']
export const VOICE_GENDERS: VoiceGender[] = ['female', 'male']

export const GENDER_LABELS: Record<VoiceGender, string> = {
  female: 'Ayol ovozi',
  male: 'Erkak ovozi',
}

export function voiceFor(language: AgentLanguage, gender: VoiceGender): string {
  const locale = VOICE_LOCALES[language]
  return gender === 'male' ? locale.male : locale.female
}

/** Short human label for UI, e.g. "Madina · uz-UZ". */
export function voiceShortName(voiceId: string): string {
  const parts = voiceId.split('-')
  return parts[2]?.replace(/Neural$/, '') ?? voiceId
}
