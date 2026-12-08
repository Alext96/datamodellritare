import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { ReactFlowProvider, type Connection } from '@xyflow/react'
import { ClipboardCopy, Download, FolderOpen, LayoutGrid, PanelLeft, PanelRight, Redo2, Save, Undo2 } from 'lucide-react'
import type { BoxNode, Diagram, DNode, FkEdge, LabelNode, Project, TableNode } from '@/lib/types'
import { uid } from '@/lib/types'
import { DARK, LIGHT } from '@/lib/theme'
import { applyPic, applySql, newArrow, newDiagram, parseProject, removeItems, useProject } from '@/lib/store'
import { autoLayoutTables } from '@/lib/layout'
import { fullSvg } from '@/lib/render'
import { modelToSql } from '@/lib/sql'
import { nodesToPic } from '@/lib/pic'
import { Canvas, type AddKind } from '@/components/Canvas'
import { Inspector } from '@/components/Inspector'
import { Sidebar } from '@/components/Sidebar'
import { Button } from '@/components/ui/button'
import { NativeSelect } from '@/components/ui/select'
import { Label } from '@/components/ui/label'

type Sel = { nodes: Set<string>; edges: Set<string> }
const EMPTY: Sel = { nodes: new Set(), edges: new Set() }

function useDark(theme: Project['theme']) {
  const q = useMemo(() => window.matchMedia?.('(prefers-color-scheme: dark)'), [])
  const [sys, setSys] = useState(!!q?.matches)
  useEffect(() => {
    if (!q) return
    const h = () => setSys(q.matches)
    q.addEventListener('change', h)
    return () => q.removeEventListener('change', h)
  }, [q])
  const dark = theme === 'dark' || (theme === 'auto' && sys)
  useEffect(() => { document.documentElement.classList.toggle('dark', dark) }, [dark])
  return dark
}

function download(name: string, blob: Blob) {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob); a.download = name
  document.body.appendChild(a); a.click(); a.remove()
  setTimeout(() => URL.revokeObjectURL(a.href), 2000)
}
function svgToPng(svg: string, w: number, h: number, scale = 2): Promise<Blob> {
  return new Promise((resolve, reject) => {
    const img = new Image()
    img.onload = () => {
      const cv = document.createElement('canvas')
      cv.width = w * scale; cv.height = h * scale
      const c = cv.getContext('2d')!
      c.scale(scale, scale); c.drawImage(img, 0, 0)
      cv.toBlob(b => b ? resolve(b) : reject(new Error('Kunde inte skapa PNG')), 'image/png')
    }
    img.onerror = () => reject(new Error('Kunde inte läsa SVG'))
    img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg)
  })
}
const fileBase = (d: Diagram) => (d.title || d.name || 'diagram').replace(/[^\wåäöÅÄÖ\- ]+/g, '').trim().replace(/\s+/g, '_') || 'diagram'
const hasDiff = (d: Diagram) => d.nodes.some(n => n.kind === 'table' && (n.status !== 'same' || n.columns.some(c => c.status !== 'base'))) || d.edges.some(e => e.kind === 'fk' && e.status !== 'base')

export default function App() {
  const st = useProject()
  const { project, diagram: d, setProject, updateDiagram, checkpoint, undo, redo } = st
  const dark = useDark(project.theme)
  const C = dark ? DARK : LIGHT
  const [sel, setSel] = useState<Sel>(EMPTY)
  const [warn, setWarn] = useState<string[]>([])
  const [live, setLive] = useState(true)
  const [left, setLeft] = useState(true)
  const [right, setRight] = useState(true)
  const [toast, setToast] = useState('')
  const projFile = useRef<HTMLInputElement>(null)

  useEffect(() => { setSel(EMPTY); setWarn([]) }, [d.id])
  useEffect(() => { if (!toast) return; const t = setTimeout(() => setToast(''), 2600); return () => clearTimeout(t) }, [toast])

  /** Ändring gjord för hand: ritningen följer inte längre texten. */
  const edit = useCallback((fn: (d: Diagram) => Diagram, history = true) => {
    updateDiagram(dd => { const r = fn(dd); return r.nodes !== dd.nodes || r.edges !== dd.edges ? { ...r, textSynced: false } : r }, history)
  }, [updateDiagram])

  /* ---------- Text till ritning ---------- */
  const drawTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const drawNow = useCallback((history: boolean) => {
    updateDiagram(dd => {
      const r = dd.type === 'modell' ? applySql(dd, dd.sqlBase, dd.sqlChanges) : applyPic(dd, dd.picText)
      setWarn(r.warn)
      return r.d
    }, history)
  }, [updateDiagram])
  const onText = (patch: Partial<Pick<Diagram, 'sqlBase' | 'sqlChanges' | 'picText'>>) => {
    updateDiagram(dd => ({ ...dd, ...patch }), false)
    if (live && d.textSynced !== false) {
      if (drawTimer.current) clearTimeout(drawTimer.current)
      drawTimer.current = setTimeout(() => drawNow(false), 350)
    }
  }
  const onTextFromDrawing = () => {
    updateDiagram(dd => dd.type === 'modell'
      ? { ...dd, sqlBase: modelToSql(dd.nodes.filter((n): n is TableNode => n.kind === 'table'), dd.edges.filter((e): e is FkEdge => e.kind === 'fk')), sqlChanges: '', textSynced: true }
      : { ...dd, picText: nodesToPic(dd.nodes, dd.edges), textSynced: true })
    setToast(d.type === 'modell' ? 'SQL hämtad från ritningen' : 'Text hämtad från ritningen')
  }

  /* ---------- Ritytan ---------- */
  const onAdd = (kind: AddKind, pos: { x: number; y: number }) => {
    const id = uid()
    let node: DNode
    if (kind === 'table') {
      node = { id, kind: 'table', ...pos, schema: 'dbo', name: 'NyTabell', status: hasDiff(d) ? 'new' : 'same',
        columns: [{ id: uid(), name: 'Id', type: 'int', nullable: false, pk: true, status: 'base' }] } as TableNode
    } else if (kind === 'box') {
      const keys = new Set(d.nodes.filter((n): n is BoxNode => n.kind === 'box').map(n => n.key))
      let i = 1; while (keys.has('ruta' + i)) i++
      node = { id, kind: 'box', ...pos, key: 'ruta' + i, title: 'Ny ruta', lines: ['beskrivning'], highlight: false } as BoxNode
    } else node = { id, kind: 'label', ...pos, text: 'RUBRIK' } as LabelNode
    edit(dd => ({ ...dd, nodes: [...dd.nodes, node] }))
    setSel({ nodes: new Set([id]), edges: new Set() })
  }
  const onConnect = (c: Connection) => {
    const a = d.nodes.find(n => n.id === c.source), b = d.nodes.find(n => n.id === c.target)
    if (!a || !b || a.kind === 'label' || b.kind === 'label') return
    const id = uid()
    if (a.kind === 'table' && b.kind === 'table') {
      const colOf = (t: TableNode, h?: string | null) => {
        const cid = (h || '').split('|')[0]
        return t.columns.find(x => x.id === cid) || t.columns.find(x => x.pk) || t.columns[0]
      }
      const fc = colOf(a, c.sourceHandle), tc = colOf(b, c.targetHandle)
      if (!fc || !tc) return
      edit(dd => ({ ...dd, edges: [...dd.edges, { id, kind: 'fk', from: a.id, fromCol: fc.id, to: b.id, toCol: tc.id, status: hasDiff(dd) ? 'add' : 'base' }] }))
    } else {
      if (a.id === b.id) return
      const e = newArrow(a.id, b.id)
      edit(dd => ({ ...dd, edges: [...dd.edges, { ...e, id }] }))
    }
    setSel({ nodes: new Set(), edges: new Set([id]) })
  }
  const onRemove = (nodes: Set<string>, edges: Set<string>) => {
    edit(dd => removeItems(dd, nodes, edges))
    setSel(EMPTY)
  }
  const deleteSelected = () => onRemove(sel.nodes, sel.edges)

  const autoLayout = () => {
    if (d.type === 'modell') edit(dd => autoLayoutTables(dd))
    else updateDiagram(dd => applyPic(dd, nodesToPic(dd.nodes, dd.edges), false).d)
    setToast('Ordnat automatiskt')
  }

  /* ---------- Export och projekt ---------- */
  const exportSvg = () => { const r = fullSvg(C, d, project.grid); download(fileBase(d) + '.svg', new Blob(['<?xml version="1.0" encoding="UTF-8"?>\n' + r.svg], { type: 'image/svg+xml' })) }
  const exportPng = async () => { const r = fullSvg(C, d, project.grid); download(fileBase(d) + '.png', await svgToPng(r.svg, r.w, r.h)) }
  const copyPng = async () => {
    try {
      const r = fullSvg(C, d, project.grid)
      const blob = await svgToPng(r.svg, r.w, r.h)
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })])
      setToast('Bilden är kopierad. Klistra in den i Confluence med Ctrl+V.')
    } catch { setToast('Webbläsaren tillät inte att kopiera bilden. Använd Spara PNG.') }
  }
  const saveProject = () => {
    const name = (project.diagrams.length === 1 ? fileBase(d) : 'datamodellritare_projekt') + '.json'
    download(name, new Blob([JSON.stringify(project, null, 2)], { type: 'application/json' }))
  }
  const openProject = async (f?: File) => {
    if (!f) return
    const p = parseProject(await f.text())
    if (!p) { setToast('Filen gick inte att läsa som projekt.'); return }
    setProject(() => p)
    setToast(`Öppnade ${p.diagrams.length} diagram`)
  }

  /* ---------- Kortkommandon ---------- */
  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement
      if (t.closest('input, textarea, select, [contenteditable]')) return
      const mod = e.ctrlKey || e.metaKey
      if (mod && e.key.toLowerCase() === 'z' && !e.shiftKey) { e.preventDefault(); undo() }
      else if (mod && (e.key.toLowerCase() === 'y' || (e.key.toLowerCase() === 'z' && e.shiftKey))) { e.preventDefault(); redo() }
      else if (mod && e.key.toLowerCase() === 's') { e.preventDefault(); saveProject() }
    }
    window.addEventListener('keydown', h)
    return () => window.removeEventListener('keydown', h)
  })

  const pickDiagram = (id: string) => setProject(p => ({ ...p, activeId: id }), false)
  const addDiagram = (type: Diagram['type']) => { const nd = newDiagram(type); setProject(p => ({ ...p, diagrams: [...p.diagrams, nd], activeId: nd.id })) }
  const duplicate = () => {
    const copy: Diagram = JSON.parse(JSON.stringify(d)); copy.id = uid(); copy.name = d.name + ' (kopia)'
    setProject(p => ({ ...p, diagrams: [...p.diagrams, copy], activeId: copy.id }))
  }
  const deleteDiagram = () => setProject(p => {
    const ds = p.diagrams.filter(x => x.id !== d.id)
    return { ...p, diagrams: ds, activeId: ds[0].id }
  })

  return (
    <div className="flex h-full flex-col">
      <header className="flex flex-wrap items-center gap-x-2 gap-y-1.5 border-b bg-card px-3 py-2">
        <Button variant="ghost" size="icon" onClick={() => setLeft(v => !v)} aria-label="Visa eller dölj vänster panel" aria-pressed={left}><PanelLeft /></Button>
        <strong className="mr-2 text-[15px]">Datamodellritare</strong>
        <span className="mr-auto truncate text-muted-foreground">{d.name}</span>
        <Button variant="ghost" size="icon" onClick={undo} disabled={!st.canUndo} aria-label="Ångra (Ctrl+Z)" title="Ångra (Ctrl+Z)"><Undo2 /></Button>
        <Button variant="ghost" size="icon" onClick={redo} disabled={!st.canRedo} aria-label="Gör om (Ctrl+Y)" title="Gör om (Ctrl+Y)"><Redo2 /></Button>
        <Button variant="outline" size="sm" onClick={autoLayout}><LayoutGrid />Ordna automatiskt</Button>
        <Label className="ml-1">Tema
          <NativeSelect value={project.theme} className="w-auto" onChange={e => setProject(p => ({ ...p, theme: e.target.value as Project['theme'] }), false)}>
            <option value="auto">Som datorn</option><option value="dark">Mörkt</option><option value="light">Ljust</option>
          </NativeSelect>
        </Label>
        <Label><input type="checkbox" checked={project.grid} onChange={e => setProject(p => ({ ...p, grid: e.target.checked }), false)} />Rutnät</Label>
        <span className="mx-1 h-6 w-px bg-border" />
        <Button size="sm" onClick={copyPng}><ClipboardCopy />Kopiera bild</Button>
        <Button variant="outline" size="sm" onClick={exportPng}><Download />PNG</Button>
        <Button variant="outline" size="sm" onClick={exportSvg}><Download />SVG</Button>
        <span className="mx-1 h-6 w-px bg-border" />
        <Button variant="outline" size="sm" onClick={saveProject} title="Spara projekt (Ctrl+S)"><Save />Spara</Button>
        <Button variant="outline" size="sm" onClick={() => { if (projFile.current) { projFile.current.value = ''; projFile.current.click() } }}><FolderOpen />Öppna</Button>
        <Button variant="ghost" size="icon" onClick={() => setRight(v => !v)} aria-label="Visa eller dölj egenskaper" aria-pressed={right}><PanelRight /></Button>
      </header>
      <main className="flex min-h-0 flex-1">
        {left && (
          <aside className="w-[340px] shrink-0 border-r bg-card">
            <Sidebar project={project} d={d} warn={warn} live={live} setLive={setLive}
              onSelectDiagram={pickDiagram} onAddDiagram={addDiagram} onDuplicate={duplicate} onDeleteDiagram={deleteDiagram}
              onText={onText} onTextFocus={checkpoint} onDraw={() => drawNow(true)} onTextFromDrawing={onTextFromDrawing} />
          </aside>
        )}
        <div className="relative min-w-0 flex-1">
          <ReactFlowProvider key={d.id}>
            <Canvas d={d} C={C} dark={dark} grid={project.grid} sel={sel}
              onSelect={(n, e) => setSel({ nodes: n, edges: e })}
              onDragStart={checkpoint}
              onMove={moves => {
                const m = new Map(moves.map(x => [x.id, x]))
                updateDiagram(dd => ({ ...dd, nodes: dd.nodes.map(n => m.has(n.id) ? { ...n, x: m.get(n.id)!.x, y: m.get(n.id)!.y } : n) }), false)
              }}
              onResizeStart={checkpoint}
              onResize={(id, r) => updateDiagram(dd => ({ ...dd, nodes: dd.nodes.map(n => n.id === id ? { ...n, x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height) } as DNode : n) }), false)}
              onConnect={onConnect} onRemove={onRemove} onAdd={onAdd} />
          </ReactFlowProvider>
          {toast && <div role="status" className="pointer-events-none absolute bottom-4 left-1/2 -translate-x-1/2 rounded-md bg-foreground px-3 py-2 text-[13px] text-background shadow-lg">{toast}</div>}
        </div>
        {right && (
          <aside className="w-[320px] shrink-0 overflow-y-auto border-l bg-card">
            <Inspector d={d} sel={sel} edit={edit} begin={checkpoint} onDelete={deleteSelected} />
          </aside>
        )}
      </main>
      <input ref={projFile} type="file" accept=".json" hidden onChange={e => openProject(e.target.files?.[0])} />
    </div>
  )
}
