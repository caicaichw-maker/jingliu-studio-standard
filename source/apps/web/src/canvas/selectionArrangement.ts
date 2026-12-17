import type { Node } from '@xyflow/react'
import { getNodeAbsPosition, getNodeSize } from './utils/nodeBounds'
import { parentOf, selectionLayoutIds } from './selectionScope'

export type SelectionArrangement = 'grid' | 'row' | 'column'

/** Arrange only the selected units in world coordinates, keeping their parent relationships. */
export function arrangeCanvasSelection(nodes: Node[], selectedIds: readonly string[], direction: SelectionArrangement): Node[] {
  const ids = new Set(selectionLayoutIds(nodes, selectedIds))
  const byId = new Map(nodes.map(node => [node.id, node]))
  const targets = nodes.filter(node => ids.has(node.id)).map(node => ({
    node, position: getNodeAbsPosition(node, byId), size: getNodeSize(node),
  })).sort((a, b) => a.position.y - b.position.y || a.position.x - b.position.x || a.node.id.localeCompare(b.node.id))
  if (targets.length < 2) return nodes
  const cols = direction === 'column' ? 1 : direction === 'row' ? targets.length : Math.ceil(Math.sqrt(targets.length))
  const rows = Math.ceil(targets.length / cols)
  const widths = Array<number>(cols).fill(0), heights = Array<number>(rows).fill(0)
  targets.forEach(({ size }, index) => {
    widths[index % cols] = Math.max(widths[index % cols], size.w)
    heights[Math.floor(index / cols)] = Math.max(heights[Math.floor(index / cols)], size.h)
  })
  const startX = Math.min(...targets.map(target => target.position.x))
  const startY = Math.min(...targets.map(target => target.position.y))
  const xs = [startX], ys = [startY]
  for (let index = 1; index < cols; index += 1) xs.push(xs[index - 1] + widths[index - 1] + 32)
  // External node titles extend above the measured box.
  for (let index = 1; index < rows; index += 1) ys.push(ys[index - 1] + heights[index - 1] + 48)
  const positions = new Map(targets.map(({ node }, index) => {
    const parentId = parentOf(node), parent = parentId ? byId.get(parentId) : undefined
    const origin = parent ? getNodeAbsPosition(parent, byId) : { x: 0, y: 0 }
    return [node.id, { x: xs[index % cols] - origin.x, y: ys[Math.floor(index / cols)] - origin.y }]
  }))
  return nodes.map(node => {
    const position = positions.get(node.id)
    if (!position) return node
    const { positionAbsolute: _absolute, ...rest } = node as Node & { positionAbsolute?: unknown }
    return { ...rest, position, dragging: false }
  })
}
