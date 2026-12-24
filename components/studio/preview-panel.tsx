'use client'

import Image from 'next/image'
import { Download, Eye, EyeOff, FileJson, FileText, Loader2, Play, TriangleAlert } from 'lucide-react'
import { useState } from 'react'
import { formatBytes, formatRate, formatSeconds } from '@/lib/video/format'
import { toBrowserSrc } from '@/lib/video/media-url'
import { ASPECTS, PLATFORMS } from '@/lib/video/presets'
import type { AspectId, RenderJob, RenderSpec } from '@/lib/video/types'
import { cn } from '@/lib/utils'
import { SafeZoneOverlay } from './safe-zone-overlay'
import { isJobActive } from './use-render-job'

interface PreviewPanelProps {
  aspect: AspectId
  spec: RenderSpec
  job: RenderJob | null
  videoRef: React.RefObject<HTMLVideoElement | null>
  onTime: (time: number) => void
}

const MAX_WIDTH: Record<AspectId, string> = {
  '9:16': '17rem',
  '4:5': '18rem',
  '1:1': '20rem',
  '16:9': '100%',
}

export function PreviewPanel({ aspect, spec, job, videoRef, onTime }: PreviewPanelProps) {
  const [showSafe, setShowSafe] = useState(false)
  const output = job?.status === 'done' ? job.output : undefined
  const frameW = output?.width ?? ASPECTS[aspect].width
  const frameH = output?.height ?? ASPECTS[aspect].height
  const active = job ? isJobActive(job.status) : false
  const failed = job?.status === 'error'

  return (
    <section
      id="preview-panel"
      aria-labelledby="preview-title"
      className="rise scroll-mt-20 rounded-2xl border border-border bg-card p-4"
      style={{ animationDelay: '90ms' }}
    >
      <div className="flex items-baseline justify-between gap-2">
        <h2 id="preview-title" className="text-[15px] font-semibold tracking-tight">
          Preview
        </h2>
        <span className="font-mono text-[10px] text-muted-foreground">
          {frameW}×{frameH} · {output?.fps ?? spec.fps} fps
        </span>
      </div>

      <div className="mt-3">
        <div className="mx-auto w-full" style={{ maxWidth: MAX_WIDTH[aspect] }}>
          <div
            className="relative overflow-hidden rounded-[1.35rem] border border-border bg-stage"
            style={{ aspectRatio: `${frameW} / ${frameH}` }}
          >
            {output ? (
              <>
                <video
                  key={job?.id}
                  ref={videoRef}
                  src={`/api/render/${job?.id}/video?v=${job?.finishedAt ?? job?.id}`}
                  poster={`/api/render/${job?.id}/poster?v=${job?.finishedAt ?? job?.id}`}
                  controls
                  playsInline
                  preload="metadata"
                  onTimeUpdate={(event) => onTime(event.currentTarget.currentTime)}
                  onSeeked={(event) => onTime(event.currentTarget.currentTime)}
                  className="size-full bg-stage object-contain"
                />
                {showSafe && output && (
                  <SafeZoneOverlay width={output.width} height={output.height} safe={output.safe} platform={output.platform} />
                )}
              </>
            ) : (
              <div className="absolute inset-0">
                <Image
                  src={toBrowserSrc(spec.scenes[0].image)}
                  alt=""
                  fill
                  sizes="(max-width: 1024px) 60vw, 320px"
                  className="object-cover opacity-45"
                />
                <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-stage/55 p-5 text-center">
                  {active && job ? (
                    <>
                      <Loader2 className="size-5 animate-spin text-primary" />
                      <p className="font-mono text-xs text-foreground">
                        {Math.round(job.progress)}% · {job.stage}
                      </p>
                    </>
                  ) : failed ? (
                    <>
                      <TriangleAlert className="size-5 text-destructive" />
                      <p className="text-[13px] font-medium text-destructive">Render tugamadi</p>
                      <p className="max-w-[15rem] text-[11px] leading-relaxed text-muted-foreground">
                        Xato tafsiloti “Jarayon” panelida. Sozlamani o‘zgartirib qayta urinib ko‘ring.
                      </p>
                    </>
                  ) : (
                    <>
                      <Play className="size-5 text-muted-foreground" />
                      <p className="text-[13px] font-medium">Preview kutilmoqda</p>
                      <p className="max-w-[15rem] text-[11px] leading-relaxed text-muted-foreground">
                        “Renderni boshlash”ni bosing — tayyor video shu ramkada paydo bo‘ladi.
                      </p>
                    </>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>

        <div className="mt-2.5 flex items-center justify-between gap-2">
          <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-muted-foreground">
            {output ? PLATFORMS[output.platform].label : 'natija yo‘q'}
          </span>
          <button
            type="button"
            aria-pressed={showSafe}
            disabled={!output}
            onClick={() => setShowSafe((value) => !value)}
            className={cn(
              'flex items-center gap-1.5 rounded-lg border px-2 py-1 font-mono text-[10px] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-40',
              showSafe ? 'border-signal/60 bg-signal/12 text-signal' : 'border-border text-muted-foreground hover:text-foreground',
            )}
          >
            {showSafe ? <Eye className="size-3.5" /> : <EyeOff className="size-3.5" />}
            Xavfsiz hudud
          </button>
        </div>

        {output && job && (
          <>
            <dl className="mt-3 grid grid-cols-2 gap-x-3 gap-y-2.5 rounded-xl border border-border bg-secondary/25 p-3">
              <Meta label="Davomiylik" value={`${formatSeconds(output.duration)} · ${output.fps} fps`} />
              <Meta label="Hajm" value={formatBytes(output.sizeBytes)} />
              <Meta label="Bitrate" value={formatRate(output.bitrate)} />
              <Meta label="Kodek" value={`${output.videoCodec.toUpperCase()} / ${output.audioCodec.toUpperCase()}`} />
              <Meta label="Sifat" value={`crf ${output.crf} · ${output.preset}`} />
              <Meta label="Render vaqti" value={formatSeconds(output.renderMs / 1000, 1)} />
            </dl>

            <div className="mt-2.5 grid grid-cols-[1fr_auto_auto] gap-2">
              <a
                href={`/api/render/${job.id}/video?download=1`}
                className="flex h-10 items-center justify-center gap-2 rounded-xl bg-primary px-3 text-[13px] font-semibold text-primary-foreground transition-colors hover:bg-primary/90"
              >
                <Download className="size-4" />
                Yuklab olish
              </a>
              <a
                href={`/api/render/${job.id}/subtitles`}
                target="_blank"
                rel="noreferrer"
                aria-label="Subtitr faylini ochish (.ass)"
                title="Subtitr fayli (.ass)"
                className="flex size-10 items-center justify-center rounded-xl border border-border bg-secondary/40 text-secondary-foreground transition-colors hover:bg-secondary"
              >
                <FileText className="size-4" />
              </a>
              <a
                href={`/api/render/${job.id}/spec`}
                target="_blank"
                rel="noreferrer"
                aria-label="Retseptni ochish (spec.json)"
                title="Retsept (spec.json)"
                className="flex size-10 items-center justify-center rounded-xl border border-border bg-secondary/40 text-secondary-foreground transition-colors hover:bg-secondary"
              >
                <FileJson className="size-4" />
              </a>
            </div>
          </>
        )}
      </div>
    </section>
  )
}

function Meta({ label, value }: { label: string; value: string }) {
  return (
    <div className="min-w-0">
      <dt className="font-mono text-[9px] uppercase tracking-[0.12em] text-muted-foreground">{label}</dt>
      <dd className="mt-0.5 truncate font-mono text-[12px] tabular-nums">{value}</dd>
    </div>
  )
}
