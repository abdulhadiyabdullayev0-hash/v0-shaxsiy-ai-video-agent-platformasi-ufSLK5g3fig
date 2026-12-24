import { createReadStream, statSync } from 'node:fs'
import { Readable } from 'node:stream'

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

export interface ServeFileOptions {
  cacheControl?: string
  downloadName?: string | null
  ranges?: boolean
}

/** Streams a local file with HTTP Range support (video seeking needs 206 responses). */
export function serveFile(request: Request, filePath: string, type: string, options: ServeFileOptions = {}): Response {
  const size = statSync(filePath).size
  const headers: Record<string, string> = {
    'Content-Type': type,
    'Cache-Control': options.cacheControl ?? 'private, max-age=3600',
    'Accept-Ranges': 'bytes',
  }
  if (options.downloadName) headers['Content-Disposition'] = `attachment; filename="${options.downloadName}"`

  const rangeHeader = options.ranges === false ? null : request.headers.get('range')
  if (rangeHeader) {
    const range = parseRange(rangeHeader, size)
    if (!range) {
      return new Response(null, { status: 416, headers: { 'Content-Range': `bytes */${size}` } })
    }
    const stream = createReadStream(filePath, { start: range.start, end: range.end })
    return new Response(Readable.toWeb(stream) as ReadableStream, {
      status: 206,
      headers: {
        ...headers,
        'Content-Range': `bytes ${range.start}-${range.end}/${size}`,
        'Content-Length': String(range.end - range.start + 1),
      },
    })
  }

  const stream = createReadStream(filePath)
  return new Response(Readable.toWeb(stream) as ReadableStream, {
    status: 200,
    headers: { ...headers, 'Content-Length': String(size) },
  })
}
