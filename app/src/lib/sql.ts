// Tolkar CREATE TABLE / ALTER TABLE / DROP TABLE och jämför schema med ändringar.
// Samma regler som i Datamodellritare.html.
import type { Column, FkEdge, TableNode, ColStatus, TableStatus } from './types'
import { uid } from './types'

interface PCol { name: string; type: string; nullable: boolean; pk: boolean }
interface PTable { name: string; schema: string; cols: PCol[]; pkName?: string | null }
interface PFk { ft: string; fc: string; tt: string; tc: string; name: string | null }
interface PModel { tables: Record<string, PTable>; order: string[]; fks: PFk[]; warn: string[] }

const NAME = '(?:\\[[^\\]]+\\]|"[^"]+"|[\\w#@$]+)(?:\\s*\\.\\s*(?:\\[[^\\]]+\\]|"[^"]+"|[\\w#@$]+))*'
export const lc = (s: string) => String(s).toLowerCase()
const unq = (s: string) => String(s).trim().replace(/^[["`]/, '').replace(/[\]"`]$/, '').trim()

function splitName(s: string) {
  const parts = String(s).match(/\[[^\]]+\]|"[^"]+"|[\w#@$]+/g) || [s]
  const name = unq(parts[parts.length - 1])
  const schema = parts.length > 1 ? unq(parts[parts.length - 2]) : 'dbo'
  return { name, schema }
}
const stripComments = (s: string) => s.replace(/\/\*[\s\S]*?\*\//g, ' ').replace(/--[^\n]*/g, ' ')
function matchParen(s: string, open: number) {
  let d = 0
  for (let i = open; i < s.length; i++) {
    const ch = s[i]
    if (ch === "'") { const j = s.indexOf("'", i + 1); if (j < 0) break; i = j; continue }
    if (ch === '(') d++
    else if (ch === ')') { d--; if (d === 0) return i }
  }
  return s.length
}
function splitTop(s: string) {
  const out: string[] = []; let d = 0, start = 0
  for (let i = 0; i < s.length; i++) {
    const ch = s[i]
    if (ch === "'") { const j = s.indexOf("'", i + 1); if (j < 0) break; i = j; continue }
    if (ch === '(') d++
    else if (ch === ')') d--
    else if (ch === ',' && d === 0) { out.push(s.slice(start, i)); start = i + 1 }
  }
  out.push(s.slice(start))
  return out.map(x => x.trim()).filter(Boolean)
}
function parenList(s: string) {
  const o = s.indexOf('(')
  if (o < 0) return []
  const c = matchParen(s, o)
  return s.slice(o + 1, c).split(',').map(x => unq(x.trim().replace(/\s+(ASC|DESC)$/i, ''))).filter(Boolean)
}
function cut(c: string) {
  const m = c.search(/;|\n\s*GO\b|\n\s*(CREATE|SET|EXEC|EXECUTE|PRINT|IF|BEGIN|END|INSERT|UPDATE|DELETE|DECLARE|USE|RETURN|SELECT)\b/i)
  return (m >= 0 ? c.slice(0, m) : c).trim()
}
const findCol = (t: PTable, name: string) => t.cols.find(c => lc(c.name) === lc(name))

function addFk(model: PModel, ft: string, fcols: string[], tt: string, tcols: string[], name: string | null) {
  fcols.forEach((fc, i) => {
    model.fks = model.fks.filter(f => !(f.ft === ft && lc(f.fc) === lc(fc) && f.tt === tt))
    model.fks.push({ ft, fc, tt, tc: tcols[i] || tcols[0] || 'Id', name: name || null })
  })
}
function columnDef(t: PTable, s: string, model: PModel, alterOnly: boolean) {
  const m = s.match(/^(\[[^\]]+\]|"[^"]+"|[^\s,(]+)\s*/)
  if (!m) return
  const name = unq(m[1])
  const rest = s.slice(m[0].length)
  let type = ''
  if (/^AS\b/i.test(rest)) type = 'beräknad'
  else {
    const tm = rest.match(/^(\[[^\]]+\]|[A-Za-z_]\w*)(\s*\(\s*[^)]*\))?/)
    if (tm) type = lc(unq(tm[1])) + (tm[2] ? tm[2].replace(/\s+/g, '').toLowerCase() : '')
  }
  const pk = /\bPRIMARY\s+KEY\b/i.test(rest)
  const nullable = !/\bNOT\s+NULL\b/i.test(rest) && !pk
  const ex = findCol(t, name)
  if (alterOnly) {
    if (ex) { ex.type = type || ex.type; ex.nullable = nullable }
    else model.warn.push(`ALTER COLUMN ${t.name}.${name}: kolumnen finns inte`)
    return
  }
  const col = { name, type, nullable, pk }
  if (ex) Object.assign(ex, col); else t.cols.push(col)
  const ref = rest.match(new RegExp('REFERENCES\\s+(' + NAME + ')\\s*\\(([^)]*)\\)', 'i'))
  if (ref) addFk(model, lc(t.name), [name], lc(splitName(ref[1]).name), ref[2].split(',').map(unq), null)
}
function tableItem(t: PTable, item: string, model: PModel) {
  let s = item.trim()
  if (!s) return
  let cname: string | null = null
  const cm = s.match(/^CONSTRAINT\s+(\[[^\]]+\]|"[^"]+"|\S+)\s+/i)
  if (cm) { cname = unq(cm[1]); s = s.slice(cm[0].length) }
  if (/^PRIMARY\s+KEY/i.test(s)) {
    t.cols.forEach(c => { c.pk = false })
    parenList(s).forEach(n => { const c = findCol(t, n); if (c) { c.pk = true; c.nullable = false } })
    t.pkName = cname
    return
  }
  if (/^FOREIGN\s+KEY/i.test(s)) {
    const fcols = parenList(s)
    const ref = s.match(new RegExp('REFERENCES\\s+(' + NAME + ')\\s*\\(([^)]*)\\)', 'i'))
    if (ref) addFk(model, lc(t.name), fcols, lc(splitName(ref[1]).name), ref[2].split(',').map(unq), cname)
    return
  }
  if (cname || /^(UNIQUE|CHECK|DEFAULT|INDEX|PERIOD|CONNECTION)\b/i.test(s)) return
  columnDef(t, s, model, false)
}
function pCreate(chunk: string, model: PModel) {
  const m = chunk.match(new RegExp('^CREATE\\s+TABLE\\s+(' + NAME + ')\\s*\\(', 'i'))
  if (!m) return
  const nm = splitName(m[1])
  if (/^[#@]/.test(nm.name)) return
  const open = m[0].length - 1
  const body = chunk.slice(open + 1, matchParen(chunk, open))
  const key = lc(nm.name)
  const t: PTable = { name: nm.name, schema: nm.schema, cols: [] }
  model.tables[key] = t
  model.fks = model.fks.filter(f => f.ft !== key)
  if (!model.order.includes(key)) model.order.push(key)
  splitTop(body).forEach(it => tableItem(t, it, model))
}
function pAlter(stmt: string, model: PModel) {
  const m = stmt.match(new RegExp('^ALTER\\s+TABLE\\s+(' + NAME + ')\\s+', 'i'))
  if (!m) return
  const nm = splitName(m[1])
  if (/^[#@]/.test(nm.name)) return
  const key = lc(nm.name)
  const t = model.tables[key]
  const rest = stmt.slice(m[0].length).trim().replace(/^WITH\s+(NO)?CHECK\s+/i, '')
  if (/^(NO)?CHECK\s+CONSTRAINT/i.test(rest) || /^(ENABLE|DISABLE|SWITCH|REBUILD|SET)\b/i.test(rest)) return
  if (!t) { model.warn.push(`ALTER TABLE ${nm.name}: tabellen finns inte i schemat`); return }
  if (/^ADD\b/i.test(rest)) { splitTop(rest.replace(/^ADD\s+/i, '')).forEach(it => tableItem(t, it, model)); return }
  if (/^DROP\s+COLUMN\b/i.test(rest)) {
    const names = rest.replace(/^DROP\s+COLUMN\s+(IF\s+EXISTS\s+)?/i, '').split(',').map(unq).filter(Boolean)
    names.forEach(n => {
      if (!findCol(t, n)) model.warn.push(`DROP COLUMN ${t.name}.${n}: kolumnen finns inte`)
      t.cols = t.cols.filter(c => lc(c.name) !== lc(n))
      model.fks = model.fks.filter(f => !(f.ft === key && lc(f.fc) === lc(n)))
    })
    return
  }
  if (/^DROP\s+(CONSTRAINT\s+)?/i.test(rest)) {
    const names = rest.replace(/^DROP\s+(CONSTRAINT\s+)?(IF\s+EXISTS\s+)?/i, '').split(',').map(unq).filter(Boolean)
    names.forEach(n => {
      const before = model.fks.length
      model.fks = model.fks.filter(f => !(f.ft === key && f.name && lc(f.name) === lc(n)))
      if (t.pkName && lc(t.pkName) === lc(n)) { t.cols.forEach(c => { c.pk = false }); t.pkName = null }
      else if (before === model.fks.length && !/^(DF|CK|UQ|IX)_/i.test(n)) model.warn.push(`DROP CONSTRAINT ${n}: hittar ingen sådan främmande nyckel på ${t.name}`)
    })
    return
  }
  if (/^ALTER\s+COLUMN\b/i.test(rest)) columnDef(t, rest.replace(/^ALTER\s+COLUMN\s+/i, ''), model, true)
}
function pDrop(stmt: string, model: PModel) {
  const body = stmt.replace(/^DROP\s+TABLE\s+(IF\s+EXISTS\s+)?/i, '')
  body.split(',').forEach(n => {
    const nm = splitName(n.trim())
    if (!nm.name || /^[#@]/.test(nm.name)) return
    const key = lc(nm.name)
    delete model.tables[key]
    model.order = model.order.filter(k => k !== key)
    model.fks = model.fks.filter(f => f.ft !== key && f.tt !== key)
  })
}
function parseSql(text: string, model?: PModel): PModel {
  model = model || { tables: {}, order: [], fks: [], warn: [] }
  const src = stripComments(text || '')
  const re = /\b(CREATE\s+TABLE|ALTER\s+TABLE|DROP\s+TABLE)\b/gi
  const hits: { i: number; kw: string }[] = []
  let m: RegExpExecArray | null
  while ((m = re.exec(src))) hits.push({ i: m.index, kw: m[1].toUpperCase().replace(/\s+/g, ' ') })
  hits.forEach((h, n) => {
    const chunk = src.slice(h.i, n + 1 < hits.length ? hits[n + 1].i : src.length)
    try {
      if (h.kw === 'CREATE TABLE') pCreate(chunk, model!)
      else if (h.kw === 'ALTER TABLE') pAlter(cut(chunk), model!)
      else pDrop(cut(chunk), model!)
    } catch {
      model!.warn.push('Kunde inte tolka: ' + chunk.slice(0, 70).replace(/\s+/g, ' ') + ' …')
    }
  })
  return model
}

export interface SqlResult { tables: TableNode[]; fks: FkEdge[]; warn: string[] }

/** Jämför schema (före) med schema + ändringar (efter) och ger tabeller och FK med status. */
export function sqlToModel(base: string, changes: string): SqlResult {
  const B = parseSql(base)
  const baseWarn = B.warn.length
  const A = parseSql(changes, JSON.parse(JSON.stringify(B)))
  const keys = [...B.order, ...A.order.filter(k => !B.order.includes(k))]
  const idOf: Record<string, string> = {}
  const tables: TableNode[] = keys.map(k => {
    const tb = B.tables[k], ta = A.tables[k], ref = (ta || tb)!
    const status: TableStatus = !tb ? 'new' : !ta ? 'drop' : 'same'
    const amap = new Map((ta ? ta.cols : []).map(c => [lc(c.name), c]))
    const bmap = new Map((tb ? tb.cols : []).map(c => [lc(c.name), c]))
    const cols: Column[] = []
    ;(tb ? tb.cols : []).forEach(cb => {
      const ca = amap.get(lc(cb.name))
      let st: ColStatus = 'base'
      if (status !== 'drop') {
        if (!ca) st = 'del'
        else if (ca.type !== cb.type || ca.nullable !== cb.nullable) st = 'chg'
      }
      cols.push({
        id: uid(), name: cb.name, type: ca ? ca.type : cb.type, nullable: ca ? ca.nullable : cb.nullable,
        pk: !!cb.pk || !!(ca && ca.pk), status: st,
        ...(st === 'chg' ? { oldType: cb.type, oldNullable: cb.nullable } : {}),
      })
    })
    ;(ta ? ta.cols : []).forEach(ca => {
      if (!bmap.has(lc(ca.name))) cols.push({ id: uid(), name: ca.name, type: ca.type, nullable: ca.nullable, pk: !!ca.pk, status: status === 'new' ? 'base' : 'add' })
    })
    const id = uid()
    idOf[k] = id
    return { id, kind: 'table', x: 0, y: 0, schema: ref.schema || 'dbo', name: ref.name, status, columns: cols }
  })
  const fkKey = (f: PFk) => [f.ft, lc(f.fc), f.tt].join('|')
  const bset = new Map(B.fks.map(f => [fkKey(f), f]))
  const aset = new Map(A.fks.map(f => [fkKey(f), f]))
  const raw: (PFk & { st: 'base' | 'add' | 'del' })[] = []
  bset.forEach((f, k) => raw.push({ ...f, st: aset.has(k) ? 'base' : 'del' }))
  aset.forEach((f, k) => { if (!bset.has(k)) raw.push({ ...f, st: 'add' }) })
  const byId = new Map(tables.map(t => [t.id, t]))
  const fks: FkEdge[] = []
  raw.forEach(f => {
    const ft = byId.get(idOf[f.ft]), tt = byId.get(idOf[f.tt])
    if (!ft || !tt) return
    const fc = ft.columns.find(c => lc(c.name) === lc(f.fc))
    const tc = tt.columns.find(c => lc(c.name) === lc(f.tc)) || tt.columns.find(c => c.pk)
    if (!fc || !tc) return
    fks.push({ id: uid(), kind: 'fk', from: ft.id, fromCol: fc.id, to: tt.id, toCol: tc.id, status: f.st })
  })
  return { tables, fks, warn: [...B.warn.map(w => 'Schema: ' + w), ...A.warn.slice(baseWarn).map(w => 'Ändringar: ' + w)] }
}

/** Skriver tillbaka ett diagrams tabeller som CREATE TABLE-skript (läget "efter"). */
export function modelToSql(tables: TableNode[], fks: FkEdge[]): string {
  const out: string[] = []
  const byId = new Map(tables.map(t => [t.id, t]))
  tables.filter(t => t.status !== 'drop').forEach(t => {
    const cols = t.columns.filter(c => c.status !== 'del')
    const pk = cols.filter(c => c.pk).map(c => `[${c.name}]`)
    const lines = cols.map(c => `    [${c.name}] ${c.type || 'int'} ${c.nullable ? 'NULL' : 'NOT NULL'}`)
    if (pk.length) lines.push(`    CONSTRAINT [PK_${t.name}] PRIMARY KEY (${pk.join(', ')})`)
    out.push(`CREATE TABLE [${t.schema}].[${t.name}] (\n${lines.join(',\n')}\n);`)
  })
  fks.filter(f => f.status === 'base' || f.status === 'add').forEach(f => {
    const a = byId.get(f.from), b = byId.get(f.to)
    if (!a || !b || a.status === 'drop' || b.status === 'drop') return
    const ac = a.columns.find(c => c.id === f.fromCol), bc = b.columns.find(c => c.id === f.toCol)
    if (!ac || !bc) return
    out.push(`ALTER TABLE [${a.schema}].[${a.name}] ADD CONSTRAINT [FK_${a.name}_${b.name}_${ac.name}] FOREIGN KEY ([${ac.name}]) REFERENCES [${b.schema}].[${b.name}] ([${bc.name}]);`)
  })
  return out.join('\n\n') + '\n'
}
