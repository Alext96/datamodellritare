// Vänster panel: diagrammen i projektet och texten som de kan ritas upp från.
import { useRef, useState } from 'react'
import { Copy, FileUp, Image, Plus, RefreshCw, Table2, Trash2, Wand2, ArrowDownToLine } from 'lucide-react'
import type { Diagram, Project } from '@/lib/types'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import { Label } from '@/components/ui/label'
import { cn } from '@/lib/utils'

interface Props {
  project: Project
  d: Diagram
  warn: string[]
  live: boolean
  setLive: (v: boolean) => void
  onSelectDiagram: (id: string) => void
  onAddDiagram: (type: Diagram['type']) => void
  onDuplicate: () => void
  onDeleteDiagram: () => void
  /** Text ändrad i rutan (ritas upp direkt om "Rita medan du skriver" är på) */
  onText: (patch: Partial<Pick<Diagram, 'sqlBase' | 'sqlChanges' | 'picText'>>) => void
  onTextFocus: () => void
  onDraw: () => void
  onTextFromDrawing: () => void
}

export function Sidebar(p: Props) {
  const { d } = p
  const fileRef = useRef<HTMLInputElement>(null)
  const target = useRef<'sqlBase' | 'sqlChanges'>('sqlBase')
  const [confirmDel, setConfirmDel] = useState(false)
  const stale = d.textSynced === false

  const openSql = (t: 'sqlBase' | 'sqlChanges') => { target.current = t; if (fileRef.current) { fileRef.current.value = ''; fileRef.current.click() } }
  const onFile = async (f?: File) => {
    if (!f) return
    const buf = await f.arrayBuffer()
    let text = new TextDecoder('utf-8').decode(buf)
    const u8 = new Uint8Array(buf)
    if (/\u0000/.test(text.slice(0, 200)) || (u8.length > 1 && u8[0] === 0xFF)) text = new TextDecoder('utf-16le').decode(buf)
    p.onTextFocus()
    p.onText({ [target.current]: text.replace(/^﻿/, '') })
  }

  return (
    <div className="flex h-full flex-col overflow-y-auto">
      <section className="grid gap-2 border-b px-4 py-4">
        <h2 className="text-[13px] font-semibold">Diagram i projektet</h2>
        <ul className="grid gap-0.5">
          {p.project.diagrams.map(x => (
            <li key={x.id}>
              <button type="button" onClick={() => { setConfirmDel(false); p.onSelectDiagram(x.id) }}
                className={cn('flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-[13px] outline-none focus-visible:ring-[3px] focus-visible:ring-ring/40',
                  x.id === d.id ? 'bg-primary/12 font-medium text-foreground' : 'hover:bg-accent')}>
                {x.type === 'modell' ? <Table2 className="size-4 shrink-0 text-muted-foreground" /> : <Image className="size-4 shrink-0 text-muted-foreground" />}
                <span className="truncate">{x.name || 'Namnlöst'}</span>
              </button>
            </li>
          ))}
        </ul>
        <div className="flex flex-wrap gap-1.5">
          <Button variant="outline" size="xs" onClick={() => p.onAddDiagram('modell')}><Plus />Datamodell</Button>
          <Button variant="outline" size="xs" onClick={() => p.onAddDiagram('bild')}><Plus />Bild</Button>
          <Button variant="ghost" size="xs" onClick={p.onDuplicate} title="Kopiera diagrammet"><Copy />Kopiera</Button>
          {p.project.diagrams.length > 1 && (
            confirmDel
              ? <Button variant="destructive" size="xs" onClick={() => { setConfirmDel(false); p.onDeleteDiagram() }}>Bekräfta borttagning</Button>
              : <Button variant="ghost" size="xs" className="text-destructive" onClick={() => setConfirmDel(true)}><Trash2 />Ta bort</Button>
          )}
        </div>
      </section>

      <section className="grid gap-3 px-4 py-4">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-[13px] font-semibold">{d.type === 'modell' ? 'Skriv som SQL' : 'Skriv som text'}</h2>
          <Label className="text-[11.5px]"><input type="checkbox" checked={p.live} onChange={e => p.setLive(e.target.checked)} />Rita medan du skriver</Label>
        </div>

        {stale && (
          <div className="grid gap-2 rounded-md border border-amber-500/40 bg-amber-500/10 p-2.5 text-xs">
            <p>Du har ändrat ritningen för hand. Om du ritar upp från texten igen ersätts de ändringarna. Platserna behålls.</p>
            <Button variant="outline" size="xs" className="justify-self-start" onClick={p.onTextFromDrawing}>
              <ArrowDownToLine />{d.type === 'modell' ? 'Hämta SQL från ritningen' : 'Hämta text från ritningen'}
            </Button>
          </div>
        )}

        {d.type === 'modell' ? (
          <>
            <div className="grid gap-1.5">
              <div className="flex items-baseline justify-between"><span className="text-xs font-medium">1. Nuvarande schema</span>
                <Button variant="ghost" size="xs" onClick={() => openSql('sqlBase')}><FileUp />Öppna .sql</Button></div>
              <p className="text-[11.5px] text-muted-foreground">CREATE TABLE och FOREIGN KEY, till exempel från SSMS Generate Scripts.</p>
              <Textarea className="h-44" value={d.sqlBase} onFocus={p.onTextFocus} onChange={e => p.onText({ sqlBase: e.target.value })} />
            </div>
            <div className="grid gap-1.5">
              <div className="flex items-baseline justify-between"><span className="text-xs font-medium">2. Ändringar</span>
                <Button variant="ghost" size="xs" onClick={() => openSql('sqlChanges')}><FileUp />Öppna .sql</Button></div>
              <p className="text-[11.5px] text-muted-foreground">ALTER TABLE ADD / DROP COLUMN / ALTER COLUMN, ADD / DROP CONSTRAINT, CREATE och DROP TABLE.</p>
              <Textarea className="h-36" value={d.sqlChanges} onFocus={p.onTextFocus} onChange={e => p.onText({ sqlChanges: e.target.value })} />
            </div>
          </>
        ) : (
          <>
            <Textarea className="h-80" value={d.picText} onFocus={p.onTextFocus} onChange={e => p.onText({ picText: e.target.value })} />
            <ul className="grid gap-1 text-[11.5px] text-muted-foreground">
              <li><code className="font-mono text-foreground">kolumn VEM</code> börjar en kolumn med rubrik.</li>
              <li><code className="font-mono text-foreground">id: Rubrik | rad | rad</code> är en ruta. <code className="font-mono text-foreground">id*:</code> framhäver den.</li>
              <li><code className="font-mono text-foreground">-</code> lämnar en tom plats i kolumnen.</li>
              <li><code className="font-mono text-foreground">a -&gt; b: text</code> är en pil, <code className="font-mono text-foreground">=&gt;</code> framhävd, <code className="font-mono text-foreground">..&gt;</code> streckad.</li>
              <li><code className="font-mono text-foreground">#</code> i början av raden är en kommentar.</li>
            </ul>
          </>
        )}

        <div className="flex flex-wrap gap-1.5">
          <Button size="sm" onClick={p.onDraw}>{stale ? <RefreshCw /> : <Wand2 />}Rita upp från {d.type === 'modell' ? 'SQL' : 'texten'}</Button>
          {!stale && <Button variant="ghost" size="sm" onClick={p.onTextFromDrawing}><ArrowDownToLine />Hämta från ritningen</Button>}
        </div>
        {p.warn.length > 0 && (
          <ul className="grid gap-1 text-[11.5px] text-amber-700 dark:text-amber-400">
            {p.warn.slice(0, 8).map((w, i) => <li key={i}>{w}</li>)}
            {p.warn.length > 8 && <li>… och {p.warn.length - 8} till</li>}
          </ul>
        )}
        {d.type === 'modell' && <p className="text-[11.5px] text-muted-foreground">Hämta från ritningen skriver tabellerna som de ser ut efter ändringarna, som CREATE TABLE, och tömmer ändringsrutan.</p>}
      </section>
      <input ref={fileRef} type="file" accept=".sql,.txt" hidden onChange={e => onFile(e.target.files?.[0])} />
    </div>
  )
}
