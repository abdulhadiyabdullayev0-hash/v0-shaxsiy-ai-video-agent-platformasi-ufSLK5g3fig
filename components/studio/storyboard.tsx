'use client'

import Image from 'next/image'
import type { KeyboardEvent, MouseEvent } from 'react'
import { formatClock } from '@/lib/video/format'
import { toBrowserSrc } from '@/lib/video/media-url'
import { MOTIONS, TRANSITION_LABELS } from '@/lib/video/presets'
import type { Timeline } from '@/lib/video/timeline'
import type { RenderSpec } from '@/lib/video/types'
import { cn } from '@/lib/utils'

interface StoryboardProps {
  spec: RenderSpec
  timeline: Timeline
  currentTime: number
  canSeek: boolean
  onSeek: (time: number) => void
}

export function Storyboard({ spec, timeline, currentTime, canSeek, onSeek }: StoryboardProps) {
  return (
    <section aria-labelledby="storyboard-title" className="rise rounded-2xl border border-border bg-card p-4 md:p-5" style={{ animationDelay: '60ms' }}>
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <div>
          <h2 id="storyboard-title" className="text-[15px] font-semibold tracking-tight">
            Ssenariy lentasi
          </h2>
          <p className="mt-0.5 text-[12px] text-muted-foreground">
            {spec.audio?.voice ? 'Agent retsepti' : 'Demo retsepti'}: “{spec.title}”
          </p>
        </div>
        <p className="font-mono text-[11px] text-muted-foreground">
          {timeline.total.toFixed(2)} s · {spec.scenes.length} sahna · {spec.captions.length} subtitr
        </p>
      </div>

      <div className="mt-4 grid grid-cols-3 gap-2.5 sm:gap-3">
        {spec.scenes.map((scene, index) => {
          const timing = timeline.scenes[index]
          return (
            <figure key={scene.id ?? index} className="relative overflow-hidden rounded-xl border border-border bg-stage">
              <div className="relative aspect-[9/16] w-full">
                <Image
                  src={toBrowserSrc(scene.image)}
                  alt={`${index + 1}-sahna${scene.label ? `: ${scene.label}` : ''}`}
                  fill
                  sizes="(max-width: 640px) 30vw, 220px"
                  className="object-cover"
                  priority={index === 0}
                />
                <div className="absolute inset-0 bg-gradient-to-t from-stage/95 via-stage/10 to-stage/55" />
              </div>

              <figcaption className="absolute inset-0 flex flex-col justify-between p-2">
                <div className="flex items-start justify-between gap-1">
                  <span className="rounded-md bg-stage/75 px-1.5 py-0.5 font-mono text-[10px] font-medium text-foreground backdrop-blur-sm">
                    {String(index + 1).padStart(2, '0')} · {scene.label ?? 'Sahna'}
                  </span>
                  {timing.transitionIn && (
                    <span className="hidden rounded-md border border-signal/40 bg-stage/75 px-1.5 py-0.5 font-mono text-[9px] text-signal backdrop-blur-sm sm:inline">
                      {TRANSITION_LABELS[timing.transitionIn.type]} {timing.transitionIn.duration.toFixed(2)}s
                    </span>
                  )}
                </div>
                <div className="flex items-end justify-between gap-1">
                  <span className="rounded-md bg-stage/75 px-1.5 py-0.5 font-mono text-[10px] text-foreground backdrop-blur-sm">
                    {scene.duration.toFixed(1)} s
                  </span>
                  <span className={cn('truncate font-mono text-[9px]', scene.video ? 'text-signal' : 'text-muted-foreground')}>
                    {scene.video ? 'AI klip' : MOTIONS[scene.motion ?? 'in'].label}
                  </span>
                </div>
              </figcaption>
            </figure>
          )
        })}
      </div>

      <TimelineTrack timeline={timeline} currentTime={currentTime} canSeek={canSeek} onSeek={onSeek} spec={spec} />
    </section>
  )
}

function TimelineTrack({
  timeline,
  currentTime,
  canSeek,
  onSeek,
  spec,
}: {
  timeline: Timeline
  currentTime: number
  canSeek: boolean
  onSeek: (time: number) => void
  spec: RenderSpec
}) {
  const total = timeline.total
  const pct = (time: number) => `${Math.min(100, Math.max(0, (time / total) * 100))}%`
  const ticks = Array.from({ length: Math.floor(total) + 1 }, (_, i) => i)
  const activeScene = timeline.scenes.find((s) => currentTime >= s.start && currentTime < s.end)?.index ?? -1

  const seekFromPointer = (event: MouseEvent<HTMLDivElement>) => {
    if (!canSeek) return
    const rect = event.currentTarget.getBoundingClientRect()
    const ratio = Math.min(1, Math.max(0, (event.clientX - rect.left) / rect.width))
    onSeek(ratio * total)
  }

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (!canSeek) return
    if (event.key === 'ArrowRight') {
      event.preventDefault()
      onSeek(Math.min(total, currentTime + 0.5))
    } else if (event.key === 'ArrowLeft') {
      event.preventDefault()
      onSeek(Math.max(0, currentTime - 0.5))
    }
  }

  return (
    <div className="mt-4">
      <div
        role={canSeek ? 'slider' : undefined}
        tabIndex={canSeek ? 0 : undefined}
        aria-label={canSeek ? 'Vaqt chizig‘i: videoni surish uchun bosing yoki strelkalardan foydalaning' : undefined}
        aria-valuemin={canSeek ? 0 : undefined}
        aria-valuemax={canSeek ? Number(total.toFixed(2)) : undefined}
        aria-valuenow={canSeek ? Number(currentTime.toFixed(2)) : undefined}
        onClick={seekFromPointer}
        onKeyDown={onKeyDown}
        className={cn(
          'relative h-[104px] overflow-hidden rounded-xl border border-border bg-secondary/35',
          canSeek && 'cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
        )}
      >
        <div className="absolute inset-x-2.5 top-2.5 h-9">
          {timeline.scenes.map((scene) => (
            <div
              key={scene.index}
              className={cn(
                'absolute top-0 flex h-full items-center overflow-hidden rounded-lg border px-2 transition-colors',
                scene.index === activeScene ? 'border-primary/70 bg-primary/15' : 'border-primary/25 bg-primary/8',
              )}
              style={{ left: pct(scene.start), width: `${((scene.end - scene.start) / total) * 100}%` }}
            >
              <span className="truncate font-mono text-[10px] text-foreground/90">
                {String(scene.index + 1).padStart(2, '0')} {spec.scenes[scene.index].label ?? ''}
              </span>
            </div>
          ))}
        </div>

        <div className="absolute inset-x-2.5 top-[58px] h-5">
          {spec.captions.map((cue, index) => (
            <div
              key={cue.id ?? index}
              title={cue.text}
              className={cn(
                'absolute top-0 h-full rounded-[4px]',
                cue.style === 'hook' ? 'bg-signal/85' : cue.style === 'label' ? 'bg-primary/50' : 'bg-foreground/30',
              )}
              style={{ left: pct(cue.start), width: `${((Math.min(cue.end, total) - cue.start) / total) * 100}%` }}
            />
          ))}
        </div>

        <div className="pointer-events-none absolute inset-x-3 bottom-1.5 h-4">
          {ticks.map((second) => (
            <div key={second} className="absolute bottom-0 flex -translate-x-1/2 flex-col items-center" style={{ left: pct(second) }}>
              <span className="h-1.5 w-px bg-border" />
              {second % 2 === 0 && (
                <span className="mt-0.5 font-mono text-[9px] leading-none text-muted-foreground">{second}s</span>
              )}
            </div>
          ))}
        </div>

        {canSeek && (
          <div className="pointer-events-none absolute bottom-5 top-1.5 w-px bg-signal" style={{ left: pct(currentTime) }}>
            <span className="absolute -left-[3px] -top-1 size-[7px] rounded-full bg-signal" />
          </div>
        )}
      </div>

      <div className="mt-2 flex flex-wrap items-center justify-between gap-x-4 gap-y-1 font-mono text-[10px] text-muted-foreground">
        <span className="flex items-center gap-3">
          <span className="flex items-center gap-1.5">
            <span className="size-2 rounded-[2px] bg-signal/85" /> hook
          </span>
          <span className="flex items-center gap-1.5">
            <span className="size-2 rounded-[2px] bg-foreground/40" /> subtitr
          </span>
          <span className="flex items-center gap-1.5">
            <span className="size-2 rounded-[2px] border border-primary/50 bg-primary/15" /> sahna
          </span>
        </span>
        <span className="tabular-nums">
          {formatClock(currentTime)} / {formatClock(total)}
        </span>
      </div>
    </div>
  )
}
