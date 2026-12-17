import type { Node, Rect } from '@xyflow/react'
import { getNodeAbsRect } from './utils/nodeBounds'

/** Stored geometry works before offscreen/virtualized nodes are DOM-measured. */
export function constructionNodeBounds(nodes: readonly Node[], ids: readonly string[]): Rect | null {
  const byId = new Map(nodes.map(node => [node.id, node]))
  const rectangles = ids.flatMap(id => {
    const node = byId.get(id)
    return node && !node.hidden ? [getNodeAbsRect(node, byId)] : []
  })
  if (!rectangles.length) return null
  const left = Math.min(...rectangles.map(rect => rect.x))
  const top = Math.min(...rectangles.map(rect => rect.y)) - 64
  const right = Math.max(...rectangles.map(rect => rect.x + rect.w))
  const bottom = Math.max(...rectangles.map(rect => rect.y + rect.h))
  return { x: left, y: top, width: right - left, height: bottom - top }
}
