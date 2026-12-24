import type { CaptionCue, CaptionStyle, SafeInsets } from './types'

const WHITE = '&H00FFFFFF'
const INK_HEX = '#0A1016'

export interface AssOptions {
  width: number
  height: number
  safe: SafeInsets
  style: CaptionStyle
  total: number
  watermark?: string | null
}

function assColor(hex: string, alpha = 0): string {
  const r = hex.slice(1, 3)
  const g = hex.slice(3, 5)
  const b = hex.slice(5, 7)
  const aa = alpha.toString(16).padStart(2, '0')
  return `&H${aa}${b}${g}${r}`.toUpperCase()
}

/** Inline override colour (&HBBGGRR&) used inside {\1c...} tags. */
function overrideColor(hex: string): string {
  return `&H${hex.slice(5, 7)}${hex.slice(3, 5)}${hex.slice(1, 3)}&`.toUpperCase()
}

function assTime(seconds: number): string {
  const cs = Math.max(0, Math.round(seconds * 100))
  const h = Math.floor(cs / 360000)
  const m = Math.floor((cs % 360000) / 6000)
  const s = Math.floor((cs % 6000) / 100)
  const c = cs % 100
  return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}.${String(c).padStart(2, '0')}`
}

function escapeText(text: string): string {
  return text
    .replace(/\\/g, '\\\\')
    .replace(/\{/g, '\\{')
    .replace(/\}/g, '\\}')
    .replace(/\r?\n/g, '\\N')
}

function normalizeWord(word: string): string {
  return word.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '')
}

function tokenize(text: string): string[] {
  return text.trim().split(/\s+/).filter(Boolean)
}

function autoTiming(tokens: string[], start: number, end: number): { start: number; end: number }[] {
  const weights = tokens.map((t) => Math.max(2, normalizeWord(t).length || t.length) + 1)
  const sum = weights.reduce((a, b) => a + b, 0) || 1
  const span = Math.max(0.05, end - start)
  let cursor = start
  return tokens.map((_, i) => {
    const d = (weights[i] / sum) * span
    const w = { start: cursor, end: cursor + d }
    cursor += d
    return w
  })
}

function resolveTimings(cue: CaptionCue, tokens: string[], start: number, end: number) {
  if (cue.words && cue.words.length === tokens.length) {
    return cue.words.map((w) => ({
      start: Math.min(Math.max(w.start, start), end),
      end: Math.min(Math.max(w.end, start), end),
    }))
  }
  return autoTiming(tokens, start, end)
}

interface StyleRow {
  name: string
  font: string
  size: number
  bold: -1 | 0
  borderStyle: 1 | 3
  outline: number
  shadow: number
  outlineColor: string
  backColor: string
  alignment: number
  marginL: number
  marginR: number
  marginV: number
  spacing?: number
}

function styleLine(s: StyleRow): string {
  return [
    `Style: ${s.name}`,
    s.font,
    s.size,
    WHITE,
    WHITE,
    s.outlineColor,
    s.backColor,
    s.bold,
    0,
    0,
    0,
    100,
    100,
    s.spacing ?? 0,
    0,
    s.borderStyle,
    s.outline,
    s.shadow,
    s.alignment,
    s.marginL,
    s.marginR,
    s.marginV,
    1,
  ].join(',')
}

interface LookMetrics {
  borderStyle: 1 | 3
  outline: number
  shadow: number
  outlineColor: string
  backColor: string
}

function lookMetrics(look: CaptionStyle['look'], size: number): LookMetrics {
  if (look === 'box') {
    return { borderStyle: 3, outline: Math.round(size * 0.3), shadow: 0, outlineColor: assColor(INK_HEX), backColor: '&HFF000000' }
  }
  if (look === 'clean') {
    return { borderStyle: 3, outline: Math.round(size * 0.24), shadow: 0, outlineColor: assColor(INK_HEX, 0x5a), backColor: '&HFF000000' }
  }
  return {
    borderStyle: 1,
    outline: Math.max(3, Math.round(size * 0.11)),
    shadow: Math.max(1, Math.round(size * 0.045)),
    outlineColor: assColor(INK_HEX),
    backColor: '&H99000000',
  }
}

function dialogue(start: number, end: number, style: string, text: string): string {
  return `Dialogue: 0,${assTime(start)},${assTime(end)},${style},,0,0,0,,${text}`
}

export function buildAss(cues: CaptionCue[], opts: AssOptions): string {
  const { width: W, height: H, safe, style, total } = opts
  const base = Math.min(W, H)
  const k = style.scale

  const capSize = Math.round(base * 0.062 * k)
  const hookSize = Math.round(base * 0.09 * k)
  const labelSize = Math.round(base * 0.027)
  const markSize = Math.round(base * 0.024)

  const accent = style.highlight
  const accentOv = overrideColor(accent)
  const resetOv = `{\\1c${WHITE.replace(/^&H00/, '&H')}}`

  const capLook = lookMetrics(style.look, capSize)
  const hookLook = lookMetrics(style.look, hookSize)

  const styles: StyleRow[] = [
    {
      name: 'Caption',
      font: 'Geist',
      size: capSize,
      bold: -1,
      ...capLook,
      alignment: 2,
      marginL: safe.left,
      marginR: safe.right,
      marginV: safe.bottom + Math.round(base * 0.022),
    },
    {
      name: 'Hook',
      font: 'Geist Black',
      size: hookSize,
      bold: -1,
      ...hookLook,
      alignment: 8,
      marginL: safe.left,
      marginR: safe.right,
      marginV: safe.top + Math.round(base * 0.035),
    },
    {
      name: 'Label',
      font: 'Geist Mono',
      size: labelSize,
      bold: -1,
      borderStyle: 3,
      outline: Math.round(labelSize * 0.55),
      shadow: 0,
      outlineColor: assColor(INK_HEX, 0x40),
      backColor: '&HFF000000',
      alignment: 7,
      marginL: safe.left + 4,
      marginR: safe.right,
      marginV: safe.top + 6,
      spacing: 2,
    },
    {
      name: 'Mark',
      font: 'Geist Mono',
      size: markSize,
      bold: -1,
      borderStyle: 1,
      outline: Math.max(2, Math.round(markSize * 0.09)),
      shadow: 0,
      outlineColor: assColor(INK_HEX, 0x59),
      backColor: '&HFF000000',
      alignment: 9,
      marginL: safe.left,
      marginR: safe.right + 4,
      marginV: safe.top + 8,
      spacing: 1,
    },
  ]

  const header = [
    '[Script Info]',
    'ScriptType: v4.00+',
    'WrapStyle: 0',
    'ScaledBorderAndShadow: yes',
    'YCbCr Matrix: TV.709',
    `PlayResX: ${W}`,
    `PlayResY: ${H}`,
    'Collisions: Normal',
    '',
    '[V4+ Styles]',
    'Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding',
    ...styles.map(styleLine),
    '',
    '[Events]',
    'Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text',
  ]

  const events: string[] = []

  const mark = opts.watermark?.trim()
  if (mark) {
    events.push(dialogue(0, total, 'Mark', `{\\fad(400,0)}${escapeText(mark)}`))
  }

  for (const cue of cues) {
    const start = Math.max(0, cue.start)
    const end = Math.min(total, cue.end)
    if (end - start < 0.15 || !cue.text.trim()) continue

    const styleName = cue.style === 'hook' ? 'Hook' : cue.style === 'label' ? 'Label' : 'Caption'
    const tokens = tokenize(cue.text)
    if (!tokens.length) continue
    const emphasis = new Set((cue.emphasis ?? []).map(normalizeWord).filter(Boolean))

    const isTitle = cue.style === 'hook' || cue.style === 'label'
    if (isTitle || !style.karaoke) {
      const body = tokens
        .map((tok, i) => {
          const accentWord = !isTitle && emphasis.has(normalizeWord(tok))
          const sep = i < tokens.length - 1 ? ' ' : ''
          return accentWord ? `{\\1c${accentOv}}${escapeText(tok)}${resetOv}${sep}` : `${escapeText(tok)}${sep}`
        })
        .join('')
      const anim = isTitle
        ? '{\\fad(150,150)\\fscx94\\fscy94\\t(0,190,\\fscx100\\fscy100)}'
        : '{\\fad(110,110)\\fscx95\\fscy95\\t(0,150,\\fscx100\\fscy100)}'
      events.push(dialogue(start, end, styleName, anim + body))
      continue
    }

    const timings = resolveTimings(cue, tokens, start, end)
    const segments: { s: number; e: number; active: number }[] = []
    let cursor = start
    for (let i = 0; i < tokens.length; i++) {
      const w = timings[i]
      if (w.start > cursor + 0.02) segments.push({ s: cursor, e: w.start, active: -1 })
      const s = Math.max(cursor, w.start)
      const e = Math.max(s + 0.04, w.end)
      segments.push({ s, e, active: i })
      cursor = e
    }
    if (cursor < end - 0.02) segments.push({ s: cursor, e: end, active: -1 })
    else segments[segments.length - 1].e = end

    segments.forEach((seg, idx) => {
      const first = idx === 0
      const last = idx === segments.length - 1
      const fadeIn = first ? 110 : 0
      const fadeOut = last ? 90 : 0
      // In karaoke mode only the word being spoken is highlighted, so the eye
      // always has exactly one anchor on the line.
      const body = tokens
        .map((tok, j) => {
          const isActive = j === seg.active
          const isEmph = false
          const sep = j < tokens.length - 1 ? ' ' : ''
          const safeTok = escapeText(tok)
          if (isActive || isEmph) return `{\\1c${accentOv}}${safeTok}${resetOv}${sep}`
          return `${safeTok}${sep}`
        })
        .join('')
      const anim = fadeIn || fadeOut ? `{\\fad(${fadeIn},${fadeOut})}` : ''
      events.push(dialogue(seg.s, seg.e, styleName, anim + body))
    })
  }

  return [...header, ...events, ''].join('\n')
}
