// Textformatet för bilder med rutor och pilar:
//   kolumn VEM                       ny kolumn med rubrik (rubriken kan utelämnas)
//   id: Rubrik | rad 2 | rad 3       ruta, id* = framhävd ruta
//   -                                tom plats i kolumnen
//   a -> b: text                     pil (=> framhävd, ..> streckad)
//   # kommentar
import type { ArrowEdge, ArrowStyle, BoxNode, DEdge, DNode, LabelNode } from './types'
import { uid } from './types'
import { F, FLB, FT, PB, tw } from './theme'

const PID = '[\\wåäöÅÄÖ.\\-]+'

interface PBox { key: string; hi: boolean; title: string; lines: string[] }
interface PCol { label: string; items: (PBox | null)[] }
interface PArrow { a: string; b: string; style: ArrowStyle; label: string; line: number }

export function parsePic(text: string) {
  const cols: PCol[] = []
  const boxes: Record<string, PBox> = {}
  let arrows: PArrow[] = []
  const warn: string[] = []
  let col: PCol | null = null
  const ensureCol = () => { if (!col) { col = { label: '', items: [] }; cols.push(col) } return col }
  String(text || '').split(/\r?\n/).forEach((raw, i) => {
    const l = raw.trim()
    if (!l || l.startsWith('#')) return
    let m: RegExpMatchArray | null
    if ((m = l.match(/^kolumn\b\s*(.*)$/i))) { col = { label: m[1].trim(), items: [] }; cols.push(col); return }
    if ((m = l.match(new RegExp('^(' + PID + ')\\s*(->|=>|\\.\\.>)\\s*(' + PID + ')\\s*(?::\\s*(.*))?$')))) {
      arrows.push({ a: m[1], b: m[3], style: m[2] === '=>' ? 'hi' : m[2] === '..>' ? 'dash' : 'n', label: (m[4] || '').trim(), line: i + 1 })
      return
    }
    if (l === '-') { ensureCol().items.push(null); return }
    if ((m = l.match(new RegExp('^(' + PID + ')(\\*?)\\s*:\\s*(.*)$')))) {
      const key = m[1]
      if (boxes[key]) { warn.push(`Rad ${i + 1}: rutan "${key}" finns redan`); return }
      const parts = m[3].split('|').map(x => x.trim())
      const b: PBox = { key, hi: !!m[2], title: parts[0] || key, lines: parts.slice(1).filter(Boolean) }
      ensureCol().items.push(b)
      boxes[key] = b
      return
    }
    warn.push(`Rad ${i + 1}: förstår inte "${l.slice(0, 50)}"`)
  })
  arrows = arrows.filter(a => {
    const miss = [a.a, a.b].filter(x => !boxes[x])
    if (miss.length) { warn.push(`Rad ${a.line}: rutan "${miss[0]}" finns inte`); return false }
    if (a.a === a.b) { warn.push(`Rad ${a.line}: en pil måste gå mellan två olika rutor`); return false }
    return true
  })
  return { cols, boxes, arrows, warn }
}

export function boxAutoSize(title: string, lines: string[]) {
  const w = Math.max(PB.minW, Math.ceil(Math.max(tw(title, FT), ...lines.map(t => tw(t, F))) + PB.pad * 2))
  const h = Math.max(48, 26 + lines.length * PB.lh + 14)
  return { w, h }
}

/** Ritar upp text som rutor och pilar. Rutor som redan finns (samma id) behåller sin plats. */
export function picToNodes(text: string, prev: DNode[], keepPos = true) {
  const P = parsePic(text)
  const prevBox = new Map(prev.filter((n): n is BoxNode => n.kind === 'box').map(n => [n.key, n]))
  const hasHead = P.cols.some(c => c.label)
  const y0 = hasHead ? PB.head : 0
  const colW = P.cols.map(c => Math.max(PB.minW, ...c.items.filter((b): b is PBox => !!b).map(b => boxAutoSize(b.title, b.lines).w)))
  const nRows = Math.max(0, ...P.cols.map(c => c.items.length))
  const rowH: number[] = []
  for (let r = 0; r < nRows; r++) rowH[r] = Math.max(48, ...P.cols.map(c => { const b = c.items[r]; return b ? boxAutoSize(b.title, b.lines).h : 0 }))
  const gapX = Math.max(PB.gapX, ...P.arrows.map(a => Math.ceil(tw(a.label, FLB)) + 56))
  const colX: number[] = []; let x = 0
  colW.forEach((w, i) => { colX[i] = x; x += w + gapX })
  const rowY: number[] = []; let y = y0
  rowH.forEach((h, r) => { rowY[r] = y; y += h + PB.gapY })

  const nodes: DNode[] = []
  const idOf: Record<string, string> = {}
  P.cols.forEach((c, ci) => {
    if (c.label) nodes.push({ id: uid(), kind: 'label', x: colX[ci], y: 0, text: c.label } as LabelNode)
    c.items.forEach((b, ri) => {
      if (!b) return
      const old = prevBox.get(b.key)
      const id = old?.id ?? uid()
      idOf[b.key] = id
      nodes.push({
        id, kind: 'box', key: b.key, title: b.title, lines: b.lines, highlight: b.hi,
        x: old && keepPos ? old.x : colX[ci], y: old && keepPos ? old.y : rowY[ri], w: colW[ci], h: rowH[ri],
      })
    })
  })
  const edges: DEdge[] = P.arrows.map(a => ({ id: uid(), kind: 'arrow', from: idOf[a.a], to: idOf[a.b], label: a.label, style: a.style } as ArrowEdge))
  return { nodes, edges, warn: P.warn, counts: { boxes: Object.keys(P.boxes).length, arrows: P.arrows.length } }
}

const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9åäö]+/g, '_').replace(/^_|_$/g, '').slice(0, 20) || 'ruta'

/** Skriver en ritning som text, så att man kan fortsätta i textformatet efter att ha ritat för hand. */
export function nodesToPic(nodes: DNode[], edges: DEdge[]): string {
  const boxes = nodes.filter((n): n is BoxNode => n.kind === 'box').slice().sort((a, b) => a.x - b.x || a.y - b.y)
  const labels = nodes.filter((n): n is LabelNode => n.kind === 'label')
  const used = new Set<string>()
  const keyOf = new Map<string, string>()
  boxes.forEach(b => {
    let k = (b.key || slug(b.title)).replace(/[^\wåäöÅÄÖ.\-]/g, '_')
    let n = 2; const base = k
    while (used.has(k)) k = base + '_' + n++
    used.add(k); keyOf.set(b.id, k)
  })
  const cols: BoxNode[][] = []
  boxes.forEach(b => {
    const c = cols.find(c => Math.abs(c[0].x - b.x) < 60)
    if (c) c.push(b); else cols.push([b])
  })
  const out: string[] = []
  cols.forEach(c => {
    c.sort((a, b) => a.y - b.y)
    const lab = labels.find(l => Math.abs(l.x - c[0].x) < 60 && l.y < c[0].y)
    out.push('kolumn' + (lab ? ' ' + lab.text : ''))
    c.forEach(b => out.push(`${keyOf.get(b.id)}${b.highlight ? '*' : ''}: ${[b.title, ...b.lines].join(' | ')}`))
    out.push('')
  })
  edges.forEach(e => {
    if (e.kind !== 'arrow') return
    const a = keyOf.get(e.from), b = keyOf.get(e.to)
    if (!a || !b) return
    const op = e.style === 'hi' ? '=>' : e.style === 'dash' ? '..>' : '->'
    out.push(`${a} ${op} ${b}${e.label ? ': ' + e.label : ''}`)
  })
  return out.join('\n').trim() + '\n'
}
