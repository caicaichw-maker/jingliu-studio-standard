export type NovelLayoutNode = {
  id: string; data?: Record<string, unknown>; position?: unknown; measured?: unknown;
  width?: unknown; height?: unknown; style?: unknown;
}
export const NOVEL_LAYOUT_GAP = { item: 96, section: 160, perRow: 6 } as const
export const NOVEL_NODE_SIZE = { text: { width: 350, height: 350 }, media: { width: 622, height: 350 } } as const
const record = (value: unknown): Record<string, unknown> => value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : {}
const positive = (value: unknown): number | undefined => {
  const number = typeof value === 'number' ? value : typeof value === 'string' ? Number(value.endsWith('px') ? value.slice(0, -2) : value) : NaN
  return Number.isFinite(number) && number > 0 ? number : undefined
}
export function novelNodeSize(node: NovelLayoutNode): { width: number; height: number } {
  const data = node.data ?? {}, measured = record(node.measured), style = record(node.style)
  const defaults = data.kind === 'text' ? NOVEL_NODE_SIZE.text : NOVEL_NODE_SIZE.media
  return {
    width: positive(measured.width) ?? positive(node.width) ?? positive(data.nodeWidth) ?? positive(style.width) ?? defaults.width,
    height: positive(measured.height) ?? positive(node.height) ?? positive(data.nodeHeight) ?? positive(style.height) ?? defaults.height,
  }
}
export function novelNodePosition(node: NovelLayoutNode): { x: number; y: number } {
  const position = record(node.position)
  return { x: typeof position.x === 'number' && Number.isFinite(position.x) ? position.x : 0, y: typeof position.y === 'number' && Number.isFinite(position.y) ? position.y : 0 }
}
function sectionOf(node: NovelLayoutNode): string | null {
  const data = node.data ?? {}
  if (data.kind === 'text') return 'documents'
  if (data.kind === 'video') return `shots:${typeof data.novelEpisodeId === 'string' ? data.novelEpisodeId : ''}`
  if (data.kind !== 'image' && data.kind !== 'imageEdit') return null
  const role = data.novelAssetRole ?? data.replicaAssetRole ?? data.referenceType ?? data.materialKind
  if (role === 'character' || role === 'pet' || role === 'ensemble') return 'characters'
  if (role === 'scene') return 'scenes'
  if (role === 'prop') return 'props'
  return 'references'
}

/** Roles and episode/order IDs are authored data. Layout never classifies titles or prose. */
export function planNovelCanvasRows(nodes: readonly NovelLayoutNode[], origin = { x: 0, y: 0 }) {
  // Production imports keep the same aspect-aware vertical lanes when the user tidies later.
  if (nodes.some(node=>typeof node.data?.productionPackageId==='string')) {
    const packages=new Map<string,number>()
    const items = nodes.flatMap((node,index)=>{
      const packageId=typeof node.data?.productionPackageId==='string'?node.data.productionPackageId:''
      if (!packages.has(packageId)) packages.set(packageId,packages.size)
      const section=sectionOf(node)
      const column: ProductionColumn | null = section==='documents'?'source':section==='characters'?'character':section==='scenes'?'scene':section==='props'||section==='references'?'prop':section?.startsWith('shots:')?'video':null
      return column ? [{id:node.id,column,...novelNodeSize(node),packageOrder:packages.get(packageId)!,order:positive(node.data?.novelLayoutOrder)??index+1}] : []
    }).sort((a,b)=>a.packageOrder-b.packageOrder||a.order-b.order)
    const positions=productionColumnPositions(items,origin)
    return {positions,width:Math.max(0,...items.map(item=>positions.get(item.id)!.x+item.width-origin.x)),height:Math.max(0,...items.map(item=>positions.get(item.id)!.y+item.height-origin.y))}
  }
  const sections = new Map<string, NovelLayoutNode[]>()
  for (const node of nodes) {
    const section = sectionOf(node); if (!section) continue
    const list = sections.get(section) ?? []; list.push(node); sections.set(section, list)
  }
  const order = ['documents', 'characters', 'scenes', 'props', 'references', ...[...sections.keys()].filter(key => key.startsWith('shots:'))]
  const positions = new Map<string, { x: number; y: number }>()
  let y = origin.y, right = origin.x, bottom = origin.y
  for (const section of order) {
    const members = sections.get(section); if (!members?.length) continue
    // Stable array order handles existing canvases. Explicit authored order survives array reordering.
    const sorted = members.map((node, index) => ({ node, index })).sort((a, b) => {
      const ao = positive(a.node.data?.novelLayoutOrder), bo = positive(b.node.data?.novelLayoutOrder)
      return (ao ?? a.index + 1) - (bo ?? b.index + 1) || a.index - b.index
    })
    let x = origin.x, rowHeight = 0, inRow = 0
    for (const { node } of sorted) {
      if (inRow === NOVEL_LAYOUT_GAP.perRow) { y += rowHeight + NOVEL_LAYOUT_GAP.item; x = origin.x; rowHeight = 0; inRow = 0 }
      const size = novelNodeSize(node)
      positions.set(node.id, { x, y })
      right = Math.max(right, x + size.width); bottom = Math.max(bottom, y + size.height)
      x += size.width + NOVEL_LAYOUT_GAP.item; rowHeight = Math.max(rowHeight, size.height); inRow++
    }
    y += rowHeight + NOVEL_LAYOUT_GAP.section
  }
  return { positions, width: right - origin.x, height: bottom - origin.y }
}
import { productionColumnPositions, type ProductionColumn } from './production-layout'
