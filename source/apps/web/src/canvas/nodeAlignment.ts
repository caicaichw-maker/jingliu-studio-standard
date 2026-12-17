import type { InternalNode, NodePositionChange, XYPosition } from '@xyflow/react'

export function beginNodeAlignment(
  id: string,
  lookup: Map<string, InternalNode>,
  [tx, ty, zoom]: readonly number[],
  width: number,
  height: number,
) {
  const source = lookup.get(id)
  if (!source || source.type === 'ioNode' || source.extent || source.expandParent) return null
  const absolute = source.internals.positionAbsolute
  const offset = { x: absolute.x - source.position.x, y: absolute.y - source.position.y }
  const x: number[] = [], y: number[] = []
  for (const peer of lookup.values()) {
    if (peer.id === id || peer.hidden || peer.type === 'ioNode' || peer.parentId !== source.parentId) continue
    const p = peer.internals.positionAbsolute
    if (p.x * zoom + tx > width || (p.x + (peer.measured.width ?? 0)) * zoom + tx < 0 ||
        p.y * zoom + ty > height || (p.y + (peer.measured.height ?? 0)) * zoom + ty < 0) continue
    x.push(p.x)
    y.push(p.y)
  }
  return { id, offset, x: x.sort((a,b) => a-b), y: y.sort((a,b) => a-b),
    guides: {} as Partial<XYPosition> }
}

export type NodeAlignment = NonNullable<ReturnType<typeof beginNodeAlignment>>

// Index once on pointer-down. Each frame looks up the nearest edge on each axis.
function alignedEdge(edges: number[], value: number, held: number | undefined, zoom: number) {
  if (held !== undefined && Math.abs(held - value) * zoom <= 8) return held
  let lo = 0, hi = edges.length
  while (lo < hi) {
    const mid = (lo + hi) >>> 1
    if (edges[mid] < value) lo = mid + 1
    else hi = mid
  }
  const lower = edges[lo - 1] ?? -Infinity, upper = edges[lo] ?? Infinity
  const nearest = value - lower <= upper - value ? lower : upper
  return Math.abs(nearest - value) * zoom <= 5 ? nearest : undefined
}

export function alignNodePosition(session: NodeAlignment, change: NodePositionChange, zoom: number): NodePositionChange {
  if (!change.position) return change
  const position = { ...change.position }
  const absolute = { x: position.x + session.offset.x, y: position.y + session.offset.y }
  for (const axis of ['x', 'y'] as const) {
    const edge = alignedEdge(session[axis], absolute[axis], session.guides[axis], zoom)
    session.guides[axis] = edge
    if (edge !== undefined) {
      absolute[axis] = edge
      position[axis] = edge - session.offset[axis]
    }
  }
  return { ...change, position, positionAbsolute: absolute }
}
