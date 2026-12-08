// Egenskaper för det som är markerat. Inget markerat = diagrammets inställningar.
import type { ReactNode } from 'react'
import { ArrowDown, ArrowLeftRight, ArrowUp, Plus, Trash2, KeyRound, Ruler } from 'lucide-react'
import type { ArrowEdge, BoxNode, ColStatus, Column, Diagram, FkEdge, FkStatus, LabelNode, TableNode, TableStatus } from '@/lib/types'
import { uid } from '@/lib/types'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { Label } from '@/components/ui/label'
import { NativeSelect } from '@/components/ui/select'
import { Segmented } from '@/components/ui/segmented'
import { cn } from '@/lib/utils'

interface Props {
  d: Diagram
  sel: { nodes: Set<string>; edges: Set<string> }
  /** Ändring utan ny ångra-punkt. Anropa begin() först (görs vid fokus). */
  edit: (fn: (d: Diagram) => Diagram, history?: boolean) => void
  begin: () => void
  onDelete: () => void
}

function Field({ label, children, className }: { label: string; children: ReactNode; className?: string }) {
  return <div className={cn('grid gap-1', className)}><span className="text-xs font-medium text-muted-foreground">{label}</span>{children}</div>
}
function Section({ title, children }: { title: string; children: ReactNode }) {
  return <section className="grid gap-3 border-b px-4 py-4 last:border-b-0"><h2 className="text-[13px] font-semibold">{title}</h2>{children}</section>
}

const COL_ST: { value: ColStatus; label: string }[] = [
  { value: 'base', label: 'Oförändrad' }, { value: 'add', label: 'Ny' }, { value: 'del', label: 'Tas bort' }, { value: 'chg', label: 'Ändrad' },
]
const TABLE_ST: { value: TableStatus; label: string }[] = [
  { value: 'same', label: 'Finns' }, { value: 'new', label: 'Ny' }, { value: 'drop', label: 'Tas bort' },
]
const FK_ST: { value: FkStatus; label: string }[] = [
  { value: 'base', label: 'Befintlig FK' }, { value: 'add', label: 'Ny FK' }, { value: 'del', label: 'FK tas bort' }, { value: 'logic', label: 'Koppling utan FK' },
]
const COL_TINT: Record<ColStatus, string> = { base: '', add: 'bg-emerald-500/10', del: 'bg-red-500/10', chg: 'bg-amber-500/10' }

export function Inspector({ d, sel, edit, begin, onDelete }: Props) {
  const n = sel.nodes.size + sel.edges.size
  const set = (fn: (d: Diagram) => Diagram) => edit(fn, false)
  const f = { onFocus: begin }

  if (n === 0) return <DiagramSettings d={d} set={set} f={f} edit={edit} />
  if (n > 1) {
    return (
      <Section title={`${n} markerade`}>
        <p className="text-xs text-muted-foreground">Dra för att flytta alla. Shift-klicka för att lägga till eller ta bort från markeringen.</p>
        <Button variant="destructive" size="sm" onClick={onDelete}><Trash2 />Ta bort markerade</Button>
      </Section>
    )
  }
  const nodeId = [...sel.nodes][0], edgeId = [...sel.edges][0]
  const node = d.nodes.find(x => x.id === nodeId)
  const edge = d.edges.find(x => x.id === edgeId)
  const pn = (patch: object) => set(dd => ({ ...dd, nodes: dd.nodes.map(x => x.id === nodeId ? { ...x, ...patch } as typeof x : x) }))
  const pe = (patch: object) => set(dd => ({ ...dd, edges: dd.edges.map(x => x.id === edgeId ? { ...x, ...patch } as typeof x : x) }))
  const del = <Button variant="destructive" size="sm" onClick={onDelete} className="justify-self-start"><Trash2 />Ta bort</Button>

  if (node?.kind === 'table') return <TableEditor t={node} pn={pn} f={f} begin={begin} del={del} />
  if (node?.kind === 'box') {
    const b = node as BoxNode
    return (
      <Section title="Ruta">
        <Field label="Rubrik"><Input value={b.title} {...f} onChange={e => pn({ title: e.target.value })} /></Field>
        <Field label="Rader under rubriken, en per rad">
          <Textarea className="h-24 font-sans text-[13px] whitespace-pre-wrap" value={b.lines.join('\n')} {...f} onChange={e => pn({ lines: e.target.value.split('\n') })} />
        </Field>
        <Label><input type="checkbox" checked={b.highlight} onChange={e => edit(dd => ({ ...dd, nodes: dd.nodes.map(x => x.id === nodeId ? { ...x, highlight: e.target.checked } as BoxNode : x) }))} />Framhävd</Label>
        <Field label="Id i textformatet"><Input value={b.key} {...f} onChange={e => pn({ key: e.target.value.replace(/\s+/g, '_') })} /></Field>
        <div className="grid grid-cols-2 gap-2">
          <Field label="Bredd"><Input type="number" value={b.w ?? ''} placeholder="auto" {...f} onChange={e => pn({ w: e.target.value ? +e.target.value : undefined })} /></Field>
          <Field label="Höjd"><Input type="number" value={b.h ?? ''} placeholder="auto" {...f} onChange={e => pn({ h: e.target.value ? +e.target.value : undefined })} /></Field>
        </div>
        <Button variant="outline" size="sm" className="justify-self-start" onClick={() => edit(dd => ({ ...dd, nodes: dd.nodes.map(x => x.id === nodeId ? { ...x, w: undefined, h: undefined } as BoxNode : x) }))}><Ruler />Anpassa storlek efter texten</Button>
        {del}
      </Section>
    )
  }
  if (node?.kind === 'label') {
    return (
      <Section title="Text">
        <Field label="Text"><Input value={(node as LabelNode).text} {...f} onChange={e => pn({ text: e.target.value })} /></Field>
        <p className="text-xs text-muted-foreground">Används som rubrik över en kolumn med rutor.</p>
        {del}
      </Section>
    )
  }
  if (edge?.kind === 'fk') {
    const e = edge as FkEdge
    const a = d.nodes.find(x => x.id === e.from) as TableNode | undefined, b = d.nodes.find(x => x.id === e.to) as TableNode | undefined
    if (!a || !b) return null
    return (
      <Section title="Relation">
        <Field label="Typ"><NativeSelect value={e.status} {...f} onChange={ev => pe({ status: ev.target.value })}>{FK_ST.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}</NativeSelect></Field>
        <Field label={`Från ${a.name} (∞)`}>
          <NativeSelect value={e.fromCol} {...f} onChange={ev => pe({ fromCol: ev.target.value })}>{a.columns.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</NativeSelect>
        </Field>
        <Field label={`Till ${b.name} (nyckel)`}>
          <NativeSelect value={e.toCol} {...f} onChange={ev => pe({ toCol: ev.target.value })}>{b.columns.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</NativeSelect>
        </Field>
        {del}
      </Section>
    )
  }
  if (edge?.kind === 'arrow') {
    const e = edge as ArrowEdge
    return (
      <Section title="Pil">
        <Field label="Text vid pilen"><Input value={e.label} {...f} onChange={ev => pe({ label: ev.target.value })} /></Field>
        <Field label="Stil">
          <Segmented label="Stil" value={e.style} onChange={v => edit(dd => ({ ...dd, edges: dd.edges.map(x => x.id === edgeId ? { ...x, style: v } as ArrowEdge : x) }))}
            options={[{ value: 'n', label: 'Vanlig' }, { value: 'hi', label: 'Framhävd' }, { value: 'dash', label: 'Streckad' }]} />
        </Field>
        <Button variant="outline" size="sm" className="justify-self-start" onClick={() => edit(dd => ({ ...dd, edges: dd.edges.map(x => x.id === edgeId ? { ...x, from: e.to, to: e.from } as ArrowEdge : x) }))}><ArrowLeftRight />Vänd pilen</Button>
        {del}
      </Section>
    )
  }
  return null
}

function DiagramSettings({ d, set, f, edit }: { d: Diagram; set: (fn: (d: Diagram) => Diagram) => void; f: { onFocus: () => void }; edit: Props['edit'] }) {
  return (
    <Section title="Diagram">
      <Field label="Namn i listan"><Input value={d.name} {...f} onChange={e => set(dd => ({ ...dd, name: e.target.value }))} /></Field>
      <Field label="Rubrik på bilden"><Input value={d.title} placeholder="Ingen rubrik" {...f} onChange={e => set(dd => ({ ...dd, title: e.target.value }))} /></Field>
      {d.type === 'modell' && (
        <>
          <Field label="Visa">
            <Segmented label="Visa" value={d.mode} onChange={v => edit(dd => ({ ...dd, mode: v }))}
              options={[{ value: 'diff', label: 'Ändringar' }, { value: 'fore', label: 'Före' }, { value: 'efter', label: 'Efter' }]} />
          </Field>
          <Field label="Kolumner">
            <NativeSelect value={d.colmode} onChange={e => edit(dd => ({ ...dd, colmode: e.target.value as Diagram['colmode'] }))}>
              <option value="all">Alla</option><option value="keys">Nycklar och ändringar</option>
            </NativeSelect>
          </Field>
          <Label><input type="checkbox" checked={d.onlyTouched} onChange={e => edit(dd => ({ ...dd, onlyTouched: e.target.checked }))} />Bara berörda tabeller</Label>
        </>
      )}
      <div className="grid gap-1.5 text-xs text-muted-foreground">
        <p className="font-medium text-foreground">Så ritar du</p>
        <p>Lägg till tabeller, rutor och text med knapparna uppe till höger på ritytan.</p>
        <p>Dra från en punkt på en tabellrad till en rad i en annan tabell för att skapa en relation. Dra mellan rutor för att skapa en pil.</p>
        <p>Klicka på något för att ändra det här. Delete tar bort. Ctrl+Z ångrar.</p>
      </div>
    </Section>
  )
}

function TableEditor({ t, pn, f, begin, del }: { t: TableNode; pn: (p: object) => void; f: { onFocus: () => void }; begin: () => void; del: ReactNode }) {
  const setCols = (cols: Column[]) => pn({ columns: cols })
  const pc = (id: string, patch: Partial<Column>) => setCols(t.columns.map(c => c.id === id ? { ...c, ...patch } : c))
  const move = (i: number, dir: -1 | 1) => {
    const j = i + dir; if (j < 0 || j >= t.columns.length) return
    begin(); const cols = t.columns.slice(); [cols[i], cols[j]] = [cols[j], cols[i]]; setCols(cols)
  }
  return (
    <>
      <Section title="Tabell">
        <div className="grid grid-cols-[90px_1fr] gap-2">
          <Field label="Schema"><Input value={t.schema} {...f} onChange={e => pn({ schema: e.target.value })} /></Field>
          <Field label="Namn"><Input value={t.name} {...f} onChange={e => pn({ name: e.target.value })} /></Field>
        </div>
        <Field label="Status">
          <Segmented label="Status" value={t.status} onChange={v => { begin(); pn({ status: v }) }} options={TABLE_ST} />
        </Field>
        {del}
      </Section>
      <Section title={`Kolumner (${t.columns.length})`}>
        <div className="grid gap-2">
          {t.columns.map((c, i) => (
            <div key={c.id} className={cn('grid gap-1.5 rounded-md border p-2', COL_TINT[c.status])}>
              <div className="grid grid-cols-[1fr_104px] gap-1.5">
                <Input aria-label="Kolumnnamn" value={c.name} {...f} onChange={e => pc(c.id, { name: e.target.value })} className="font-medium" />
                <Input aria-label="Datatyp" value={c.type} {...f} onChange={e => pc(c.id, { type: e.target.value })} className="font-mono text-xs" />
              </div>
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
                <Label><input type="checkbox" checked={c.pk} onChange={e => { begin(); pc(c.id, { pk: e.target.checked, ...(e.target.checked ? { nullable: false } : {}) }) }} /><KeyRound className="size-3.5" />PK</Label>
                <Label><input type="checkbox" checked={c.nullable} onChange={e => { begin(); pc(c.id, { nullable: e.target.checked }) }} />Null</Label>
                <NativeSelect aria-label="Status" value={c.status} className="h-7 w-auto text-xs" onChange={e => { begin(); pc(c.id, { status: e.target.value as ColStatus, ...(e.target.value === 'chg' && !c.oldType ? { oldType: c.type, oldNullable: c.nullable } : {}) }) }}>
                  {COL_ST.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
                </NativeSelect>
                <span className="ml-auto flex gap-0.5">
                  <Button variant="ghost" size="icon" className="size-7" aria-label="Flytta upp" onClick={() => move(i, -1)}><ArrowUp /></Button>
                  <Button variant="ghost" size="icon" className="size-7" aria-label="Flytta ned" onClick={() => move(i, 1)}><ArrowDown /></Button>
                  <Button variant="ghost" size="icon" className="size-7 text-destructive" aria-label="Ta bort kolumnen" onClick={() => { begin(); setCols(t.columns.filter(x => x.id !== c.id)) }}><Trash2 /></Button>
                </span>
              </div>
              {c.status === 'chg' && (
                <div className="grid grid-cols-[1fr_auto] items-center gap-2">
                  <Input aria-label="Typ före ändringen" value={c.oldType ?? ''} placeholder="Typ före" {...f} onChange={e => pc(c.id, { oldType: e.target.value })} className="font-mono text-xs" />
                  <Label><input type="checkbox" checked={!!c.oldNullable} onChange={e => { begin(); pc(c.id, { oldNullable: e.target.checked }) }} />Null före</Label>
                </div>
              )}
            </div>
          ))}
        </div>
        <Button variant="outline" size="sm" className="justify-self-start" onClick={() => {
          begin()
          setCols([...t.columns, { id: uid(), name: 'NyKolumn', type: 'int', nullable: true, pk: false, status: t.status === 'new' ? 'base' : 'add' }])
        }}><Plus />Lägg till kolumn</Button>
      </Section>
    </>
  )
}
