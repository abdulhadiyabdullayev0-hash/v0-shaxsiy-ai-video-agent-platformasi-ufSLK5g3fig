import { existsSync, statSync } from 'node:fs'
import path from 'node:path'

export const PROJECT_ROOT = process.cwd()
export const PUBLIC_DIR = path.join(PROJECT_ROOT, 'public')
export const DATA_DIR = path.join(PROJECT_ROOT, '.data')
export const RENDERS_DIR = path.join(DATA_DIR, 'renders')
export const FONTS_DIR = path.join(PROJECT_ROOT, 'public', 'fonts')

/**
 * Render inputs may only come from this project: `/...` resolves inside /public,
 * `@data/...` resolves inside /.data. No remote URLs are fetched, so untrusted
 * spec input cannot be used to probe the network.
 */
export function resolveAsset(src: string): string {
  const fromData = src.startsWith('@data/')
  const relative = fromData ? src.slice('@data/'.length) : src.replace(/^\/+/, '')
  const base = fromData ? DATA_DIR : PUBLIC_DIR
  const absolute = path.resolve(base, relative)

  if (absolute !== base && !absolute.startsWith(base + path.sep)) {
    throw new Error(`Ruxsat etilmagan fayl yo‘li: ${src}`)
  }
  if (!existsSync(absolute) || !statSync(absolute).isFile()) {
    throw new Error(`Fayl topilmadi: ${src}`)
  }
  return absolute
}

export const JOB_ID_PATTERN = /^[a-z0-9]{6,32}$/

export function jobDir(id: string): string {
  if (!JOB_ID_PATTERN.test(id)) throw new Error('Noto‘g‘ri render ID')
  return path.join(RENDERS_DIR, id)
}
