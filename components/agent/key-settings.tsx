'use client'

import { Check, KeyRound, Loader2, ShieldCheck, Trash2, X } from 'lucide-react'
import { useId, useState } from 'react'
import type { KeyStatus, PublicSettings } from '@/lib/agent/settings'
import { cn } from '@/lib/utils'

interface KeySettingsProps {
  settings: PublicSettings | null
  onSaved: () => Promise<unknown> | void
}

type Field = 'geminiApiKey' | 'hfToken'
type Target = 'gemini' | 'hf'

interface Notice {
  target: Target
  ok: boolean
  text: string
}

interface ProviderRow {
  target: Target
  field: Field
  envName: string
  title: string
  hint: string
  link: { href: string; label: string }
  statusKey: 'gemini' | 'hf'
}

const PROVIDERS: ProviderRow[] = [
  {
    target: 'gemini',
    field: 'geminiApiKey',
    envName: 'GEMINI_API_KEY',
    title: 'Ssenariy — Google Gemini',
    hint: 'Bepul tier: gemini-2.5-flash. Kalit bo‘lmasa ham kalitsiz Rejissyor ishlaydi.',
    link: { href: 'https://aistudio.google.com/app/apikey', label: 'aistudio.google.com/app/apikey' },
    statusKey: 'gemini',
  },
  {
    target: 'hf',
    field: 'hfToken',
    envName: 'HF_TOKEN',
    title: 'Video kadrlar — Hugging Face',
    hint: 'Token ixtiyoriy: ZeroGPU bepul navbatini kengaytiradi. Bo‘lmasa — rasm + Ken Burns.',
    link: { href: 'https://huggingface.co/settings/tokens', label: 'huggingface.co/settings/tokens' },
    statusKey: 'hf',
  },
]

function StatusChip({ status }: { status: KeyStatus }) {
  if (!status.configured) {
    return (
      <span className="inline-flex items-center gap-1 rounded-md border border-border px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground">
        <X className="size-3" /> saqlanmagan
      </span>
    )
  }
  return (
    <span className="inline-flex items-center gap-1 rounded-md border border-primary/45 bg-primary/10 px-1.5 py-0.5 font-mono text-[10px] text-primary">
      <Check className="size-3" />
      {status.source === 'env' ? 'env' : 'studio'} · {status.hint}
    </span>
  )
}

export function KeySettings({ settings, onSaved }: KeySettingsProps) {
  const [open, setOpen] = useState(false)
  const [drafts, setDrafts] = useState<Record<Field, string>>({ geminiApiKey: '', hfToken: '' })
  const [busy, setBusy] = useState<Target | null>(null)
  const [notice, setNotice] = useState<Notice | null>(null)
  const baseId = useId()

  const configuredCount = (settings?.gemini.configured ? 1 : 0) + (settings?.hf.configured ? 1 : 0)

  const save = async (row: ProviderRow, value: string | null) => {
    setBusy(row.target)
    setNotice(null)
    try {
      const response = await fetch('/api/agent/settings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ [row.field]: value }),
      })
      const data = (await response.json()) as { error?: string }
      if (!response.ok) throw new Error(data.error ?? 'Saqlanmadi')
      await onSaved()
      setDrafts((prev) => ({ ...prev, [row.field]: '' }))
      setNotice({ target: row.target, ok: true, text: value === null ? 'Kalit o‘chirildi' : 'Kalit serverda saqlandi' })
    } catch (error) {
      setNotice({ target: row.target, ok: false, text: error instanceof Error ? error.message : 'Saqlanmadi' })
    } finally {
      setBusy(null)
    }
  }

  const check = async (row: ProviderRow) => {
    setBusy(row.target)
    setNotice(null)
    try {
      const response = await fetch('/api/agent/settings/check', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ target: row.target }),
      })
      const data = (await response.json()) as { ok?: boolean; message?: string; error?: string }
      if (!response.ok) throw new Error(data.error ?? 'Tekshirilmadi')
      setNotice({ target: row.target, ok: Boolean(data.ok), text: data.message ?? 'Natija yo‘q' })
    } catch (error) {
      setNotice({ target: row.target, ok: false, text: error instanceof Error ? error.message : 'Tekshirilmadi' })
    } finally {
      setBusy(null)
    }
  }

  return (
    <div className="w-full">
      <button
        type="button"
        aria-expanded={open}
        aria-controls={`${baseId}-panel`}
        onClick={() => setOpen((value) => !value)}
        className={cn(
          'flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 font-mono text-[11px] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
          open ? 'border-primary/60 bg-primary/10 text-primary' : 'border-border text-secondary-foreground hover:border-primary/35',
        )}
      >
        <KeyRound className="size-3.5" />
        Kalitlar
        <span className="rounded-[4px] bg-secondary px-1 text-[10px] text-muted-foreground">{configuredCount}/2</span>
      </button>

      {open && (
        <div id={`${baseId}-panel`} className="mt-3 rounded-xl border border-border bg-secondary/25 p-3 md:p-4">
          <p className="flex items-start gap-2 text-[12px] leading-relaxed text-muted-foreground">
            <ShieldCheck className="mt-0.5 size-3.5 shrink-0 text-primary" />
            <span>
              Kalitlar faqat serverda (<span className="font-mono">.data/settings.json</span>, 0600) yoki env orqali saqlanadi va
              brauzerga qaytarilmaydi. Ikkalasi ham ixtiyoriy — agent kalitsiz ham ishlaydi.
            </span>
          </p>

          <div className="mt-3 grid gap-3 md:grid-cols-2">
            {PROVIDERS.map((row) => {
              const inputId = `${baseId}-${row.target}`
              const status = settings?.[row.statusKey]
              const draft = drafts[row.field]
              const rowBusy = busy === row.target
              const rowNotice = notice?.target === row.target ? notice : null
              return (
                <div key={row.target} className="rounded-lg border border-border bg-card/70 p-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label htmlFor={inputId} className="text-[13px] font-medium">
                      {row.title}
                    </label>
                    {status ? <StatusChip status={status} /> : null}
                  </div>
                  <p className="mt-1 text-[11px] leading-relaxed text-muted-foreground">{row.hint}</p>

                  <div className="mt-2 flex gap-1.5">
                    <input
                      id={inputId}
                      type="password"
                      value={draft}
                      onChange={(event) => setDrafts((prev) => ({ ...prev, [row.field]: event.target.value }))}
                      placeholder={status?.configured ? 'Yangi kalit (almashtirish uchun)' : row.envName}
                      autoComplete="off"
                      spellCheck={false}
                      className="h-9 min-w-0 flex-1 rounded-lg border border-input bg-background px-2.5 font-mono text-[12px] text-foreground placeholder:text-muted-foreground/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    />
                    <button
                      type="button"
                      disabled={rowBusy || draft.trim().length < 8}
                      onClick={() => save(row, draft.trim())}
                      className="h-9 rounded-lg bg-primary px-3 text-[12px] font-semibold text-primary-foreground transition-colors hover:bg-primary/90 disabled:opacity-40"
                    >
                      Saqlash
                    </button>
                  </div>

                  <div className="mt-2 flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={rowBusy || !status?.configured}
                      onClick={() => check(row)}
                      className="inline-flex h-7 items-center gap-1.5 rounded-md border border-border px-2 font-mono text-[10px] text-secondary-foreground transition-colors hover:border-primary/40 disabled:opacity-40"
                    >
                      {rowBusy ? <Loader2 className="size-3 animate-spin" /> : <ShieldCheck className="size-3" />}
                      Tekshirish
                    </button>
                    {status?.source === 'studio' && (
                      <button
                        type="button"
                        disabled={rowBusy}
                        onClick={() => save(row, null)}
                        className="inline-flex h-7 items-center gap-1.5 rounded-md border border-border px-2 font-mono text-[10px] text-muted-foreground transition-colors hover:border-destructive/50 hover:text-destructive disabled:opacity-40"
                      >
                        <Trash2 className="size-3" />
                        O‘chirish
                      </button>
                    )}
                    <a
                      href={row.link.href}
                      target="_blank"
                      rel="noreferrer"
                      className="ml-auto font-mono text-[10px] text-primary underline-offset-2 hover:underline"
                    >
                      {row.link.label} ↗
                    </a>
                  </div>

                  {rowNotice && (
                    <p
                      role="status"
                      className={cn(
                        'mt-2 rounded-md border px-2 py-1.5 text-[11px] leading-relaxed',
                        rowNotice.ok
                          ? 'border-primary/40 bg-primary/8 text-primary'
                          : 'border-destructive/45 bg-destructive/10 text-destructive',
                      )}
                    >
                      {rowNotice.text}
                    </p>
                  )}
                </div>
              )
            })}
          </div>
        </div>
      )}
    </div>
  )
}
