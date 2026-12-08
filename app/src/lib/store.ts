// Projektets tillstånd: diagram, ångra/gör om och autosparning i webbläsaren.
import { useCallback, useEffect, useRef, useState } from 'react'
import type { ArrowEdge, DEdge, Diagram, DiagramType, DNode, Project, TableNode } from './types'
import { uid } from './types'
import { sqlToModel, lc } from './sql'
import { picToNodes } from './pic'
import { autoLayoutTables } from './layout'
import { measureTable } from './render'
import { EX_BASE, EX_CHANGES } from './exampleSql'
import { GAPX, GAPY } from './theme'

const STORE = 'datamodellritare.v2'

export const PIC_EXAMPLE = `# Kolumner ritas från vänster till höger. Rutor med samma plats i sin kolumn hamnar på samma rad.
kolumn VEM
medlem: Medlem | lånar och reserverar böcker
bibliotekarie*: Bibliotekarie | registrerar lån och återlämning
admin: Administratör | hanterar kategorier

kolumn TABELL I DATABASEN
t_reservation: Reservation | BokId, MedlemId | status på reservationen
t_lan*: Lan | ExemplarId, MedlemId | ett lån per exemplar
t_kategori: Kategori | Namn | hur böcker grupperas

medlem -> t_reservation: reserverar
medlem -> t_lan: lånar
bibliotekarie => t_lan: registrerar
admin -> t_kategori: hanterar
`

export function newDiagram(type: DiagramType, name?: string): Diagram {
  return {
    id: uid(), name: name || (type === 'modell' ? 'Ny datamodell' : 'Ny bild'), type, title: '',
    mode: 'diff', colmode: 'all', onlyTouched: false, nodes: [], edges: [], sqlBase: '', sqlChanges: '', picText: '',
  }
}

/** Ritar upp SQL i diagrammet. Tabeller som redan finns behåller sin plats. */
export function applySql(d: Diagram, base: string, changes: string): { d: Diagram; warn: string[] } {
  const res = sqlToModel(base, changes)
  const oldTables = d.nodes.filter((n): n is TableNode => n.kind === 'table')
  const oldPos = new Map(oldTables.map(t => [lc(t.schema + '.' + t.name), t]))
  const keep = new Set<string>()
  const tables = res.tables.map(t => {
    const o = oldPos.get(lc(t.schema + '.' + t.name))
    if (o) { keep.add(t.id); return { ...t, id: o.id, x: o.x, y: o.y } }
    return t
  })
  // FK pekar på nya id:n, byt till de gamla där tabellen fanns
  const remap = new Map(res.tables.map((t, i) => [t.id, tables[i].id]))
  const fks = res.fks.map(f => ({ ...f, from: remap.get(f.from)!, to: remap.get(f.to)! }))
  const others = d.nodes.filter(n => n.kind !== 'table')
  const otherEdges = d.edges.filter(e => e.kind !== 'fk')
  let next: Diagram = { ...d, textSynced: true, sqlBase: base, sqlChanges: changes, nodes: [...others, ...tables], edges: [...otherEdges, ...fks] }
  const fresh = new Set(tables.filter(t => !keep.has(t.id)).map(t => t.id))
  if (fresh.size && keep.size === 0) next = autoLayoutTables(next)
  else if (fresh.size) {
    // Nya tabeller läggs i kolumner till höger om de befintliga
    let maxX = 0
    next.nodes.forEach(n => { if (n.kind === 'table' && !fresh.has(n.id)) maxX = Math.max(maxX, n.x + measureTable(next, n).w) })
    let x = maxX + GAPX, y = 0, colW = 0
    next = {
      ...next, nodes: next.nodes.map(n => {
        if (!fresh.has(n.id) || n.kind !== 'table') return n
        const g = measureTable(next, n)
        if (y > 0 && y + g.h > 900) { x += colW + GAPX; y = 0; colW = 0 }
        const p = { x, y }
        y += g.h + GAPY; colW = Math.max(colW, g.w)
        return { ...n, ...p }
      }),
    }
  }
  return { d: next, warn: res.warn }
}

/** Ritar upp textformatet i diagrammet. Rutor med samma id behåller sin plats. */
export function applyPic(d: Diagram, text: string, keepPos = true): { d: Diagram; warn: string[] } {
  const res = picToNodes(text, d.nodes, keepPos)
  const others = d.nodes.filter(n => n.kind === 'table')
  const otherEdges = d.edges.filter(e => e.kind === 'fk')
  return { d: { ...d, textSynced: true, picText: text, nodes: [...others, ...res.nodes], edges: [...otherEdges, ...res.edges] }, warn: res.warn }
}

function exampleProject(): Project {
  const m = applySql({ ...newDiagram('modell', 'Bibliotek'), title: 'Bibliotek – exempel' }, EX_BASE, EX_CHANGES).d
  const b = applyPic({ ...newDiagram('bild', 'Vem gör vad'), title: 'Vem gör vad i biblioteket' }, PIC_EXAMPLE).d
  return { version: 2, diagrams: [m, b], activeId: m.id, theme: 'auto', grid: true }
}

/** Läser projektfiler från det gamla verktyget (v1.html). */
export function fromLegacy(o: Record<string, unknown>): Project | null {
  if (typeof o.base !== 'string') return null
  const S = o as { base: string; changes?: string; pos?: Record<string, { x: number; y: number }>; ov?: Record<string, string>; tov?: Record<string, string>; hidden?: Record<string, boolean>; title?: string; kind?: string; pic?: string; ppos?: Record<string, { x: number; y: number }>; mode?: Diagram['mode']; colmode?: Diagram['colmode']; onlyTouched?: boolean; theme?: Project['theme']; grid?: boolean }
  let m = applySql({ ...newDiagram('modell', S.title || 'Datamodell'), title: S.title || '', mode: S.mode || 'diff', colmode: S.colmode || 'all', onlyTouched: !!S.onlyTouched }, S.base, S.changes || '').d
  m = {
    ...m,
    nodes: m.nodes.filter(n => !(n.kind === 'table' && S.hidden?.[lc(n.name)])).map(n => {
      if (n.kind !== 'table') return n
      const k = lc(n.name), p = S.pos?.[k], tst = S.tov?.[k]
      return {
        ...n, ...(p || {}), status: (tst as TableNode['status']) || n.status,
        columns: n.columns.map(c => { const st = S.ov?.[k + '.' + lc(c.name)]; return st ? { ...c, status: st as typeof c.status } : c }),
      }
    }),
  }
  const ds: Diagram[] = [m]
  if (S.pic && S.pic.trim()) {
    let b = applyPic({ ...newDiagram('bild', 'Bild'), title: S.kind === 'bild' ? S.title || '' : '' }, S.pic).d
    b = { ...b, nodes: b.nodes.map(n => n.kind === 'box' && S.ppos?.[n.key] ? { ...n, ...S.ppos[n.key] } : n) }
    ds.push(b)
  }
  return { version: 2, diagrams: ds, activeId: (S.kind === 'bild' && ds[1] ? ds[1] : ds[0]).id, theme: S.theme || 'auto', grid: S.grid ?? true }
}

export function parseProject(text: string): Project | null {
  try {
    const o = JSON.parse(text)
    if (o && o.version === 2 && Array.isArray(o.diagrams) && o.diagrams.length) return o as Project
    return fromLegacy(o)
  } catch { return null }
}

function load(): Project {
  try { const v = localStorage.getItem(STORE); if (v) { const p = parseProject(v); if (p) return p } } catch { /* lagring saknas */ }
  return exampleProject()
}

const LIMIT = 100

export function useProject() {
  const [project, setProjectState] = useState<Project>(load)
  const past = useRef<Project[]>([])
  const future = useRef<Project[]>([])
  const [, bump] = useState(0)
  const cur = useRef(project)
  cur.current = project

  useEffect(() => {
    const t = setTimeout(() => { try { localStorage.setItem(STORE, JSON.stringify(project)) } catch { /* full eller saknas */ } }, 300)
    return () => clearTimeout(t)
  }, [project])

  const checkpoint = useCallback(() => {
    past.current.push(cur.current)
    if (past.current.length > LIMIT) past.current.shift()
    future.current = []
    bump(n => n + 1)
  }, [])

  /** Ändrar projektet. history = false används medan man drar, efter ett checkpoint. */
  const setProject = useCallback((fn: (p: Project) => Project, history = true) => {
    if (history) checkpoint()
    setProjectState(p => fn(p))
  }, [checkpoint])

  const updateDiagram = useCallback((fn: (d: Diagram) => Diagram, history = true) => {
    setProject(p => ({ ...p, diagrams: p.diagrams.map(d => d.id === p.activeId ? fn(d) : d) }), history)
  }, [setProject])

  const undo = useCallback(() => {
    const prev = past.current.pop(); if (!prev) return
    future.current.push(cur.current); setProjectState(prev)
  }, [])
  const redo = useCallback(() => {
    const nxt = future.current.pop(); if (!nxt) return
    past.current.push(cur.current); setProjectState(nxt)
  }, [])

  const diagram = project.diagrams.find(d => d.id === project.activeId) || project.diagrams[0]
  return {
    project, diagram, setProject, updateDiagram, checkpoint, undo, redo,
    canUndo: past.current.length > 0, canRedo: future.current.length > 0,
    resetExample: () => setProject(() => exampleProject()),
  }
}

/* ---------- Hjälpare för att ändra noder och linjer ---------- */
export function patchNode(d: Diagram, id: string, patch: Partial<DNode>): Diagram {
  return { ...d, nodes: d.nodes.map(n => n.id === id ? ({ ...n, ...patch } as DNode) : n) }
}
export function patchEdge(d: Diagram, id: string, patch: Partial<DEdge>): Diagram {
  return { ...d, edges: d.edges.map(e => e.id === id ? ({ ...e, ...patch } as DEdge) : e) }
}
export function removeItems(d: Diagram, nodeIds: Set<string>, edgeIds: Set<string>): Diagram {
  return {
    ...d,
    nodes: d.nodes.filter(n => !nodeIds.has(n.id)),
    edges: d.edges.filter(e => !edgeIds.has(e.id) && !nodeIds.has(e.from) && !nodeIds.has(e.to)),
  }
}
export function newArrow(from: string, to: string): ArrowEdge {
  return { id: uid(), kind: 'arrow', from, to, label: '', style: 'n' }
}
