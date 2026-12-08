// Samma färger och mått som i Datamodellritare.html, så att bilderna ser likadana ut.

export interface Colors {
  canvas: string; grid: string; bg: string; border: string
  head: string; headNew: string; headChg: string; headDrop: string
  text: string; muted: string; rowline: string; colline: string
  add: string; addBg: string; del: string; delBg: string; chg: string; chgBg: string
  line: string; key: string; shadow: string; accent: string
}

export const LIGHT: Colors = {
  canvas: '#ffffff', grid: '#eef1f5',
  bg: '#ffffff', border: '#8a96a8', head: '#dde4ee', headNew: '#c9ecd6', headChg: '#f6e3b4', headDrop: '#f3c9c5',
  text: '#1c2330', muted: '#5b6577', rowline: '#e6eaf0', colline: '#eef1f5',
  add: '#1f8a4c', addBg: '#e4f5ea', del: '#c2382f', delBg: '#fbe7e5', chg: '#8a5a00', chgBg: '#fdf3d8',
  line: '#7d8899', key: '#c9a227', shadow: 'rgba(0,0,0,0.08)', accent: '#2f5f9e',
}

export const DARK: Colors = {
  canvas: '#1a1f28', grid: '#222833',
  bg: '#20262f', border: '#566174', head: '#2c3440', headNew: '#1f4a33', headChg: '#4f4220', headDrop: '#4a2422',
  text: '#e3e8f0', muted: '#98a3b5', rowline: '#2a313c', colline: '#2a313c',
  add: '#4cc782', addBg: '#173226', del: '#f0776e', delBg: '#3a1e1c', chg: '#e7c46a', chgBg: '#3a3020',
  line: '#8792a4', key: '#c9a227', shadow: 'rgba(0,0,0,0.35)', accent: '#7aa7e6',
}

export const ROWH = 20, HEADH = 26, COLHEADH = 18, ICONW = 18, NULLW = 34
export const GAPX = 90, GAPY = 36, MARGIN = 24
export const FONT_FAMILY = '"Segoe UI", Arial, sans-serif'
export const MONO_FAMILY = 'Consolas, "Cascadia Mono", monospace'
export const F = `12px ${FONT_FAMILY}`
export const FB = `600 12px ${FONT_FAMILY}`
export const FS = `10.5px ${FONT_FAMILY}`
export const FM = `11px ${MONO_FAMILY}`
export const FT = `600 13px ${FONT_FAMILY}`
export const FL = `11.5px ${FONT_FAMILY}`
export const FLB = `600 11.5px ${FONT_FAMILY}`

/** Mått för rutor i bilder */
export const PB = { pad: 14, lh: 16, gapX: 160, gapY: 30, head: 30, minW: 190 }

let ctx: CanvasRenderingContext2D | null = null
export function tw(text: string, font: string): number {
  if (!ctx) ctx = document.createElement('canvas').getContext('2d')
  if (!ctx) return text.length * 7
  ctx.font = font
  return ctx.measureText(text).width
}

export const esc = (s: unknown) =>
  String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
