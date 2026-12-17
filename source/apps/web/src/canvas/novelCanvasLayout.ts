import type { Node } from '@xyflow/react'
import { novelNodePosition, planNovelCanvasRows } from '../../../../packages/schemas/novel-canvas-layout'

/** A temporary planning unit: the graph keeps every original node, edge and group. */
export function buildNovelCanvasLayoutBlock(nodes: readonly Node[]) {
  const scripts = nodes.filter(node => node.type === 'taskNode' && node.data.novelScriptArtifact)
  const sources = new Set(scripts.flatMap(node => Array.isArray(node.data.novelSourceNodeIds) ? node.data.novelSourceNodeIds.filter((id): id is string => typeof id === 'string') : []))
  const requests = new Set(nodes.filter(node => typeof node.data.novelScriptNodeId === 'string').map(node => node.data.novelRequestId).filter((id): id is string => typeof id === 'string'))
  const members = nodes.filter(node => node.type === 'taskNode' && (node.data.productionPackageId || node.data.novelScriptArtifact || typeof node.data.novelScriptNodeId === 'string' || sources.has(node.id) || typeof node.data.novelRequestId === 'string' && requests.has(node.data.novelRequestId)))
  if (members.length < 2) return null
  const plan = planNovelCanvasRows(members)
  const memberNodeIds = new Set(plan.positions.keys())
  if (memberNodeIds.size < 2) return null
  const ids = new Set(nodes.map(node => node.id)); let id = 'novel-layout-block'
  while (ids.has(id)) id += '-unit'
  const virtualNode: Node = { id, type: 'taskNode', data: { kind: 'text' }, position: { x: Math.min(...members.map(node => novelNodePosition(node).x)), y: Math.min(...members.map(node => novelNodePosition(node).y)) }, measured: { width: plan.width, height: plan.height } }
  return { virtualNode, memberNodeIds, relativePositions: plan.positions }
}

export function expandNovelCanvasLayout(block: NonNullable<ReturnType<typeof buildNovelCanvasLayoutBlock>>, positions: Map<string, { x: number; y: number }>): void {
  const base = positions.get(block.virtualNode.id)
  if (!base) throw new Error('小说排版单元没有获得位置')
  positions.delete(block.virtualNode.id)
  for (const [id, position] of block.relativePositions) positions.set(id, { x: base.x + position.x, y: base.y + position.y })
}
