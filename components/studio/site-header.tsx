'use client'

import { Clapperboard } from 'lucide-react'
import { cn } from '@/lib/utils'

interface SiteHeaderProps {
  engine: { version: string; libass: boolean; libx264: boolean }
}

const PHASES: { n: number; label: string; state?: 'done' | 'active' }[] = [
  { n: 1, label: 'Dvigatel', state: 'done' },
  { n: 2, label: 'Agent', state: 'active' },
  { n: 3, label: 'Studiya' },
  { n: 4, label: 'Uslub' },
  { n: 5, label: 'Nashr' },
]

export function SiteHeader({ engine }: SiteHeaderProps) {
  return (
    <header className="sticky top-0 z-30 border-b border-border/80 bg-background/85 backdrop-blur">
      <div className="mx-auto flex h-14 w-full max-w-6xl items-center gap-3 px-4 md:px-6">
        <div className="flex items-center gap-2.5">
          <span className="flex size-7 items-center justify-center rounded-lg bg-primary text-primary-foreground">
            <Clapperboard className="size-4" />
          </span>
          <span className="font-mono text-[13px] font-medium tracking-[0.14em]">VIDEO AGENT</span>
        </div>

        <span className="hidden h-5 w-px bg-border sm:block" aria-hidden />

        <ol className="hidden items-center gap-0.5 sm:flex" aria-label="Bosqichlar">
          {PHASES.map((phase) => (
            <li
              key={phase.n}
              aria-current={phase.state === 'active' ? 'step' : undefined}
              className={cn(
                'flex items-center gap-1.5 rounded-md px-1.5 py-1 font-mono text-[11px]',
                phase.state === 'active' ? 'bg-primary/12 text-primary' : phase.state === 'done' ? 'text-primary/75' : 'text-muted-foreground/65',
              )}
            >
              <span
                className={cn(
                  'flex size-4 items-center justify-center rounded-[4px] text-[9px] font-medium',
                  phase.state === 'active'
                    ? 'bg-primary text-primary-foreground'
                    : phase.state === 'done'
                      ? 'bg-primary/25 text-primary'
                      : 'bg-secondary text-muted-foreground',
                )}
              >
                {phase.n}
              </span>
              <span className={cn(!phase.state && 'hidden md:inline')}>{phase.label}</span>
            </li>
          ))}
        </ol>

        <div className="ml-auto flex items-center gap-2">
          <span className="hidden items-center gap-1.5 rounded-md border border-border px-2 py-1 font-mono text-[10px] text-muted-foreground sm:flex">
            <span className="size-1.5 rounded-full bg-primary" aria-hidden />
            FFmpeg {engine.version}
            {engine.libx264 ? ' · libx264' : ''}
            {engine.libass ? ' · libass' : ''}
          </span>
        </div>
      </div>
    </header>
  )
}
