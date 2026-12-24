'use client'

import { PLATFORMS } from '@/lib/video/presets'
import type { PlatformId, SafeInsets } from '@/lib/video/types'

interface SafeZoneOverlayProps {
  width: number
  height: number
  safe: SafeInsets
  platform: PlatformId
}

/**
 * Draws the parts of the frame that the target platform covers with its own UI,
 * so a caption placed near an edge can be caught before publishing.
 */
export function SafeZoneOverlay({ width, height, safe, platform }: SafeZoneOverlayProps) {
  const top = (safe.top / height) * 100
  const bottom = (safe.bottom / height) * 100
  const left = (safe.left / width) * 100
  const right = (safe.right / width) * 100
  const label = PLATFORMS[platform].label

  return (
    <div className="pointer-events-none absolute inset-0" aria-hidden>
      {top > 0 && (
        <div className="absolute inset-x-0 top-0 border-b border-dashed border-signal/70 bg-signal/12" style={{ height: `${top}%` }}>
          {top >= 7 && (
            <span className="absolute left-1.5 top-1 font-mono text-[9px] uppercase tracking-wider text-signal">
              {label} UI
            </span>
          )}
        </div>
      )}
      {bottom > 0 && (
        <div
          className="absolute inset-x-0 bottom-0 flex items-start justify-center border-t border-dashed border-signal/70 bg-signal/12 pt-1"
          style={{ height: `${bottom}%` }}
        >
          {bottom >= 7 && (
            <span className="font-mono text-[9px] uppercase tracking-wider text-signal">tavsif · tugmalar</span>
          )}
        </div>
      )}
      {right > 0 && (
        <div className="absolute bottom-0 right-0 top-0 border-l border-dashed border-signal/50 bg-signal/8" style={{ width: `${right}%` }} />
      )}
      {left > 0 && (
        <div className="absolute bottom-0 left-0 top-0 border-r border-dashed border-signal/35 bg-signal/5" style={{ width: `${left}%` }} />
      )}
      <div
        className="absolute border border-dashed border-primary/60"
        style={{ top: `${top}%`, bottom: `${bottom}%`, left: `${left}%`, right: `${right}%` }}
      >
        <span className="absolute left-1.5 top-1.5 rounded bg-stage/75 px-1 py-0.5 font-mono text-[9px] uppercase tracking-wider text-primary">
          xavfsiz maydon
        </span>
      </div>
    </div>
  )
}
