import { toast } from '../ui/toast'
import type { Edge, Node } from '@xyflow/react'

export type RecycledGraph = { id: string; resource: string; deletedAt: number; nodes: Node[]; edges: Edge[] }
const KEY = 'mingstudio.canvas-recycle-bin.v1'
export const RECYCLE_CHANGED = 'mingstudio:recycle-changed'
export function readRecycleBin(): RecycledGraph[] {
  const raw = localStorage.getItem(KEY)
  if (!raw) return []
  const parsed: unknown = JSON.parse(raw)
  if (!Array.isArray(parsed)) throw new Error('回收站记录格式异常，请先备份本地数据')
  return parsed as RecycledGraph[]
}
export function writeRecycleBin(entries: RecycledGraph[]) {
  try { localStorage.setItem(KEY, JSON.stringify(entries)) }
  catch (error) {
    toast('回收站保存失败，已取消本次删除。请检查本机存储空间。', 'error')
    throw error
  }
  window.dispatchEvent(new Event(RECYCLE_CHANGED))
}
export function recycleGraphRemoval(resource: string | null, nodes: Node[], edges: Edge[], nextNodes: Node[], nextEdges: Edge[]) {
  if (!resource) return
  const nodeIds = new Set(nextNodes.map(n => n.id)), edgeIds = new Set(nextEdges.map(e => e.id))
  const removedNodes = nodes.filter(n => !nodeIds.has(n.id)), removedEdges = edges.filter(e => !edgeIds.has(e.id))
  if (!removedNodes.length && !removedEdges.length) return
  // Persist before deleting. Storage failure aborts the deletion instead of losing the recovery copy.
  writeRecycleBin([{ id: crypto.randomUUID(), resource, deletedAt: Date.now(), nodes: removedNodes, edges: removedEdges }, ...readRecycleBin()])
}
export function mergeRecycledGraph(nodes: Node[], edges: Edge[], entry: RecycledGraph) {
  const nodeIds = new Set(nodes.map(n => n.id)), edgeIds = new Set(edges.map(e => e.id))
  const candidates = entry.nodes.filter(n => !nodeIds.has(n.id))
  const restored: Node[] = []
  // Restore parents before children; leave children recoverable when their group is still missing.
  let progressed = true
  while (progressed) {
    progressed = false
    for (const n of candidates) {
      if (nodeIds.has(n.id) || (n.parentId && !nodeIds.has(n.parentId))) continue
      restored.push({ ...n, selected: false })
      nodeIds.add(n.id)
      progressed = true
    }
  }
  const nextNodes = [...nodes, ...restored]
  const available = new Set(nextNodes.map(n => n.id))
  const restoredEdges = entry.edges.filter(e => !edgeIds.has(e.id) && available.has(e.source) && available.has(e.target))
  return { nodes: nextNodes, edges: [...edges, ...restoredEdges] }
}
