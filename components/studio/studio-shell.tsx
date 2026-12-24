'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { AgentPanel } from '@/components/agent/agent-panel'
import type { AgentRun } from '@/lib/agent/types'
import { buildDemoSpec, variantOptions, type DemoLayerFlags } from '@/lib/video/demo-spec'
import { applyLayerFlags } from '@/lib/video/layers'
import { ASPECTS } from '@/lib/video/presets'
import { computeTimeline } from '@/lib/video/timeline'
import type { AspectId, PlatformId, QualityId, RenderSpec } from '@/lib/video/types'
import { JobConsole } from './job-console'
import { PreviewPanel } from './preview-panel'
import { RenderControls } from './render-controls'
import { SiteHeader } from './site-header'
import { Storyboard } from './storyboard'
import { isJobActive, useRenderJob } from './use-render-job'
import { VariantRow } from './variant-row'

interface StudioShellProps {
  engine: { version: string; libass: boolean; libx264: boolean }
}

export function StudioShell({ engine }: StudioShellProps) {
  const [flags, setFlags] = useState<DemoLayerFlags>({ captions: true, karaoke: true, motion: true, music: true })
  const [platform, setPlatform] = useState<PlatformId>('tiktok')
  const [aspect, setAspect] = useState<AspectId>('9:16')
  const [quality, setQuality] = useState<QualityId>('standard')
  const [agentSpec, setAgentSpec] = useState<RenderSpec | null>(null)
  const [jobs, setJobs] = useState<Partial<Record<AspectId, string>>>({})
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [currentTime, setCurrentTime] = useState(0)
  const [renderedSignature, setRenderedSignature] = useState<string | null>(null)
  const videoRef = useRef<HTMLVideoElement | null>(null)
  const previewRef = useRef<HTMLDivElement | null>(null)

  const demoSpec = useMemo(() => buildDemoSpec({ ...flags, platform }), [flags, platform])
  const spec = useMemo<RenderSpec>(
    () => (agentSpec ? applyLayerFlags({ ...agentSpec, platform }, flags) : demoSpec),
    [agentSpec, demoSpec, flags, platform],
  )
  const timeline = useMemo(() => computeTimeline(spec), [spec])
  const signature = useMemo(() => JSON.stringify({ spec, aspect, quality }), [spec, aspect, quality])

  const mainJobId = jobs[aspect] ?? null
  const { job: mainJob } = useRenderJob(mainJobId)
  const busy = submitting || isJobActive(mainJob?.status)

  const startJob = useCallback(
    async (target: AspectId, nextQuality: QualityId) => {
      const response = await fetch('/api/render', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          spec,
          options: variantOptions(target, nextQuality),
        }),
      })
      const data = (await response.json()) as { id?: string; error?: string }
      if (!response.ok || !data.id) throw new Error(data.error ?? 'Render boshlanmadi')
      return data.id
    },
    [spec],
  )

  const handleRender = useCallback(async () => {
    if (busy) return
    setSubmitting(true)
    setError(null)
    setCurrentTime(0)
    try {
      const id = await startJob(aspect, quality)
      setJobs((prev) => ({ ...prev, [aspect]: id }))
      setRenderedSignature(signature)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Kutilmagan xato')
    } finally {
      setSubmitting(false)
    }
  }, [aspect, busy, quality, signature, startJob])

  const handleVariant = useCallback(
    async (target: AspectId) => {
      setError(null)
      try {
        const id = await startJob(target, 'draft')
        setJobs((prev) => ({ ...prev, [target]: id }))
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Kutilmagan xato')
      }
    },
    [startJob],
  )

  const handleAgentComplete = useCallback(
    (run: AgentRun) => {
      if (!run.spec) return
      const nextSpec = run.spec
      const nextQuality = run.options.quality
      setAgentSpec(nextSpec)
      setAspect(nextSpec.aspect)
      setPlatform(nextSpec.platform)
      setQuality(nextQuality)
      setCurrentTime(0)
      setError(null)
      if (run.renderJobId) setJobs((prev) => ({ ...prev, [nextSpec.aspect]: run.renderJobId as string }))
      setRenderedSignature(
        JSON.stringify({ spec: applyLayerFlags({ ...nextSpec, platform: nextSpec.platform }, flags), aspect: nextSpec.aspect, quality: nextQuality }),
      )
    },
    [flags],
  )

  const handleSeek = useCallback((time: number) => {
    const video = videoRef.current
    if (!video) return
    video.currentTime = time
    setCurrentTime(time)
    void video.play().catch(() => {})
  }, [])

  const handleFlag = useCallback((key: keyof DemoLayerFlags, value: boolean) => {
    setFlags((prev) => ({ ...prev, [key]: value }))
  }, [])

  const canSeek = mainJob?.status === 'done'
  const dirty = renderedSignature !== null && renderedSignature !== signature
  const dims = ASPECTS[aspect]

  useEffect(() => {
    if (mainJob?.status !== 'done') return
    if (typeof window === 'undefined' || !window.matchMedia('(max-width: 1023px)').matches) return
    previewRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }, [mainJob?.status, mainJob?.id])

  return (
    <div className="min-h-screen bg-background text-foreground">
      <SiteHeader engine={engine} />

      <main className="mx-auto w-full max-w-6xl px-4 pb-14 pt-6 md:px-6 md:pt-8">
        <section className="rise max-w-3xl">
          <p className="font-mono text-[11px] uppercase tracking-[0.18em] text-primary">2-bosqich · Agent + dvigatel</p>
          <h1 className="mt-2 text-balance text-3xl font-semibold tracking-tight md:text-[38px] md:leading-[1.08]">
            G‘oyadan tayyor videogacha — hammasi shu studiyada, $0 xarajat bilan
          </h1>
          <p className="mt-3 max-w-2xl text-pretty text-[14px] leading-relaxed text-muted-foreground">
            Agent ssenariy yozadi, ovoz beradi, kadrlarni chizadi va FFmpeg dvigateliga tayyor retsept uzatadi. Gemini bepul
            tier, Edge TTS, Pollinations va Hugging Face Spaces — barchasi kalitsiz yoki bepul kalit bilan ishlaydi.
          </p>
          <p className="mt-3 font-mono text-[11px] text-muted-foreground">
            {dims.width}×{dims.height} · 30 fps · H.264 High · AAC 48 kHz · −14 LUFS
          </p>
        </section>

        <AgentPanel aspect={aspect} platform={platform} quality={quality} onComplete={handleAgentComplete} />

        <div className="mt-9 flex items-center gap-3">
          <span className="font-mono text-[11px] uppercase tracking-[0.18em] text-primary">Dvigatel · 1-bosqich</span>
          <span className="h-px flex-1 bg-border" aria-hidden />
          <span className="font-mono text-[10px] text-muted-foreground">retsept → MP4</span>
        </div>
        <p className="mt-2 max-w-2xl text-[13px] leading-relaxed text-muted-foreground">
          Agent tayyorlagan retsept shu yerda ochiladi: har bir sahna, subtitr va qatlamni ko‘rib, formatni almashtirib qayta
          render qilish mumkin. Agent ishlamaguncha demo retsepti ko‘rinadi.
        </p>

        <div className="mt-4 grid gap-5 lg:grid-cols-[minmax(0,1fr)_348px] lg:items-start">
          <div className="flex min-w-0 flex-col gap-5">
            <Storyboard spec={spec} timeline={timeline} currentTime={currentTime} canSeek={canSeek} onSeek={handleSeek} />
            <RenderControls
              aspect={aspect}
              onAspect={setAspect}
              quality={quality}
              onQuality={setQuality}
              platform={platform}
              onPlatform={setPlatform}
              flags={flags}
              onFlag={handleFlag}
              onSubmit={handleRender}
              busy={busy}
              progress={mainJob?.progress}
              dirty={dirty}
              error={error}
            />
            <JobConsole job={mainJob ?? null} />
          </div>

          <div ref={previewRef} className="flex min-w-0 flex-col gap-5">
            <PreviewPanel
              aspect={aspect}
              spec={spec}
              job={mainJob ?? null}
              videoRef={videoRef}
              onTime={setCurrentTime}
            />
            <VariantRow mainAspect={aspect} jobs={jobs} onStart={handleVariant} />
          </div>
        </div>
      </main>
    </div>
  )
}
