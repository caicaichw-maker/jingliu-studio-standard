type LayoutNode = {
  id: string
  type?: string
  position: { x: number; y: number }
  measured?: { width?: number; height?: number }
  data?: Record<string, unknown>
}

type LayoutEdge = { source: string; target: string }

const DEFAULT_SIZE: Record<string, { width: number; height: number }> = {
  text: { width: 320, height: 420 },
  image: { width: 320, height: 400 },
  video: { width: 420, height: 620 },
  shotTable: { width: 900, height: 620 },
  storyboardScript: { width: 480, height: 520 },
}

function sizeOf(node: LayoutNode): { width: number; height: number } {
  const kind = String(node.data?.kind || '')
  const fallback = DEFAULT_SIZE[kind] || { width: 320, height: 360 }
  return {
    width: Number(node.measured?.width || fallback.width),
    height: Number(node.measured?.height || fallback.height),
  }
}

export type CreativeGuideLayoutPlan = {
  positions: Map<string, { x: number; y: number }>
  edges: LayoutEdge[]
}

/**
 * 按创作阶段从左到右排成列，并把阶段按顺序连起来。
 * 只使用 guide 已有的 nodeIds，不猜语义；未归属任何阶段的节点保持原位。
 */
export function planCreativeGuideLayout(input: {
  guide: { sourceNodeIds: string[]; stages: Array<{ nodeIds: string[] }> }
  nodes: readonly LayoutNode[]
  edges: readonly LayoutEdge[]
}): CreativeGuideLayoutPlan {
  const byId = new Map(input.nodes.map((node) => [node.id, node]))
  const placed = new Set<string>()
  const positions = new Map<string, { x: number; y: number }>()
  const columns: string[][] = []

  const stageIds = input.guide.stages.map((stage) => stage.nodeIds.filter((id) => byId.has(id)))
  const sourceIds = input.guide.sourceNodeIds.filter((id) => byId.has(id))
  if (sourceIds.length) columns.push(sourceIds)
  for (const ids of stageIds) {
    if (!ids.length) continue
    columns.push(ids)
    ids.forEach((id) => placed.add(id))
  }
  const videoIds = input.nodes
    .filter((node) => node.data?.kind === 'video' && node.data?.segmentKey)
    .map((node) => node.id)
    .filter((id) => !placed.has(id))
  if (videoIds.length) columns.push(videoIds)
  videoIds.forEach((id) => placed.add(id))

  let x = 0
  const columnWidths: number[] = []
  for (const ids of columns) {
    columnWidths.push(Math.max(...ids.map((id) => sizeOf(byId.get(id)!).width), 240))
  }
  columns.forEach((ids, columnIndex) => {
    let y = 0
    for (const id of ids) {
      const size = sizeOf(byId.get(id)!)
      positions.set(id, { x, y })
      y += size.height + 80
    }
    x += (columnWidths[columnIndex] || 320) + 160
  })

  const existing = new Set(input.edges.map((edge) => `${edge.source}->${edge.target}`))
  const edges: LayoutEdge[] = []
  const addEdge = (source: string | undefined, target: string | undefined) => {
    if (!source || !target || source === target) return
    const key = `${source}->${target}`
    if (existing.has(key)) return
    existing.add(key)
    edges.push({ source, target })
  }
  const first = (ids: string[] | undefined) => (ids && ids.length ? ids[0] : undefined)
  const last = (ids: string[] | undefined) => (ids && ids.length ? ids[ids.length - 1] : undefined)

  addEdge(last(sourceIds), first(stageIds[0]))
  for (let index = 1; index < stageIds.length; index += 1) {
    addEdge(last(stageIds[index - 1]), first(stageIds[index]))
  }
  const shotTableIds = input.guide.stages
    .flatMap((stage) => stage.nodeIds)
    .filter((id) => byId.get(id)?.data?.kind === 'shotTable')
  for (const videoId of videoIds) {
    for (const tableId of shotTableIds) addEdge(tableId, videoId)
  }

  return { positions, edges }
}
