// Ritytan. React Flow sköter flytt, zoom, markering och anslutningar.
// Noder och linjer ritas med samma SVG-funktioner som exporten.
import { createContext, memo, useContext, useMemo, useRef } from 'react'
import {
  Background, BackgroundVariant, ConnectionMode, Handle, NodeResizer, Panel, Position, ReactFlow, ViewportPortal, useReactFlow,
  type Connection, type Edge, type EdgeProps, type Node, type NodeChangeset, type EdgeChangeset, type NodeProps,
} from '@xyflow/react'
import { Box, Maximize, Table2, Type, Minus, Plus } from 'lucide-react'
import type { Diagram } from '@/lib/types'
import type { Colors } from '@/lib/theme'
import { COLHEADH, FONT_FAMILY, HEADH, MARGIN, ROWH, esc } from '@/lib/theme'
import { arrowMarkers, edgeGeoms, geoMap, legendSvg, nodeSvg, showLegend, type EdgeGeo, type Geo } from '@/lib/render'
import { Button } from '@/components/ui/button'

export type AddKind = 'table' | 'box' | 'label'

interface Ctx {
  C: Colors
  d: Diagram
  E: Record<string, EdgeGeo>
  onResizeStart: () => void
  onResize: (id: string, r: { x: number; y: number; width: number; height: number }) => void
}
const CanvasCtx = createContext<Ctx | null>(null)

type GeoNode = Node<{ geo: Geo }>

const hStyle = (top: number) => ({ top })

const TableNodeView = memo(function TableNodeView({ data }: NodeProps<GeoNode>) {
  const ctx = useContext(CanvasCtx)!
  const g = data.geo
  return (
    <div className="dm-node" style={{ width: g.w, height: g.h }}>
      <svg width={g.w} height={g.h} overflow="visible" fontFamily={FONT_FAMILY} dangerouslySetInnerHTML={{ __html: nodeSvg(ctx.C, ctx.d, g) }} />
      <Handle className="dm-handle" type="source" position={Position.Left} id="hdr|l" style={hStyle(HEADH / 2)} />
      <Handle className="dm-handle" type="source" position={Position.Right} id="hdr|r" style={hStyle(HEADH / 2)} />
      {(g.rows || []).map((r, i) => {
        const top = HEADH + COLHEADH + i * ROWH + ROWH / 2
        return [
          <Handle key={r.id + 'l'} className="dm-handle" type="source" position={Position.Left} id={r.id + '|l'} style={hStyle(top)} />,
          <Handle key={r.id + 'r'} className="dm-handle" type="source" position={Position.Right} id={r.id + '|r'} style={hStyle(top)} />,
        ]
      })}
    </div>
  )
})

const BoxNodeView = memo(function BoxNodeView({ id, data, selected }: NodeProps<GeoNode>) {
  const ctx = useContext(CanvasCtx)!
  const g = data.geo
  return (
    <>
      <NodeResizer isVisible={!!selected} minWidth={80} minHeight={40} lineStyle={{ borderColor: 'transparent' }}
        handleStyle={{ width: 8, height: 8, borderRadius: 2, background: 'var(--card)', border: '1.5px solid var(--ring)' }}
        onResizeStart={ctx.onResizeStart} onResize={(_, p) => ctx.onResize(id, p)} />
      <div className="dm-node" style={{ width: g.w, height: g.h, borderRadius: 8 }}>
        <svg width={g.w} height={g.h} overflow="visible" fontFamily={FONT_FAMILY} dangerouslySetInnerHTML={{ __html: nodeSvg(ctx.C, ctx.d, g) }} />
        <Handle className="dm-handle" type="source" position={Position.Top} id="t" />
        <Handle className="dm-handle" type="source" position={Position.Right} id="r" />
        <Handle className="dm-handle" type="source" position={Position.Bottom} id="b" />
        <Handle className="dm-handle" type="source" position={Position.Left} id="l" />
      </div>
    </>
  )
})

const LabelNodeView = memo(function LabelNodeView({ data }: NodeProps<GeoNode>) {
  const ctx = useContext(CanvasCtx)!
  const g = data.geo
  return (
    <div className="dm-node" style={{ width: g.w, height: g.h }}>
      <svg width={g.w} height={g.h} overflow="visible" fontFamily={FONT_FAMILY} dangerouslySetInnerHTML={{ __html: nodeSvg(ctx.C, ctx.d, g) }} />
      <Handle type="source" position={Position.Left} id="x" style={{ opacity: 0, pointerEvents: 'none' }} isConnectable={false} />
    </div>
  )
})

function GeomEdge({ id }: EdgeProps) {
  const ctx = useContext(CanvasCtx)!
  const g = ctx.E[id]
  if (!g) return null
  return (
    <g>
      <path className="dm-sel" d={g.hit} fill="none" stroke="transparent" strokeWidth={7} />
      <g dangerouslySetInnerHTML={{ __html: g.svg }} />
      <path d={g.hit} fill="none" stroke="transparent" strokeWidth={14} className="react-flow__edge-interaction" />
    </g>
  )
}

const nodeTypes = { table: TableNodeView, box: BoxNodeView, label: LabelNodeView }
const edgeTypes = { geom: GeomEdge }

export interface CanvasProps {
  d: Diagram
  C: Colors
  dark: boolean
  grid: boolean
  sel: { nodes: Set<string>; edges: Set<string> }
  onSelect: (nodes: Set<string>, edges: Set<string>) => void
  onDragStart: () => void
  onMove: (moves: { id: string; x: number; y: number }[]) => void
  onResizeStart: () => void
  onResize: (id: string, r: { x: number; y: number; width: number; height: number }) => void
  onConnect: (c: Connection) => void
  onRemove: (nodes: Set<string>, edges: Set<string>) => void
  onAdd: (kind: AddKind, pos: { x: number; y: number }) => void
}

export function Canvas(p: CanvasProps) {
  const { d, C } = p
  const rf = useReactFlow()
  const G = useMemo(() => geoMap(d), [d])
  const E = useMemo(() => edgeGeoms(C, d, G), [C, d, G])

  const nodes: GeoNode[] = useMemo(() => Object.values(G).map(g => ({
    id: g.id, type: g.node.kind, position: { x: g.x, y: g.y }, width: g.w, height: g.h,
    data: { geo: g }, selected: p.sel.nodes.has(g.id),
  })), [G, p.sel.nodes])
  const edges: Edge[] = useMemo(() => d.edges.filter(e => E[e.id]).map(e => ({
    id: e.id, source: e.from, target: e.to, type: 'geom', selected: p.sel.edges.has(e.id),
  })), [d.edges, E, p.sel.edges])

  // Rubrik och teckenförklaring ligger ovanför ritningen, som i exporten
  const head = useMemo(() => {
    const gs = Object.values(G)
    const minX = gs.length ? Math.min(...gs.map(g => g.x)) : 0
    const minY = gs.length ? Math.min(...gs.map(g => g.y)) : 0
    const legend = showLegend(d)
    const top = (d.title ? 56 : MARGIN) + (legend ? 34 : 0)
    let svg = ''
    if (d.title) svg += `<text x="0" y="${34 - MARGIN}" font-size="18" font-weight="600" fill="${C.text}">${esc(d.title)}</text>`
    if (legend) svg += legendSvg(C, d, 0, (d.title ? 64 : 30) - MARGIN)
    return { x: minX, y: minY - top + MARGIN, svg, h: top - MARGIN }
  }, [G, d, C])

  const dragging = useRef(false)
  const onNodesChange = (changes: NodeChangeset<GeoNode>) => {
    const moves: { id: string; x: number; y: number }[] = []
    let selChanged = false
    const ns = new Set(p.sel.nodes)
    const removed = new Set<string>()
    for (const c of changes) {
      if (c.type === 'position' && c.position) {
        if (c.dragging && !dragging.current) { dragging.current = true; p.onDragStart() }
        if (!c.dragging) dragging.current = false
        moves.push({ id: c.id, x: Math.round(c.position.x), y: Math.round(c.position.y) })
      } else if (c.type === 'select') {
        selChanged = true
        if (c.selected) ns.add(c.id); else ns.delete(c.id)
      } else if (c.type === 'remove') removed.add(c.id)
    }
    if (moves.length) p.onMove(moves)
    if (removed.size) p.onRemove(removed, new Set())
    else if (selChanged) p.onSelect(ns, p.sel.edges)
  }
  const onEdgesChange = (changes: EdgeChangeset<Edge>) => {
    let selChanged = false
    const es = new Set(p.sel.edges)
    const removed = new Set<string>()
    for (const c of changes) {
      if (c.type === 'select') { selChanged = true; if (c.selected) es.add(c.id); else es.delete(c.id) }
      else if (c.type === 'remove') removed.add(c.id)
    }
    if (removed.size) p.onRemove(new Set(), removed)
    else if (selChanged) p.onSelect(p.sel.nodes, es)
  }

  const addAtCenter = (kind: AddKind) => {
    const el = document.querySelector('.react-flow') as HTMLElement | null
    const r = el?.getBoundingClientRect()
    const pos = rf.screenToFlowPosition({ x: (r?.left ?? 0) + (r?.width ?? 800) / 2 - 100, y: (r?.top ?? 0) + (r?.height ?? 600) / 2 - 50 })
    p.onAdd(kind, { x: Math.round(pos.x), y: Math.round(pos.y) })
  }

  const ctx: Ctx = { C, d, E, onResizeStart: p.onResizeStart, onResize: p.onResize }

  return (
    <CanvasCtx.Provider value={ctx}>
      <svg width="0" height="0" style={{ position: 'absolute' }} aria-hidden="true"><defs dangerouslySetInnerHTML={{ __html: arrowMarkers(C) }} /></svg>
      <ReactFlow
        nodes={nodes} edges={edges} nodeTypes={nodeTypes} edgeTypes={edgeTypes}
        onNodesChange={onNodesChange} onEdgesChange={onEdgesChange} onConnect={p.onConnect}
        connectionMode={ConnectionMode.Loose} deleteKeyCode={['Delete', 'Backspace']} multiSelectionKeyCode={['Shift', 'Control', 'Meta']}
        minZoom={0.15} maxZoom={3} snapToGrid snapGrid={[5, 5]}
        elevateEdgesOnSelect={false} style={{ background: C.canvas }} proOptions={{ hideAttribution: true }}
        connectionLineStyle={{ stroke: C.accent, strokeWidth: 1.6 }}
        fitView fitViewOptions={{ padding: 0.12, maxZoom: 1 }}
      >
        {p.grid && <Background variant={BackgroundVariant.Lines} gap={20} color={C.grid} lineWidth={1} />}
        {head.svg && (
          <ViewportPortal>
            <div style={{ position: 'absolute', transform: `translate(${head.x}px, ${head.y}px)`, pointerEvents: 'none' }}>
              <svg width={1000} height={head.h} overflow="visible" fontFamily={FONT_FAMILY} style={{ display: 'block' }} dangerouslySetInnerHTML={{ __html: head.svg }} />
            </div>
          </ViewportPortal>
        )}
        <Panel position="top-right" className="flex gap-1 rounded-md border bg-card p-1 shadow-sm">
          <Button variant="ghost" size="xs" onClick={() => addAtCenter('table')} title="Lägg till tabell"><Table2 />Tabell</Button>
          <Button variant="ghost" size="xs" onClick={() => addAtCenter('box')} title="Lägg till ruta"><Box />Ruta</Button>
          <Button variant="ghost" size="xs" onClick={() => addAtCenter('label')} title="Lägg till rubriktext"><Type />Text</Button>
        </Panel>
        <Panel position="bottom-right" className="flex gap-1 rounded-md border bg-card p-1 shadow-sm">
          <Button variant="ghost" size="icon" onClick={() => rf.zoomOut()} aria-label="Zooma ut"><Minus /></Button>
          <Button variant="ghost" size="icon" onClick={() => rf.zoomIn()} aria-label="Zooma in"><Plus /></Button>
          <Button variant="ghost" size="icon" onClick={() => rf.fitView({ padding: 0.12, maxZoom: 1 })} aria-label="Visa allt"><Maximize /></Button>
        </Panel>
      </ReactFlow>
    </CanvasCtx.Provider>
  )
}
