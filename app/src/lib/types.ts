// Ett projekt innehåller ett eller flera diagram. Allt sparas som JSON.

export type ColStatus = 'base' | 'add' | 'del' | 'chg'
export type TableStatus = 'same' | 'new' | 'drop'
export type FkStatus = 'base' | 'add' | 'del' | 'logic'
export type ArrowStyle = 'n' | 'hi' | 'dash'
export type DiagramType = 'modell' | 'bild'
export type ViewMode = 'diff' | 'fore' | 'efter'

export interface Column {
  id: string
  name: string
  type: string
  nullable: boolean
  pk: boolean
  status: ColStatus
  /** Typ och null före ändringen, när status är 'chg' */
  oldType?: string
  oldNullable?: boolean
}

export interface TableNode {
  id: string
  kind: 'table'
  x: number
  y: number
  schema: string
  name: string
  status: TableStatus
  columns: Column[]
}

export interface BoxNode {
  id: string
  kind: 'box'
  x: number
  y: number
  /** Kort namn som används i textformatet, till exempel "agare" */
  key: string
  title: string
  lines: string[]
  highlight: boolean
  /** Bredd och höjd. Saknas de räknas de fram ur texten. */
  w?: number
  h?: number
}

export interface LabelNode {
  id: string
  kind: 'label'
  x: number
  y: number
  text: string
}

export type DNode = TableNode | BoxNode | LabelNode

export interface FkEdge {
  id: string
  kind: 'fk'
  from: string
  fromCol: string
  to: string
  toCol: string
  status: FkStatus
}

export interface ArrowEdge {
  id: string
  kind: 'arrow'
  from: string
  to: string
  label: string
  style: ArrowStyle
}

export type DEdge = FkEdge | ArrowEdge

export interface Diagram {
  id: string
  name: string
  type: DiagramType
  title: string
  mode: ViewMode
  colmode: 'all' | 'keys'
  onlyTouched: boolean
  nodes: DNode[]
  edges: DEdge[]
  /** Text som diagrammet senast ritades upp från. Ändras inte när man ritar för hand. */
  sqlBase: string
  sqlChanges: string
  picText: string
  /** false när ritningen har ändrats för hand efter att den ritades upp från texten */
  textSynced?: boolean
}

export interface Project {
  version: 2
  diagrams: Diagram[]
  activeId: string
  theme: 'auto' | 'light' | 'dark'
  grid: boolean
}

export const uid = () => Math.random().toString(36).slice(2, 10)
