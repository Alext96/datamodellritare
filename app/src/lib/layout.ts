// Automatisk placering av tabeller: föräldrar till vänster, barn till höger (samma regel som tidigare).
import type { Diagram, TableNode } from './types'
import { GAPX, GAPY } from './theme'
import { measureTable, edgeVisible } from './render'

export function autoLayoutTables(d: Diagram, only?: Set<string>): Diagram {
  const tables = d.nodes.filter((n): n is TableNode => n.kind === 'table')
  const size: Record<string, { w: number; h: number }> = {}
  tables.forEach(t => { size[t.id] = measureTable(d, t) })
  const keys = tables.map(t => t.id)
  const set = new Set(keys)
  const parents: Record<string, Set<string>> = {}, children: Record<string, Set<string>> = {}
  keys.forEach(k => { parents[k] = new Set(); children[k] = new Set() })
  d.edges.forEach(f => {
    if (f.kind === 'fk' && f.from !== f.to && set.has(f.from) && set.has(f.to) && edgeVisible(d, f)) { parents[f.from].add(f.to); children[f.to].add(f.from) }
  })
  const lvl: Record<string, number> = {}, visiting = new Set<string>()
  const L = (k: string): number => {
    if (lvl[k] != null) return lvl[k]
    if (visiting.has(k)) return 0
    visiting.add(k)
    let v = 0
    parents[k].forEach(p => { v = Math.max(v, L(p) + 1) })
    visiting.delete(k)
    return (lvl[k] = v)
  }
  keys.forEach(L)
  const levels: string[][] = []
  keys.forEach(k => { (levels[lvl[k]] = levels[lvl[k]] || []).push(k) })
  const nameOf = (k: string) => tables.find(t => t.id === k)!.name
  const order: Record<string, number> = {}
  levels.forEach((ks, i) => {
    if (!ks) return
    if (i === 0) ks.sort((a, b) => children[b].size - children[a].size || nameOf(a).localeCompare(nameOf(b)))
    else {
      const bary = (k: string) => { const ps = [...parents[k]].filter(p => order[p] != null); return ps.length ? ps.reduce((s, p) => s + order[p], 0) / ps.length : 999 }
      ks.sort((a, b) => bary(a) - bary(b) || nameOf(a).localeCompare(nameOf(b)))
    }
    ks.forEach((k, j) => { order[k] = j })
  })
  const totalH = keys.reduce((s, k) => s + size[k].h + GAPY, 0)
  const maxTable = Math.max(0, ...keys.map(k => size[k].h))
  const MAXH = Math.max(720, maxTable + GAPY, Math.sqrt(totalH * 900) * 0.9)
  const pos: Record<string, { x: number; y: number }> = {}
  let x = 0
  levels.forEach(ks => {
    if (!ks) return
    let y = 0, colW = 0
    ks.forEach(k => {
      const g = size[k]
      if (y > 0 && y + g.h > MAXH) { x += colW + GAPX; y = 0; colW = 0 }
      pos[k] = { x, y }
      y += g.h + GAPY
      colW = Math.max(colW, g.w)
    })
    x += colW + GAPX
  })
  return { ...d, nodes: d.nodes.map(n => pos[n.id] && (!only || only.has(n.id)) ? { ...n, ...pos[n.id] } : n) }
}
