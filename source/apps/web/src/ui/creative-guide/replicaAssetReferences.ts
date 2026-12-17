import type { Node, Edge } from '@xyflow/react'

/** The source movie is analysis evidence, never an automatically attached asset image. */
export function replicaAssetReferenceEdges(nodes: readonly Node[], edges: readonly Edge[]): Edge[] {
  const byId = new Map(nodes.map(node => [node.id, node]))
  return edges.filter(edge => {
    const target = byId.get(edge.target)
    if (target?.data.kind !== 'image' || !['character', 'pet', 'scene', 'prop'].includes(String(target.data.replicaAssetRole))) return true
    return byId.get(edge.source)?.data.kind !== 'video'
  })
}
