// Ritar diagram som SVG. Samma funktioner används på ritytan och vid export,
// så att det man ser är det man får. Utseendet följer Datamodellritare.html.
import type { ArrowEdge, BoxNode, Column, DEdge, Diagram, DNode, FkEdge, LabelNode, TableNode } from './types'
import type { Colors } from './theme'
import { COLHEADH, F, FB, FL, FLB, FM, FONT_FAMILY, FS, HEADH, ICONW, MARGIN, MONO_FAMILY, NULLW, PB, ROWH, esc, tw } from './theme'
import { boxAutoSize } from './pic'

/* ---------- Status och synlighet ---------- */
export function tableSt(t: TableNode): 'same' | 'new' | 'drop' | 'chg' {
  if (t.status === 'same' && t.columns.some(c => c.status !== 'base')) return 'chg'
  return t.status
}
export function edgeVisible(d: Diagram, e: DEdge) {
  if (e.kind !== 'fk' || d.type !== 'modell') return true
  if (d.mode === 'fore') return e.status !== 'add'
  if (d.mode === 'efter') return e.status !== 'del'
  return true
}
function touchedSet(d: Diagram) {
  const set = new Set<string>()
  d.nodes.forEach(n => { if (n.kind === 'table' && tableSt(n) !== 'same') set.add(n.id) })
  d.edges.forEach(e => { if (e.kind === 'fk' && e.status !== 'base' && e.status !== 'logic') { set.add(e.from); set.add(e.to) } })
  const core = new Set(set)
  d.edges.forEach(e => {
    if (e.kind !== 'fk' || !edgeVisible(d, e)) return
    if (core.has(e.from)) set.add(e.to)
    if (core.has(e.to)) set.add(e.from)
  })
  return set
}
export function visibleNodeIds(d: Diagram): Set<string> {
  const touched = d.type === 'modell' && d.onlyTouched ? touchedSet(d) : null
  const out = new Set<string>()
  d.nodes.forEach(n => {
    if (n.kind === 'table' && d.type === 'modell') {
      const st = tableSt(n)
      if (d.mode === 'fore' && st === 'new') return
      if (d.mode === 'efter' && st === 'drop') return
      if (touched && !touched.has(n.id)) return
    }
    out.add(n.id)
  })
  return out
}

export interface Row { id: string; name: string; type: string; nul: boolean; pk: boolean; fk: boolean; st: Column['status'] }
export function rowsOf(d: Diagram, t: TableNode): Row[] {
  const fkCols = new Set(d.edges.filter((e): e is FkEdge => e.kind === 'fk' && e.from === t.id && edgeVisible(d, e)).map(e => e.fromCol))
  const tst = tableSt(t)
  const mode = d.type === 'modell' ? d.mode : 'efter'
  return t.columns.map(c => {
    let type = c.type, nul = c.nullable
    if (mode === 'fore') { type = c.oldType ?? c.type; nul = c.oldNullable ?? c.nullable }
    else if (mode === 'diff' && c.status === 'chg' && c.oldType && c.oldType !== c.type) type = c.oldType + ' → ' + c.type
    return { id: c.id, name: c.name, type: type || '', nul, pk: c.pk, fk: fkCols.has(c.id), st: tst === 'drop' && mode === 'diff' ? 'del' as const : c.status }
  }).filter(r => {
    if (mode === 'fore' && r.st === 'add') return false
    if (mode === 'efter' && r.st === 'del') return false
    if (d.colmode === 'keys' && !(r.pk || r.fk || r.st !== 'base')) return false
    return true
  })
}

/* ---------- Mått ---------- */
export interface Geo {
  id: string; x: number; y: number; w: number; h: number
  node: DNode
  rows?: Row[]; nameW?: number; typeW?: number; st?: ReturnType<typeof tableSt>; tag?: string; title?: string
}
function tagOf(st: string) { return st === 'new' ? 'ny' : st === 'drop' ? 'tas bort' : st === 'chg' ? 'ändras' : '' }

export function measureTable(d: Diagram, t: TableNode): Omit<Geo, 'x' | 'y' | 'id' | 'node'> {
  const rows = rowsOf(d, t)
  const st = tableSt(t)
  const title = t.schema + '.' + t.name
  let nameW = tw('Kolumnnamn', FS), typeW = tw('Datatyp', FS)
  rows.forEach(r => { nameW = Math.max(nameW, tw(r.name, r.pk ? FB : F)); typeW = Math.max(typeW, tw(r.type, FM)) })
  nameW = Math.ceil(nameW) + 14; typeW = Math.ceil(typeW) + 14
  const tag = d.mode === 'diff' && d.type === 'modell' ? tagOf(st) : ''
  const need = Math.ceil(tw(title, FB) + (tag ? tw(tag, FS) + 28 : 20))
  let w = ICONW + nameW + typeW + NULLW
  if (w < Math.max(need, 190)) { nameW += Math.max(need, 190) - w; w = Math.max(need, 190) }
  const h = HEADH + COLHEADH + Math.max(rows.length, 1) * ROWH
  return { rows, st, title, tag, nameW, typeW, w, h }
}
export function boxSize(b: BoxNode) {
  const a = boxAutoSize(b.title, b.lines)
  return { w: Math.max(80, b.w ?? a.w), h: Math.max(40, b.h ?? a.h) }
}
export function geoOf(d: Diagram, n: DNode): Geo {
  if (n.kind === 'table') return { id: n.id, x: n.x, y: n.y, node: n, ...measureTable(d, n) }
  if (n.kind === 'box') return { id: n.id, x: n.x, y: n.y, node: n, ...boxSize(n) }
  return { id: n.id, x: n.x, y: n.y, node: n, w: Math.ceil(tw(n.text || ' ', FLB)) + 4, h: 18 }
}
export function geoMap(d: Diagram): Record<string, Geo> {
  const vis = visibleNodeIds(d)
  const out: Record<string, Geo> = {}
  d.nodes.forEach(n => { if (vis.has(n.id)) out[n.id] = geoOf(d, n) })
  return out
}

/* ---------- Noder (ritas med övre vänstra hörnet i 0,0) ---------- */
function keyIcon(C: Colors, x: number, y: number) {
  return `<g transform="translate(${x},${y})" fill="none" stroke="${C.key}" stroke-width="1.6"><circle cx="4" cy="6" r="2.6"/><path d="M6.4 6H11M9 6v2.2M10.6 6v1.6"/></g>`
}
export function tableSvg(C: Colors, d: Diagram, g: Geo): string {
  const rows = g.rows!, st = g.st!, w = g.w, h = g.h, nameW = g.nameW!, typeW = g.typeW!
  const diff = d.mode === 'diff' && d.type === 'modell'
  const head = !diff ? C.head : st === 'new' ? C.headNew : st === 'chg' ? C.headChg : st === 'drop' ? C.headDrop : C.head
  const stroke = diff && st === 'new' ? C.add : diff && st === 'drop' ? C.del : C.border
  const xName = ICONW, xType = ICONW + nameW, xNull = ICONW + nameW + typeW
  let s = `<rect x="3" y="3" width="${w}" height="${h}" fill="${C.shadow}"/>`
  s += `<rect x="0" y="0" width="${w}" height="${h}" fill="${C.bg}"/>`
  s += `<rect x="0" y="0" width="${w}" height="${HEADH}" fill="${head}"/>`
  s += `<text x="8" y="17" font-weight="600" font-size="12" fill="${C.text}">${esc(g.title)}</text>`
  if (g.tag) s += `<text x="${w - 8}" y="17" text-anchor="end" font-size="10.5" fill="${C.muted}">${esc(g.tag)}</text>`
  const ch = HEADH
  s += `<text x="${xName + 2}" y="${ch + 13}" font-size="10.5" fill="${C.muted}">Kolumnnamn</text>`
  s += `<text x="${xType + 4}" y="${ch + 13}" font-size="10.5" fill="${C.muted}">Datatyp</text>`
  s += `<text x="${xNull + NULLW / 2}" y="${ch + 13}" text-anchor="middle" font-size="10.5" fill="${C.muted}">Null</text>`
  s += `<line x1="0" x2="${w}" y1="${ch + COLHEADH}" y2="${ch + COLHEADH}" stroke="${C.border}" stroke-width="0.8"/>`
  const y0 = HEADH + COLHEADH
  rows.forEach((r, i) => {
    const y = y0 + i * ROWH
    const bg = !diff ? null : r.st === 'add' ? C.addBg : r.st === 'del' ? C.delBg : r.st === 'chg' ? C.chgBg : null
    const col = !diff ? C.text : r.st === 'add' ? C.add : r.st === 'del' ? C.del : r.st === 'chg' ? C.chg : C.text
    const weight = r.pk || (diff && r.st === 'add') ? '600' : '400'
    s += `<rect x="0" y="${y}" width="${w}" height="${ROWH}" fill="${bg || C.bg}"/>`
    if (r.pk) s += keyIcon(C, 3, y + 4)
    s += `<text x="${xName + 2}" y="${y + 14}" font-size="12" font-weight="${weight}" fill="${col}">${esc(r.name)}</text>`
    s += `<text x="${xType + 4}" y="${y + 14}" font-size="11" font-family='${MONO_FAMILY}' fill="${diff && r.st !== 'base' ? col : C.muted}">${esc(r.type)}</text>`
    const cx = xNull + NULLW / 2 - 5, cy = y + 5
    s += `<rect x="${cx}" y="${cy}" width="10" height="10" fill="${C.bg}" stroke="${C.border}" stroke-width="0.9"/>`
    if (r.nul) s += `<path d="M${cx + 2} ${cy + 5.2}l2.2 2.3l3.8 -4.8" fill="none" stroke="${C.text}" stroke-width="1.4"/>`
    if (diff && r.st === 'del') s += `<line x1="${xName}" x2="${xNull - 6}" y1="${y + 10}" y2="${y + 10}" stroke="${C.del}" stroke-width="1"/>`
    s += `<line x1="0" x2="${w}" y1="${y + ROWH}" y2="${y + ROWH}" stroke="${C.rowline}" stroke-width="0.8"/>`
  })
  if (!rows.length) s += `<text x="${xName + 2}" y="${y0 + 14}" font-size="11" font-style="italic" fill="${C.muted}">(inga kolumner visas)</text>`
  s += `<line x1="${xType}" x2="${xType}" y1="${HEADH}" y2="${h}" stroke="${C.colline}" stroke-width="0.8"/>`
  s += `<line x1="${xNull}" x2="${xNull}" y1="${HEADH}" y2="${h}" stroke="${C.colline}" stroke-width="0.8"/>`
  s += `<rect x="0" y="0" width="${w}" height="${h}" fill="none" stroke="${stroke}" stroke-width="${stroke === C.border ? 1 : 1.6}"/>`
  return s
}
export function boxSvg(C: Colors, g: Geo): string {
  const b = g.node as BoxNode, w = g.w, h = g.h
  let s = `<rect x="0" y="0" width="${w}" height="${h}" rx="8" fill="${C.bg}"/>`
  if (b.highlight) s += `<rect x="0" y="0" width="${w}" height="${h}" rx="8" fill="${C.accent}" fill-opacity="0.12"/>`
  s += `<rect x="0" y="0" width="${w}" height="${h}" rx="8" fill="none" stroke="${b.highlight ? C.accent : C.border}" stroke-width="${b.highlight ? 2 : 1.25}"/>`
  s += `<text x="${PB.pad}" y="24" font-size="13" font-weight="600" fill="${C.text}">${esc(b.title)}</text>`
  b.lines.forEach((t, i) => { s += `<text x="${PB.pad}" y="${40 + i * PB.lh}" font-size="12" fill="${b.highlight ? C.text : C.muted}">${esc(t)}</text>` })
  return s
}
export function labelSvg(C: Colors, g: Geo): string {
  return `<text x="0" y="14" font-size="11.5" font-weight="600" fill="${C.muted}">${esc((g.node as LabelNode).text)}</text>`
}
export function nodeSvg(C: Colors, d: Diagram, g: Geo): string {
  return g.node.kind === 'table' ? tableSvg(C, d, g) : g.node.kind === 'box' ? boxSvg(C, g) : labelSvg(C, g)
}

/* ---------- Linjer ---------- */
export interface EdgeGeo { id: string; svg: string; hit: string }

function rowY(g: Geo, colId: string) {
  const i = (g.rows || []).findIndex(r => r.id === colId)
  if (i < 0) return g.y + HEADH / 2
  return g.y + HEADH + COLHEADH + i * ROWH + ROWH / 2
}
function hash(s: string) { let h = 0; for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0; return Math.abs(h) }
const clamp = (v: number, a: number, b: number) => Math.min(Math.max(v, Math.min(a, b)), Math.max(a, b))
const pathOf = (pts: number[][]) => 'M' + pts.map(q => q.join(' ')).join(' L')

function fkGeoms(C: Colors, d: Diagram, G: Record<string, Geo>, fks: FkEdge[]): EdgeGeo[] {
  const pairN: Record<string, number> = {}, pairI: Record<string, number> = {}, gapN: Record<string, number> = {}
  fks.forEach(f => { const p = f.from + '>' + f.to; pairN[p] = (pairN[p] || 0) + 1 })
  const diff = d.mode === 'diff'
  return fks.map(f => {
    const a = G[f.from], b = G[f.to]
    const ay = rowY(a, f.fromCol), by = rowY(b, f.toCol)
    const p = f.from + '>' + f.to
    const i = pairI[p] = (pairI[p] || 0) + 1
    const off = (i - 1 - (pairN[p] - 1) / 2) * 8 + ((hash(p) % 5) - 2) * 6
    let pts: number[][], x0: number, x1: number
    if (f.from === f.to) {
      x0 = a.x + a.w; x1 = x0
      const n = gapN['s' + f.from] = (gapN['s' + f.from] || 0) + 1
      const m = x0 + 12 + n * 9
      pts = [[x0, ay], [m, ay], [m, by], [x1, by]]
    } else if (a.x + a.w + 16 <= b.x) {
      x0 = a.x + a.w; x1 = b.x
      const m = clamp((x0 + x1) / 2 + off, x0 + 10, x1 - 10)
      pts = [[x0, ay], [m, ay], [m, by], [x1, by]]
    } else if (b.x + b.w + 16 <= a.x) {
      x0 = a.x; x1 = b.x + b.w
      const m = clamp((x0 + x1) / 2 + off, x1 + 10, x0 - 10)
      pts = [[x0, ay], [m, ay], [m, by], [x1, by]]
    } else {
      x0 = a.x + a.w; x1 = b.x + b.w
      const m = Math.max(x0, x1) + 14 + Math.abs(off)
      pts = [[x0, ay], [m, ay], [m, by], [x1, by]]
    }
    const color = diff && f.status === 'add' ? C.add : diff && f.status === 'del' ? C.del : C.line
    const dash = f.status === 'logic' ? ' stroke-dasharray="2 3"' : diff && f.status === 'del' ? ' stroke-dasharray="6 4"' : ''
    const sw = diff && f.status === 'add' ? 1.8 : 1.3
    const dA = Math.sign(pts[1][0] - pts[0][0]) || 1
    const dB = Math.sign(pts[2][0] - pts[3][0]) || 1
    const kx = x1 + dB * 9, ky = by - 6
    const d0 = pathOf(pts)
    let s = `<path d="${d0}" fill="none" stroke="${color}" stroke-width="${sw}"${dash}/>`
    s += `<text x="${x0 + dA * 8}" y="${ay - 3}" text-anchor="middle" font-size="12" fill="${color}">∞</text>`
    s += `<circle cx="${kx - 2}" cy="${ky}" r="2.2" fill="none" stroke="${color}" stroke-width="1.3"/><path d="M${kx} ${ky}h4" stroke="${color}" stroke-width="1.3"/>`
    return { id: f.id, svg: s, hit: d0 }
  })
}

function arrowGeoms(C: Colors, G: Record<string, Geo>, arrows: ArrowEdge[]): EdgeGeo[] {
  type It = { a: ArrowEdge; A: Geo; B: Geo; sa: string; sb: string; pa?: number[]; pb?: number[] }
  const items: It[] = arrows.map(a => {
    const A = G[a.from], B = G[a.to]
    const overlapX = A.x < B.x + B.w && B.x < A.x + A.w
    let sa: string, sb: string
    if (overlapX) { if (A.y + A.h / 2 <= B.y + B.h / 2) { sa = 'bottom'; sb = 'top' } else { sa = 'top'; sb = 'bottom' } }
    else if (A.x + A.w <= B.x) { sa = 'right'; sb = 'left' } else { sa = 'left'; sb = 'right' }
    return { a, A, B, sa, sb }
  })
  // Fördela pilarna längs varje sida så att de inte ligger på varandra
  const ports: Record<string, { it: It; end: 'a' | 'b'; other: Geo }[]> = {}
  items.forEach(it => {
    (ports[it.a.from + '|' + it.sa] ||= []).push({ it, end: 'a', other: it.B })
    ;(ports[it.a.to + '|' + it.sb] ||= []).push({ it, end: 'b', other: it.A })
  })
  Object.entries(ports).forEach(([k, list]) => {
    const [id, side] = k.split('|'); const g = G[id]
    const vert = side === 'left' || side === 'right'
    list.sort((p, q) => vert ? (p.other.y + p.other.h / 2) - (q.other.y + q.other.h / 2) : (p.other.x + p.other.w / 2) - (q.other.x + q.other.w / 2))
    list.forEach((p, i) => {
      const f = (i + 1) / (list.length + 1)
      const pt = side === 'left' ? [g.x, g.y + g.h * f] : side === 'right' ? [g.x + g.w, g.y + g.h * f]
        : side === 'top' ? [g.x + g.w * f, g.y] : [g.x + g.w * f, g.y + g.h]
      p.it[p.end === 'a' ? 'pa' : 'pb'] = pt.map(Math.round)
    })
  })
  const gapN: Record<string, number> = {}
  return items.map(it => {
    const { a, sa } = it; const [ax, ay] = it.pa!, [bx, by] = it.pb!
    const horiz = sa === 'left' || sa === 'right'
    let pts: number[][]
    if (horiz) {
      if (Math.abs(ay - by) < 2) pts = [[ax, ay], [bx, ay]]
      else {
        const k = String(Math.round(Math.min(ax, bx) / 10))
        const n = gapN[k] = (gapN[k] || 0) + 1
        const mx = Math.round((ax + bx) / 2 + (n % 2 ? 1 : -1) * Math.floor(n / 2) * 10)
        pts = [[ax, ay], [mx, ay], [mx, by], [bx, by]]
      }
    } else if (Math.abs(ax - bx) < 2) pts = [[ax, ay], [ax, by]]
    else { const my = Math.round((ay + by) / 2); pts = [[ax, ay], [ax, my], [bx, my], [bx, by]] }
    const hi = a.style === 'hi'
    const color = hi ? C.accent : C.line
    const dash = a.style === 'dash' ? ' stroke-dasharray="5 4"' : ''
    const d0 = pathOf(pts)
    let s = `<path d="${d0}" fill="none" stroke="${color}" stroke-width="${hi ? 2 : 1.3}"${dash} marker-end="url(#${hi ? 'dmPilHi' : 'dmPil'})"/>`
    if (a.label) {
      const lw = Math.ceil(tw(a.label, hi ? FLB : FL))
      let tx: number, ty: number, anchor: string
      if (horiz) { tx = (ax + bx) / 2; ty = Math.min(ay, by) - 7; anchor = 'middle' }
      else {
        let best = 0, bl = -1
        for (let i = 0; i < pts.length - 1; i++) { const l = Math.abs(pts[i + 1][1] - pts[i][1]); if (l > bl) { bl = l; best = i } }
        const [p, q] = [pts[best], pts[best + 1]]
        tx = p[0] + 8; ty = (p[1] + q[1]) / 2 + 4; anchor = 'start'
      }
      const rx = anchor === 'middle' ? tx - lw / 2 - 4 : tx - 4
      s += `<rect x="${rx}" y="${ty - 12}" width="${lw + 8}" height="16" rx="3" fill="${C.canvas}" fill-opacity="0.9"/>`
      s += `<text x="${tx}" y="${ty}" text-anchor="${anchor}" font-size="11.5"${hi ? ' font-weight="600"' : ''} fill="${hi ? C.text : C.muted}">${esc(a.label)}</text>`
    }
    return { id: a.id, svg: s, hit: d0 }
  })
}

export function arrowMarkers(C: Colors) {
  const mk = (id: string, c: string) => `<marker id="${id}" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0L10 5L0 10z" fill="${c}"/></marker>`
  return mk('dmPil', C.line) + mk('dmPilHi', C.accent)
}

export function edgeGeoms(C: Colors, d: Diagram, G: Record<string, Geo>): Record<string, EdgeGeo> {
  const vis = d.edges.filter(e => G[e.from] && G[e.to] && edgeVisible(d, e))
  const fks = vis.filter((e): e is FkEdge => e.kind === 'fk' && !!(G[e.from].rows && G[e.to].rows))
  const arrows = vis.filter((e): e is ArrowEdge => e.kind === 'arrow' && e.from !== e.to)
  const out: Record<string, EdgeGeo> = {}
  fkGeoms(C, d, G, fks).forEach(g => { out[g.id] = g })
  arrowGeoms(C, G, arrows).forEach(g => { out[g.id] = g })
  return out
}

/* ---------- Teckenförklaring och rubrik ---------- */
export function showLegend(d: Diagram) { return d.type === 'modell' && d.mode === 'diff' }
export function legendSvg(C: Colors, d: Diagram, x: number, y: number) {
  const items: [string, string, string][] = [
    ['rect', C.headNew, 'Ny tabell'], ['rect', C.headChg, 'Ändrad tabell'], ['rect', C.head, 'Oförändrad'],
    ['rect', C.addBg, 'Ny kolumn'], ['rect', C.delBg, 'Tas bort'], ['rect', C.chgBg, 'Ändrad typ/null'],
    ['line', C.add, 'Ny FK'], ['line', C.line, 'Befintlig FK'], ['dash', C.del, 'FK tas bort'],
  ]
  if (d.edges.some(e => e.kind === 'fk' && e.status === 'logic')) items.push(['dot', C.line, 'Koppling utan FK'])
  let cx = 0, s = `<g transform="translate(${x},${y})" font-size="11">`
  items.forEach(([k, c, label]) => {
    if (k === 'rect') s += `<rect x="${cx}" y="-9" width="14" height="10" fill="${c}" stroke="${C.border}" stroke-width="0.8"/>`
    else s += `<line x1="${cx}" x2="${cx + 22}" y1="-4" y2="-4" stroke="${c}" stroke-width="2"${k === 'dash' ? ' stroke-dasharray="5 3"' : k === 'dot' ? ' stroke-dasharray="2 3"' : ''}/>`
    const lx = cx + (k === 'rect' ? 20 : 28)
    s += `<text x="${lx}" y="0" fill="${C.muted}">${esc(label)}</text>`
    cx = lx + tw(label, `11px ${FONT_FAMILY}`) + 18
  })
  return s + '</g>'
}

/* ---------- Hela diagrammet som en SVG-fil ---------- */
export function fullSvg(C: Colors, d: Diagram, grid: boolean): { svg: string; w: number; h: number } {
  const G = geoMap(d)
  const E = edgeGeoms(C, d, G)
  const geos = Object.values(G)
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity
  geos.forEach(g => { minX = Math.min(minX, g.x); minY = Math.min(minY, g.y); maxX = Math.max(maxX, g.x + g.w); maxY = Math.max(maxY, g.y + g.h) })
  if (!geos.length) { minX = minY = 0; maxX = 400; maxY = 100 }
  // Plats för linjer som går utanför tabellerna (slingor och pilar)
  const extraR = d.type === 'modell' ? 60 : 20
  const legend = showLegend(d)
  const top = (d.title ? 56 : MARGIN) + (legend ? 34 : 0)
  const W = Math.max(legend ? 820 : 400, Math.ceil(maxX - minX + MARGIN * 2 + extraR))
  const H = Math.max(160, Math.ceil(top + (maxY - minY) + MARGIN + 10))
  let s = `<rect x="0" y="0" width="${W}" height="${H}" fill="${C.canvas}"/>`
  s += `<defs>${arrowMarkers(C)}`
  if (grid) s += `<pattern id="dmGrid" width="20" height="20" patternUnits="userSpaceOnUse"><path d="M20 0H0V20" fill="none" stroke="${C.grid}" stroke-width="1"/></pattern>`
  s += '</defs>'
  if (grid) s += `<rect x="0" y="0" width="${W}" height="${H}" fill="url(#dmGrid)"/>`
  if (d.title) s += `<text x="${MARGIN}" y="34" font-size="18" font-weight="600" fill="${C.text}">${esc(d.title)}</text>`
  if (legend) s += legendSvg(C, d, MARGIN, d.title ? 64 : 30)
  s += `<g transform="translate(${MARGIN - minX},${top - minY})">`
  Object.values(E).forEach(e => { s += e.svg })
  geos.forEach(g => { s += `<g transform="translate(${g.x},${g.y})">${nodeSvg(C, d, g)}</g>` })
  s += '</g>'
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" font-family='${FONT_FAMILY}'>${s}</svg>`
  return { svg, w: W, h: H }
}
