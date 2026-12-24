/**
 * The engine reads `@data/...` paths on disk. Browsers cannot, so UI components
 * map those to the /api/assets stream route; public `/...` paths pass through.
 */
export function toBrowserSrc(src: string): string {
  if (src.startsWith('@data/assets/')) return `/api/assets/${src.slice('@data/assets/'.length)}`
  return src
}

export function isPrivateMedia(src: string): boolean {
  return src.startsWith('@data/')
}
