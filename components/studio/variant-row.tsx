'use client'

import { Download, Loader2, Check } from 'lucide-react'
import { formatBytes } from '@/lib/video/format'
import { ASPECTS, ASPECT_IDS } from '@/lib/video/presets'
import type { AspectId } from '@/lib/video/types'
import { cn } from '@/lib/utils'
import { isJobActive, useRenderJob } from './use-render-job'

interface VariantRowProps {
  mainAspect: AspectId
  jobs: Partial<Record<AspectId, string>>
  onStart: (aspect: AspectId) => void
}

export function VariantRow({ mainAspect, jobs, onStart }: VariantRowProps) {
  const others = ASPECT_IDS.filter((id) => id !== mainAspect)

  return (
    <section aria-labelledby="variants-title" className="rise rounded-2xl border border-border bg-card p-4" style={{ animationDelay: '150ms' }}>
      <div className="flex items-baseline justify-between gap-2">
        <h2 id="variants-title" className="text-[15px] font-semibold tracking-tight">
          Boshqa formatlar
        </h2>
        <span className="font-mono text-[10px] text-muted-foreground">qoralama sifatida</span>
      </div>
      <p className="mt-0.5 text-[11px] leading-relaxed text-muted-foreground">
        Xuddi shu retseptdan: 4:5 kesiladi, 1:1 va 16:9 da kadr xiralashtirilgan fon ustida qoladi.
      </p>

      <div className="mt-3 grid grid-cols-3 gap-2">
        {others.map((id) => (
          <VariantTile key={id} aspect={id} jobId={jobs[id]} onStart={onStart} />
        ))}
      </div>
    </section>
  )
}

function VariantTile({
  aspect,
  jobId,
  onStart,
}: {
  aspect: AspectId
  jobId: string | undefined
  onStart: (aspect: AspectId) => void
}) {
  const { job } = useRenderJob(jobId)
  const preset = ASPECTS[aspect]
  const active = job ? isJobActive(job.status) : false
  const done = job?.status === 'done' && job.output
  const failed = job?.status === 'error'

  return (
    <div
      className={cn(
        'relative rounded-xl border p-2.5 transition-colors',
        done ? 'border-primary/40 bg-primary/8' : 'border-border bg-secondary/30',
      )}
    >
      <button
        type="button"
        disabled={active}
        onClick={() => onStart(aspect)}
        className="block w-full text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        aria-label={done ? `${preset.label} formatni qayta tayyorlash` : `${preset.label} formatda tayyorlash`}
      >
        <span className="flex items-center justify-between gap-1">
          <span className="text-[13px] font-semibold">{preset.label}</span>
          {done ? (
            <Check className="size-3.5 text-primary" />
          ) : active ? (
            <Loader2 className="size-3.5 animate-spin text-primary" />
          ) : null}
        </span>
        <span className="mt-0.5 block font-mono text-[9px] text-muted-foreground">
          {preset.width}×{preset.height}
        </span>
        <span className={cn('mt-1.5 block font-mono text-[10px]', done ? 'text-primary' : failed ? 'text-destructive' : 'text-muted-foreground')}>
          {done ? formatBytes(job.output!.sizeBytes) : active ? `${Math.round(job!.progress)}%` : failed ? 'xato · qayta' : 'tayyorlash'}
        </span>
      </button>

      {done && jobId && (
        <a
          href={`/api/render/${jobId}/video?download=1`}
          aria-label={`${preset.label} videoni yuklab olish`}
          className="absolute bottom-2 right-2 flex size-6 items-center justify-center rounded-md border border-border text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
        >
          <Download className="size-3" />
        </a>
      )}
    </div>
  )
}
