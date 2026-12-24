'use client'

import { Check, Clapperboard, Loader2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import type { DemoLayerFlags } from '@/lib/video/demo-spec'
import { ASPECTS, ASPECT_IDS, PLATFORMS, PLATFORM_IDS, QUALITY, QUALITY_IDS } from '@/lib/video/presets'
import type { AspectId, PlatformId, QualityId } from '@/lib/video/types'
import { cn } from '@/lib/utils'

interface RenderControlsProps {
  aspect: AspectId
  onAspect: (aspect: AspectId) => void
  quality: QualityId
  onQuality: (quality: QualityId) => void
  platform: PlatformId
  onPlatform: (platform: PlatformId) => void
  flags: DemoLayerFlags
  onFlag: (key: keyof DemoLayerFlags, value: boolean) => void
  onSubmit: () => void
  busy: boolean
  progress?: number
  dirty: boolean
  error: string | null
}

const LAYERS: { key: keyof DemoLayerFlags; label: string; hint: string; dependsOn?: keyof DemoLayerFlags }[] = [
  { key: 'captions', label: 'Subtitrlar', hint: 'ASS fayl, xavfsiz hudud ichida' },
  { key: 'karaoke', label: 'Karaoke urg‘u', hint: 'Aytilayotgan so‘z signal rangida', dependsOn: 'captions' },
  { key: 'motion', label: 'Harakat', hint: 'Ken Burns: zoom va pan' },
  { key: 'music', label: 'Musiqa', hint: 'Fon treki, −14 LUFS ga normallashtiriladi' },
]

export function RenderControls({
  aspect,
  onAspect,
  quality,
  onQuality,
  platform,
  onPlatform,
  flags,
  onFlag,
  onSubmit,
  busy,
  progress,
  dirty,
  error,
}: RenderControlsProps) {
  return (
    <section aria-labelledby="controls-title" className="rise rounded-2xl border border-border bg-card p-4 md:p-5" style={{ animationDelay: '120ms' }}>
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <h2 id="controls-title" className="text-[15px] font-semibold tracking-tight">
          Render sozlamalari
        </h2>
        <span className={cn('font-mono text-[10px]', dirty ? 'text-signal' : 'text-muted-foreground')}>
          {dirty ? 'retsept o‘zgardi — qayta render' : 'retsept sinxron'}
        </span>
      </div>

      <div className="mt-4 space-y-4">
        <div>
          <p id="aspect-label" className="font-mono text-[10px] uppercase tracking-[0.16em] text-muted-foreground">
            Format
          </p>
          <div role="radiogroup" aria-labelledby="aspect-label" className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4">
            {ASPECT_IDS.map((id) => {
              const preset = ASPECTS[id]
              const active = id === aspect
              return (
                <button
                  key={id}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  onClick={() => onAspect(id)}
                  className={cn(
                    'rounded-xl border px-3 py-2 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                    active
                      ? 'border-primary bg-primary/12'
                      : 'border-border bg-secondary/35 hover:border-primary/35 hover:bg-secondary/65',
                  )}
                >
                  <span className="flex items-baseline justify-between gap-2">
                    <span className="text-sm font-semibold">{preset.label}</span>
                    <span className={cn('font-mono text-[10px]', active ? 'text-primary' : 'text-muted-foreground')}>
                      {preset.hint}
                    </span>
                  </span>
                  <span className="mt-0.5 block font-mono text-[10px] text-muted-foreground">
                    {preset.width}×{preset.height}
                  </span>
                </button>
              )
            })}
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <p id="quality-label" className="font-mono text-[10px] uppercase tracking-[0.16em] text-muted-foreground">
              Sifat
            </p>
            <div role="radiogroup" aria-labelledby="quality-label" className="mt-2 grid grid-cols-3 gap-2">
              {QUALITY_IDS.map((id) => {
                const preset = QUALITY[id]
                const active = id === quality
                return (
                  <button
                    key={id}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    onClick={() => onQuality(id)}
                    className={cn(
                      'rounded-xl border px-2.5 py-2 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                      active
                        ? 'border-primary bg-primary/12'
                        : 'border-border bg-secondary/35 hover:border-primary/35 hover:bg-secondary/65',
                    )}
                  >
                    <span className="block text-[13px] font-medium">{preset.label}</span>
                    <span className="mt-0.5 block font-mono text-[10px] text-muted-foreground">
                      {preset.preset} · {preset.crf}
                    </span>
                  </button>
                )
              })}
            </div>
          </div>

          <div>
            <p id="platform-label" className="font-mono text-[10px] uppercase tracking-[0.16em] text-muted-foreground">
              Nishon platforma
            </p>
            <div role="radiogroup" aria-labelledby="platform-label" className="mt-2 flex flex-wrap gap-1.5">
              {PLATFORM_IDS.map((id) => {
                const active = id === platform
                return (
                  <button
                    key={id}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    onClick={() => onPlatform(id)}
                    className={cn(
                      'rounded-lg border px-2.5 py-1.5 font-mono text-[11px] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                      active
                        ? 'border-signal/60 bg-signal/12 text-signal'
                        : 'border-border bg-secondary/35 text-secondary-foreground hover:border-signal/30',
                    )}
                  >
                    {PLATFORMS[id].label}
                  </button>
                )
              })}
            </div>
            <p className="mt-2 text-[11px] leading-snug text-muted-foreground">{PLATFORMS[platform].note}</p>
          </div>
        </div>

        <div>
          <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-muted-foreground">Qatlamlar</p>
          <div className="mt-2 grid gap-2 sm:grid-cols-2">
            {LAYERS.map((layer) => {
              const on = flags[layer.key]
              const locked = layer.dependsOn ? !flags[layer.dependsOn] : false
              return (
                <button
                  key={layer.key}
                  type="button"
                  aria-pressed={on}
                  disabled={locked}
                  onClick={() => onFlag(layer.key, !on)}
                  className={cn(
                    'flex items-start gap-2.5 rounded-xl border px-3 py-2.5 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-40',
                    on ? 'border-primary/45 bg-primary/8' : 'border-border bg-secondary/30 hover:bg-secondary/60',
                  )}
                >
                  <span
                    className={cn(
                      'mt-0.5 flex size-4 shrink-0 items-center justify-center rounded-[5px] border',
                      on ? 'border-primary bg-primary text-primary-foreground' : 'border-muted-foreground/50',
                    )}
                    aria-hidden
                  >
                    {on && <Check className="size-3" strokeWidth={3} />}
                  </span>
                  <span className="min-w-0">
                    <span className="block text-[13px] font-medium">{layer.label}</span>
                    <span className="mt-0.5 block text-[11px] leading-snug text-muted-foreground">{layer.hint}</span>
                  </span>
                </button>
              )
            })}
          </div>
        </div>

        <div className="pt-1">
          <Button
            type="button"
            onClick={onSubmit}
            disabled={busy}
            className="h-12 w-full rounded-xl text-[15px] font-semibold"
          >
            {busy ? <Loader2 className="size-4 animate-spin" /> : <Clapperboard className="size-4" />}
            {busy ? `Render ketmoqda…${typeof progress === 'number' ? ` ${Math.round(progress)}%` : ''}` : 'Renderni boshlash'}
          </Button>
          {error && (
            <p role="alert" className="mt-2 text-[12px] text-destructive">
              {error}
            </p>
          )}
          <p className="mt-2.5 text-[11px] leading-relaxed text-muted-foreground">
            Har bir render alohida papkada saqlanadi: <span className="font-mono">video.mp4</span>,{' '}
            <span className="font-mono">poster.jpg</span>, <span className="font-mono">subs.ass</span>,{' '}
            <span className="font-mono">spec.json</span>.
          </p>
        </div>
      </div>
    </section>
  )
}
