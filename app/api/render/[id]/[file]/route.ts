import { createReadStream, existsSync, statSync } from 'node:fs'
import path from 'node:path'
import { Readable } from 'node:stream'
import { JOB_ID_PATTERN, jobDir } from '@/lib/video/assets'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const FILES: Record<string, { name: string; type: string }> = {
  video: { name: 'video.mp4', type: 'video/mp4' },
  poster: { name: 'poster.jpg', type: 'image/jpeg' },
  subtitles: { name: 'subs.ass', type: 'text/plain; charset=utf-8' },
  spec: { name: 'spec.json', type: 'application/json' },
}

function parseRange(header: string, size: number): { start: number; end: number } | null {
  const match = /^bytes=(\d*)-(\d*)$/.exec(header.trim())
  if (!match) return null
  const [, rawStart, rawEnd] = match
  let start = rawStart ? Number(rawStart) : NaN
  let end = rawEnd ? Number(rawEnd) : NaN
  if (Number.isNaN(start) && Number.isNaN(end)) return null
  if (Number.isNaN(start)) {
    start = Math.max(0, size - end)
    end = size - 1
  } else if (Number.isNaN(end) || end >= size) {
    end = size - 1
  }
  if (start > end || start >= size) return null
  return { start, end }
}

export async function GET(request: Request, context: { params: Promise<{ id: string; file: string }> }) {
  const { id, file } = await context.params
  if (!JOB_ID_PATTERN.test(id)) return new Response('Not found', { status: 404 })

  const entry = FILES[file]
  if (!entry) return new Response('Not found', { status: 404 })

  const filePath = path.join(jobDir(id), entry.name)
  if (!existsSync(filePath)) return new Response('Hali tayyor emas', { status: 404 })

  const size = statSync(filePath).size
  const download = new URL(request.url).searchParams.has('download')
  const baseHeaders: Record<string, string> = {
    'Content-Type': entry.type,
    'Cache-Control': 'no-store',
    'Accept-Ranges': 'bytes',
  }
  if (download) baseHeaders['Content-Disposition'] = `attachment; filename="video-${id}.mp4"`

  const rangeHeader = request.headers.get('range')
  if (rangeHeader && entry.type !== 'application/json') {
    const range = parseRange(rangeHeader, size)
    if (!range) {
      return new Response(null, { status: 416, headers: { 'Content-Range': `bytes */${size}` } })
    }
    const stream = createReadStream(filePath, { start: range.start, end: range.end })
    return new Response(Readable.toWeb(stream) as ReadableStream, {
      status: 206,
      headers: {
        ...baseHeaders,
        'Content-Range': `bytes ${range.start}-${range.end}/${size}`,
        'Content-Length': String(range.end - range.start + 1),
      },
    })
  }

  const stream = createReadStream(filePath)
  return new Response(Readable.toWeb(stream) as ReadableStream, {
    status: 200,
    headers: { ...baseHeaders, 'Content-Length': String(size) },
  })
}
