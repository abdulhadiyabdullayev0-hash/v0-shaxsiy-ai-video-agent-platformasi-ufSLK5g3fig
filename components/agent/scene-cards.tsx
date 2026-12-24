'use client'

import { Loader2 } from 'lucide-react'
import type { AgentRun } from '@/lib/agent/types'
import { toBrowserSrc } from '@/lib/video/media-url'
import { cn } from '@/lib/utils'

const SOURCE_LABEL: Record<NonNullable<AgentRun['scenes'][number]['mediaSource']>, string> = {
  'hf-wan': 'WAN KLP',
  'hf-ltx': 'LTX KLP',
  pollinations: 'KEN BURNS',
}

function SkeletonCard() {
  return (
    <li className="overflow-hidden rounded-xl border border-border bg-card">
      <div className="flex aspect-[3/4] w-full items-center justify-center bg-stage">
        <Loader2 className="size-4 animate-spin text-muted-foreground/50" />
      </div>
      <div className="space-y-1.5 p-2.5">
        <div className="h-2 w-1/2 rounded bg-secondary" />
        <div className="h-2 w-full rounded bg-secondary/70" />
        <div className="h-2 w-4/5 rounded bg-secondary/50" />
      </div>
    </li>
  )
}

export function SceneCards({ run }: { run: AgentRun }) {
  const scenes = run.scenes
  const scriptPending = run.steps.find((step) => step.key === 'script')?.status !== 'done' && scenes.length === 0
  const scriptFailed = run.status === 'error' && run.steps.find((step) => step.key === 'script')?.status === 'error'

  if (scriptFailed && !scenes.length) return null

  return (
    <section aria-labelledby="scenes-title" className="mt-5">
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <h3 id="scenes-title" className="font-mono text-[11px] uppercase tracking-[0.16em] text-muted-foreground">
          Ssenariy va kadrlar
        </h3>
        <p className="font-mono text-[10px] text-muted-foreground">
          {run.title ? `“${run.title}”` : 'rejissyor yozmoqda…'}
          {run.scriptProvider ? ` · ${run.scriptProvider === 'gemini' ? 'Gemini' : 'Pollinations'}` : ''}
        </p>
      </div>

      <ol className="mt-2.5 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
        {scriptPending && Array.from({ length: 4 }, (_, i) => <SkeletonCard key={i} />)}

        {scenes.map((scene) => (
          <li key={scene.index} className="flex flex-col overflow-hidden rounded-xl border border-border bg-card">
            <div className="relative aspect-[3/4] w-full overflow-hidden bg-stage">
              {scene.image ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={toBrowserSrc(scene.image)}
                  alt={`${scene.index + 1}-sahna: ${scene.label}`}
                  loading="lazy"
                  className="size-full object-cover"
                />
              ) : (
                <div className="flex size-full items-center justify-center">
                  <Loader2 className="size-4 animate-spin text-muted-foreground/50" />
                </div>
              )}
              <span className="absolute left-1.5 top-1.5 rounded-md bg-stage/80 px-1.5 py-0.5 font-mono text-[10px] text-foreground backdrop-blur-sm">
                {String(scene.index + 1).padStart(2, '0')} · {scene.label}
              </span>
              {scene.mediaSource && (
                <span
                  className={cn(
                    'absolute right-1.5 top-1.5 rounded-md border bg-stage/85 px-1.5 py-0.5 font-mono text-[9px] tracking-wide backdrop-blur-sm',
                    scene.video ? 'border-signal/55 text-signal' : 'border-border text-muted-foreground',
                  )}
                >
                  {SOURCE_LABEL[scene.mediaSource]}
                </span>
              )}
            </div>

            <div className="flex flex-1 flex-col p-2.5">
              <div className="flex items-center justify-between gap-2 font-mono text-[10px] text-muted-foreground">
                <span>{scene.voiceDuration ? `ovoz ${scene.voiceDuration.toFixed(1)} s` : 'ovoz kutilmoqda'}</span>
                <span className="tabular-nums">{scene.duration.toFixed(1)} s</span>
              </div>
              <p className="mt-1.5 text-[12px] leading-relaxed text-foreground/90">{scene.narration}</p>
              <p className="mt-1.5 line-clamp-2 font-mono text-[10px] leading-relaxed text-muted-foreground" title={scene.visualPrompt}>
                {scene.visualPrompt}
              </p>
              {scene.note && <p className="mt-1.5 font-mono text-[10px] text-signal">{scene.note}</p>}
            </div>
          </li>
        ))}
      </ol>
    </section>
  )
}
