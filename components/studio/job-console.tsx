'use client'

import { OctagonAlert, Terminal } from 'lucide-react'
import type { JobStatus, RenderJob } from '@/lib/video/types'
import { cn } from '@/lib/utils'

const STATUS_META: Record<JobStatus, { label: string; className: string }> = {
  queued: { label: 'Navbatda', className: 'border-border text-muted-foreground' },
  preparing: { label: 'Tayyorlanmoqda', className: 'border-primary/40 text-primary' },
  rendering: { label: 'Kodlanmoqda', className: 'border-primary/40 text-primary' },
  finalizing: { label: 'Yakunlanmoqda', className: 'border-primary/40 text-primary' },
  done: { label: 'Tayyor', className: 'border-primary/50 bg-primary/10 text-primary' },
  error: { label: 'Xato', className: 'border-destructive/50 bg-destructive/10 text-destructive' },
}

export function JobConsole({ job }: { job: RenderJob | null }) {
  return (
    <section
      aria-labelledby="console-title"
      className="rise rounded-2xl border border-border bg-card p-4 md:p-5"
      style={{ animationDelay: '180ms' }}
    >
      <div className="flex items-center justify-between gap-3">
        <h2 id="console-title" className="flex items-center gap-2 text-[15px] font-semibold tracking-tight">
          <Terminal className="size-4 text-muted-foreground" />
          Jarayon
        </h2>
        {job && (
          <span className="truncate font-mono text-[10px] text-muted-foreground" title={job.id}>
            {job.id}
          </span>
        )}
      </div>

      {!job ? (
        <p className="mt-3 text-[13px] leading-relaxed text-muted-foreground">
          Hali render yo‘q. Formatni tanlab, “Renderni boshlash”ni bosing — FFmpeg qadamlari shu yerda jonli chiqadi.
        </p>
      ) : (
        <div className="mt-3 space-y-3">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
            <span className={cn('rounded-md border px-1.5 py-0.5 font-mono text-[10px] uppercase tracking-wide', STATUS_META[job.status].className)}>
              {STATUS_META[job.status].label}
            </span>
            <span className="font-mono text-2xl leading-none tabular-nums" aria-live="polite">
              {Math.round(job.status === 'done' ? 100 : job.progress)}
              <span className="text-sm text-muted-foreground">%</span>
            </span>
            <span className="text-[13px] text-secondary-foreground">{job.stage}</span>
            {typeof job.speed === 'number' && job.status === 'rendering' && (
              <span className="ml-auto font-mono text-[11px] text-muted-foreground">{job.speed.toFixed(2)}x tezlik</span>
            )}
          </div>

          <div
            className="h-2 overflow-hidden rounded-full bg-secondary"
            role="progressbar"
            aria-label="Render jarayoni"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={Math.round(job.status === 'done' ? 100 : job.progress)}
          >
            <div
              className={cn(
                'h-full rounded-full transition-[width] duration-300 ease-out',
                job.status === 'error' ? 'bg-destructive' : job.status === 'done' ? 'bg-primary' : 'bg-primary/85',
              )}
              style={{ width: `${Math.max(2, job.status === 'done' ? 100 : job.progress)}%` }}
            />
          </div>

          {job.status === 'error' && job.error && (
            <div className="flex items-start gap-2 rounded-xl border border-destructive/40 bg-destructive/10 p-3 text-[12px] leading-relaxed text-destructive">
              <OctagonAlert className="mt-0.5 size-4 shrink-0" />
              <span className="break-words">{job.error}</span>
            </div>
          )}

          <ol className="space-y-1 font-mono text-[11px] leading-relaxed">
            {job.log.map((entry, index) => (
              <li key={`${entry.t}-${index}`} className={cn('flex gap-2', index === job.log.length - 1 ? 'text-foreground' : 'text-muted-foreground')}>
                <span className="w-10 shrink-0 text-right tabular-nums text-muted-foreground/70">
                  +{(entry.t / 1000).toFixed(1)}s
                </span>
                <span className="min-w-0 break-words">{entry.text}</span>
              </li>
            ))}
          </ol>
        </div>
      )}
    </section>
  )
}
