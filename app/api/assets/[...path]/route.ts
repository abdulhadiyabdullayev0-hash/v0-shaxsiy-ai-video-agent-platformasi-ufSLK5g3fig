import { existsSync, statSync } from 'node:fs'
import path from 'node:path'
import { DATA_DIR } from '@/lib/video/assets'
import { serveFile } from '@/lib/video/file-stream'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const ASSETS_ROOT = path.resolve(DATA_DIR, 'assets')

const MIME: Record<string, string> = {
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.mp4': 'video/mp4',
  '.webm': 'video/webm',
  '.mp3': 'audio/mpeg',
  '.m4a': 'audio/mp4',
  '.json': 'application/json; charset=utf-8',
}

const SEGMENT = /^[a-zA-Z0-9][a-zA-Z0-9._-]{0,80}$/

/** Serves agent-generated media (scene frames, clips, voice) straight from .data/assets. */
export async function GET(request: Request, context: { params: Promise<{ path: string[] }> }) {
  const { path: segments } = await context.params
  if (!segments?.length || segments.length > 4) return new Response('Not found', { status: 404 })
  if (!segments.every((segment) => SEGMENT.test(segment))) return new Response('Not found', { status: 404 })

  const filePath = path.resolve(ASSETS_ROOT, ...segments)
  if (!filePath.startsWith(ASSETS_ROOT + path.sep)) return new Response('Not found', { status: 404 })

  const type = MIME[path.extname(filePath).toLowerCase()]
  if (!type) return new Response('Not found', { status: 404 })
  if (!existsSync(filePath) || !statSync(filePath).isFile()) return new Response('Hali tayyor emas', { status: 404 })

  return serveFile(request, filePath, type, { cacheControl: 'private, max-age=3600' })
}
