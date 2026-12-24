'use client'

import { Check, Loader2, X } from 'lucide-react'
import { useEffect, useState } from 'react'
import type { AgentRun, AgentStep, AgentStepStatus } from '@/lib/agent/types'
import { cn } from '@/lib/utils'

const NODE_STYLE: Record<AgentStepStatus, string> = {
  pending: 'border-border bg-secondary text-muted-foreground',
  active: 'border-signal bg-signal/15 text-signal',
  done: 'border-primary bg-primary text-primary-foreground',
  error: 'border-destructive bg-destructive/15 text-destructive',
  skipped: 'border-border bg-secondary/50 text-muted-foreground',
}

const DETAIL_STYLE: Record<AgentStepStatus, string> = {
  pending: 'text-muted-foreground/70',
  active: 'text-signal',
  done: 'text-secondary-foreground',
  error: 'text-destructive',
  skipped: 'text-muted-foreground/70',
}

const RUN_STATUS: Record<AgentRun['status'], { label: string; className: string }> = {
  queued: { label: 'Navbatda', className: 'border-border text-muted-foreground' },
  running: { label: 'Ishlamoqda', className: 'border-signal/55 bg-signal/10 text-signal' },
  done: { label: 'Tayyor', className: 'border-primary/55 bg-primary/10 text-primary' },
  error: { label: 'Xato', className: 'border-destructive/55 bg-destructive/10 text-destructive' },
}

function StepNode({ status, index }: { status: AgentStepStatus; index: number }) {
  return (
    <span
      className={cn(
        'flex size-6 shrink-0 items-center justify-center rounded-full border font-mono text-[10px] font-medium transition-colors',
        NODE_STYLE[status],
      )}
      aria-hidden
    >
      {status === 'done' ? (
        <Check className="size-3.5" strokeWidth={3} />
      ) : status === 'active' ? (
        <Loader2 className="size-3.5 animate-spin" />
      ) : status === 'error' ? (
        <X className="size-3.5" strokeWidth={3} />
      ) : (
        index + 1
      )}
    </span>
  )
}

function Connector({ from, to }: { from: AgentStep; to: AgentStep }) {
  const fill = from.status === 'done' ? '100%' : from.status === 'active' ? '50%' : '0%'
  return (
    <span className="mt-3 h-px min-w-1 flex-1 overflow-hidden rounded-full bg-border" aria-hidden>
      <span
        className={cn('block h-full transition-[width] duration-500 ease-out', to.status === 'error' ? 'bg-destructive' : from.status === 'active' ? 'bg-signal' : 'bg-primary')}
        style={{ width: fill }}
      />
    </span>
  )
}

function formatElapsed(seconds: number): string {
  if (seconds < 60) return `${seconds.toFixed(0)} s`
  return `${Math.floor(seconds / 60)} daq ${Math.round(seconds % 60)} s`
}

export function PipelineSteps({ run }: { run: AgentRun }) {
  const [now, setNow] = useState(() => Date.now())
  const active = run.status === 'queued' || run.status === 'running'

  useEffect(() => {
    if (!active) return
    const timer = window.setInterval(() => setNow(Date.now()), 1000)
    return () => window.clearInterval(timer)
  }, [active])

  const elapsed = run.startedAt ? Math.max(0, ((run.finishedAt ?? (active ? now : run.startedAt)) - run.startedAt) / 1000) : 0
  const meta = RUN_STATUS[run.status]
  const log = run.log.slice(-5)

  return (
    <section aria-labelledby="pipeline-title" className="mt-5 rounded-xl border border-border bg-secondary/20 p-3 md:p-4">
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1.5">
        <h3 id="pipeline-title" className="font-mono text-[11px] uppercase tracking-[0.16em] text-muted-foreground">
          Ishlab chiqarish lentasi
        </h3>
        <div className="flex items-center gap-2">
          <span className="font-mono text-[10px] tabular-nums text-muted-foreground">{formatElapsed(elapsed)}</span>
          <span className={cn('rounded-md border px-1.5 py-0.5 font-mono text-[10px] uppercase tracking-wide', meta.className)}>
            {meta.label}
          </span>
        </div>
      </div>

      <ol className="mt-3 grid grid-cols-5 gap-1.5 sm:gap-2.5">
        {run.steps.map((step, index) => (
          <li key={step.key} className="min-w-0">
            <div className="flex items-center">
              <StepNode status={step.status} index={index} />
              {index < run.steps.length - 1 && <Connector from={step} to={run.steps[index + 1]} />}
            </div>
            <p
              className={cn(
                'mt-1.5 truncate font-mono text-[10px] uppercase tracking-[0.12em]',
                step.status === 'active' ? 'text-signal' : step.status === 'done' ? 'text-foreground' : step.status === 'error' ? 'text-destructive' : 'text-muted-foreground',
              )}
            >
              {step.label}
            </p>
            <p className={cn('mt-0.5 line-clamp-2 text-[10px] leading-snug sm:text-[11px]', DETAIL_STYLE[step.status])} title={step.detail || undefined}>
              {step.detail || '—'}
            </p>
          </li>
        ))}
      </ol>

      {run.error && (
        <div role="alert" className="mt-3 flex items-start gap-2 rounded-lg border border-destructive/45 bg-destructive/10 p-2.5 text-[12px] leading-relaxed text-destructive">
          <X className="mt-0.5 size-3.5 shrink-0" />
          <span className="break-words">{run.error}</span>
        </div>
      )}

      {log.length > 0 && (
        <ol className="mt-3 space-y-0.5 border-t border-border/70 pt-2.5 font-mono text-[10px] leading-relaxed">
          {log.map((entry, index) => (
            <li key={`${entry.t}-${index}`} className={cn('flex gap-2', index === log.length - 1 ? 'text-secondary-foreground' : 'text-muted-foreground')}>
              <span className="w-9 shrink-0 text-right tabular-nums text-muted-foreground/65">+{(entry.t / 1000).toFixed(1)}s</span>
              <span className="min-w-0 break-words">{entry.text}</span>
            </li>
          ))}
        </ol>
      )}
    </section>
  )
}
