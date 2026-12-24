'use client'

import { ArrowDown, Check, Clapperboard, Loader2, Wand2 } from 'lucide-react'
import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react'
import { Button } from '@/components/ui/button'
import type { AgentLanguage, AgentRun, MediaMode, VoiceGender } from '@/lib/agent/types'
import { AGENT_LANGUAGES, GENDER_LABELS, VOICE_GENDERS, VOICE_LOCALES, voiceFor, voiceShortName } from '@/lib/agent/voices'
import type { AspectId, PlatformId, QualityId } from '@/lib/video/types'
import { cn } from '@/lib/utils'
import { KeySettings } from './key-settings'
import { PipelineSteps } from './pipeline-steps'
import { SceneCards } from './scene-cards'
import { isRunActive, useAgentRun, useAgentSettings } from './use-agent'

interface AgentPanelProps {
  aspect: AspectId
  platform: PlatformId
  quality: QualityId
  onComplete: (run: AgentRun) => void
}

const EXAMPLES: { label: string; idea: string }[] = [
  {
    label: 'Odat',
    idea: 'Ertalab 5 da turish odatini bir haftada qanday shakllantirish mumkin — motivatsion, amaliy maslahatlar bilan.',
  },
  {
    label: 'Mahsulot',
    idea: 'Qo‘lda tayyorlangan sovun sotadigan kichik brend uchun yangi kolleksiya haqida qisqa reklama.',
  },
  {
    label: 'Fakt',
    idea: 'Miya nima uchun kechasi ham ishlaydi: uyqu va xotira haqidagi uchta hayratlanarli fakt.',
  },
]

const MEDIA_MODES: { id: MediaMode; label: string }[] = [
  { id: 'video', label: 'Video (HF)' },
  { id: 'auto', label: 'Avto' },
  { id: 'image', label: 'Rasm + Ken Burns' },
]

const MEDIA_HINT: Record<MediaMode, string> = {
  video: 'Har bir sahna Hugging Face Space orqali klipga aylanadi (Wan 2.2 → LTX zaxira). Kvota tugasa — Ken Burns.',
  auto: 'Rejissyor qaysi sahna harakatga muhtoj bo‘lsa, faqat o‘shanga klip yasaydi.',
  image: 'Pollinations rasm (bepul navbat: 1 rasm / 45 s) + FFmpeg Ken Burns harakati.',
}

interface SegmentedProps<T extends string> {
  label: string
  value: T
  options: { id: T; label: string; hint?: string }[]
  onChange: (value: T) => void
  disabled?: boolean
  tone?: 'primary' | 'signal'
}

function Segmented<T extends string>({ label, value, options, onChange, disabled, tone = 'primary' }: SegmentedProps<T>) {
  const labelId = `seg-${label.replace(/\s+/g, '-').toLowerCase()}`
  return (
    <div>
      <p id={labelId} className="font-mono text-[10px] uppercase tracking-[0.16em] text-muted-foreground">
        {label}
      </p>
      <div role="radiogroup" aria-labelledby={labelId} className="mt-1.5 flex flex-wrap gap-1.5">
        {options.map((option) => {
          const active = option.id === value
          return (
            <button
              key={option.id}
              type="button"
              role="radio"
              aria-checked={active}
              disabled={disabled}
              title={option.hint}
              onClick={() => onChange(option.id)}
              className={cn(
                'rounded-lg border px-2.5 py-1.5 text-[12px] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50',
                active
                  ? tone === 'signal'
                    ? 'border-signal/60 bg-signal/12 text-signal'
                    : 'border-primary bg-primary/12 text-foreground'
                  : 'border-border bg-secondary/35 text-secondary-foreground hover:border-primary/35 hover:bg-secondary/65',
              )}
            >
              {option.label}
            </button>
          )
        })}
      </div>
    </div>
  )
}

export function AgentPanel({ aspect, platform, quality, onComplete }: AgentPanelProps) {
  const { settings, refresh: refreshSettings } = useAgentSettings()
  const [idea, setIdea] = useState('')
  const [language, setLanguage] = useState<AgentLanguage>('uz')
  const [gender, setGender] = useState<VoiceGender>('female')
  const [mediaMode, setMediaMode] = useState<MediaMode>('auto')
  const [music, setMusic] = useState(true)
  const [runId, setRunId] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const notified = useRef<string | null>(null)

  const { run } = useAgentRun(runId)
  const active = isRunActive(run)
  const busy = submitting || active
  const voiceId = voiceFor(language, gender)

  // The active run id lives in the URL (?run=...) so a reload or a shared link
  // reopens the same pipeline instead of an empty form.
  useEffect(() => {
    const id = new URLSearchParams(window.location.search).get('run')
    if (id && /^[a-z0-9]{6,32}$/.test(id)) setRunId(id)
  }, [])

  const selectRun = useCallback((id: string) => {
    setRunId(id)
    const url = new URL(window.location.href)
    url.searchParams.set('run', id)
    window.history.replaceState(null, '', url.toString())
  }, [])

  useEffect(() => {
    if (!run || notified.current === run.id) return
    if (run.status === 'done' && run.renderJobId && run.spec) {
      notified.current = run.id
      onComplete(run)
    }
  }, [run, onComplete])

  const handleSubmit = useCallback(
    async (event: FormEvent<HTMLFormElement>) => {
      event.preventDefault()
      if (busy || idea.trim().length < 8) return
      setSubmitting(true)
      setError(null)
      notified.current = null
      try {
        const response = await fetch('/api/agent/runs', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            idea: idea.trim(),
            options: { language, gender, mediaMode, aspect, platform, quality, music },
          }),
        })
        const data = (await response.json()) as { id?: string; error?: string }
        if (!response.ok || !data.id) throw new Error(data.error ?? 'Agent ishga tushmadi')
        selectRun(data.id)
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Kutilmagan xato')
      } finally {
        setSubmitting(false)
      }
    },
    [aspect, busy, gender, idea, language, mediaMode, music, platform, quality, selectRun],
  )

  const scriptProvider = settings?.providers.script ?? 'pollinations'
  const done = run?.status === 'done'

  return (
    <section
      aria-labelledby="agent-title"
      className="rise mt-6 rounded-2xl border border-border bg-card p-4 md:p-5"
      style={{ animationDelay: '40ms' }}
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="font-mono text-[11px] uppercase tracking-[0.18em] text-signal">2-bosqich · AI agent</p>
          <h2 id="agent-title" className="mt-1.5 text-balance text-xl font-semibold tracking-tight md:text-2xl">
            G‘oyani yozing — rejissyor, diktor va rassom birgalikda video yasaydi
          </h2>
        </div>
        <KeySettings settings={settings} onSaved={refreshSettings} />
      </div>

      <form onSubmit={handleSubmit} className="mt-4">
        <label htmlFor="agent-idea" className="flex items-baseline justify-between gap-3">
          <span className="text-[13px] font-medium">Video g‘oyasi</span>
          <span className="font-mono text-[10px] text-muted-foreground">{idea.length}/600</span>
        </label>
        <textarea
          id="agent-idea"
          value={idea}
          onChange={(event) => setIdea(event.target.value)}
          maxLength={600}
          rows={3}
          disabled={busy}
          placeholder="Masalan: ertalab 5 da turish odati haqida qisqa motivatsion video…"
          className="mt-1.5 w-full resize-y rounded-xl border border-input bg-background px-3 py-2.5 text-[14px] leading-relaxed text-foreground placeholder:text-muted-foreground/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60"
        />

        <div className="mt-2 flex flex-wrap items-center gap-1.5">
          <span className="font-mono text-[10px] uppercase tracking-[0.14em] text-muted-foreground">Namuna:</span>
          {EXAMPLES.map((example) => (
            <button
              key={example.label}
              type="button"
              disabled={busy}
              onClick={() => setIdea(example.idea)}
              className="rounded-md border border-border px-2 py-1 font-mono text-[10px] text-secondary-foreground transition-colors hover:border-signal/45 hover:text-signal disabled:opacity-50"
            >
              {example.label}
            </button>
          ))}
        </div>

        <div className="mt-4 grid gap-3.5 sm:grid-cols-3">
          <Segmented
            label="Til"
            value={language}
            onChange={setLanguage}
            disabled={busy}
            options={AGENT_LANGUAGES.map((id) => ({ id, label: VOICE_LOCALES[id].label }))}
          />
          <Segmented
            label="Diktor ovozi"
            value={gender}
            onChange={setGender}
            disabled={busy}
            options={VOICE_GENDERS.map((id) => ({ id, label: GENDER_LABELS[id], hint: voiceFor(language, id) }))}
          />
          <Segmented
            label="Kadr rejimi"
            value={mediaMode}
            onChange={setMediaMode}
            disabled={busy}
            tone="signal"
            options={MEDIA_MODES.map((mode) => ({ id: mode.id, label: mode.label, hint: MEDIA_HINT[mode.id] }))}
          />
        </div>

        <p className="mt-2.5 font-mono text-[10px] leading-relaxed text-muted-foreground">
          {VOICE_LOCALES[language].locale} · {voiceShortName(voiceId)} · {MEDIA_HINT[mediaMode]}
        </p>

        <div className="mt-4 flex flex-col gap-3 border-t border-border/70 pt-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0 space-y-1.5">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 font-mono text-[10px] text-muted-foreground">
              <span className="inline-flex items-center gap-1.5">
                <span
                  className={cn('size-1.5 rounded-full', scriptProvider === 'gemini' ? 'bg-primary' : 'bg-signal')}
                  aria-hidden
                />
                Rejissyor: {scriptProvider === 'gemini' ? 'Gemini' : 'Pollinations (kalitsiz)'}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className={cn('size-1.5 rounded-full', settings?.hf.configured ? 'bg-primary' : 'bg-signal')} aria-hidden />
                Video: HF {settings?.hf.configured ? 'token bilan' : 'kalitsiz navbat'}
              </span>
            </div>
            {scriptProvider === 'pollinations' && (
              <p className="max-w-md text-[11px] leading-snug text-signal">
                Kalitsiz Rejissyor matni grammatik xatolarga moyil — aniq ssenariy uchun bepul Gemini kalitini “Kalitlar”dan
                kiriting.
              </p>
            )}
            <button
              type="button"
              aria-pressed={music}
              disabled={busy}
              onClick={() => setMusic((value) => !value)}
              className="inline-flex items-center gap-2 text-[12px] text-secondary-foreground disabled:opacity-50"
            >
              <span
                className={cn(
                  'flex size-4 items-center justify-center rounded-[5px] border',
                  music ? 'border-primary bg-primary text-primary-foreground' : 'border-muted-foreground/50',
                )}
                aria-hidden
              >
                {music && <Check className="size-3" strokeWidth={3} />}
              </span>
              Fon musiqasi (ovoz ostida ducking)
            </button>
          </div>

          <Button type="submit" disabled={busy || idea.trim().length < 8} className="h-12 w-full rounded-xl text-[15px] font-semibold sm:w-auto sm:min-w-[230px]">
            {busy ? <Loader2 className="size-4 animate-spin" /> : <Wand2 className="size-4" />}
            {busy ? 'Agent ishlayapti…' : 'Agentni ishga tushirish'}
          </Button>
        </div>

        {error && (
          <p role="alert" className="mt-2 text-[12px] text-destructive">
            {error}
          </p>
        )}
      </form>

      {run && <PipelineSteps run={run} />}
      {run && <SceneCards run={run} />}

      {run && done && (
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-primary/35 bg-primary/8 p-3">
          <p className="flex items-start gap-2 text-[12px] leading-relaxed text-secondary-foreground">
            <Clapperboard className="mt-0.5 size-3.5 shrink-0 text-primary" />
            <span>
              Video tayyor va pastdagi preview’ga yuklandi. Formatni almashtirib qayta render qilish ham mumkin — retsept
              o‘sha-o‘sha qoladi.
            </span>
          </p>
          <a
            href="#preview-panel"
            className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-lg bg-primary px-3 text-[12px] font-semibold text-primary-foreground transition-colors hover:bg-primary/90"
          >
            Videoni ko‘rish
            <ArrowDown className="size-3.5" />
          </a>
        </div>
      )}
    </section>
  )
}
