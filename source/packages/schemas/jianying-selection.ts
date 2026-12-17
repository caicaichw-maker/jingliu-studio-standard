type MediaNode = { id: string; data: Record<string, unknown>; position?: { x: number; y: number } }
export function completedVideoUrl(node: MediaNode): string {
  if (!['video', 'composeVideo'].includes(String(node.data.kind)) || ['running', 'queued', 'pending'].includes(String(node.data.status))) return ''
  const results = Array.isArray(node.data.videoResults) ? node.data.videoResults : []
  const index = typeof node.data.videoPrimaryIndex === 'number' ? node.data.videoPrimaryIndex : 0
  const selected: unknown = results[index]
  const url = selected && typeof selected === 'object' && 'url' in selected && typeof selected.url === 'string'
    ? selected.url : typeof node.data.videoUrl === 'string' ? node.data.videoUrl : ''
  return /^https?:\/\//.test(url) ? url : ''
}
export function jianyingSelection(nodes: readonly MediaNode[], selectedIds: readonly string[]): Array<{ id: string; url: string }> {
  const ids = new Set(selectedIds)
  return nodes.filter(node => ids.has(node.id) && completedVideoUrl(node)).sort((a, b) => {
    const left = a.data.novelLayoutOrder, right = b.data.novelLayoutOrder
    if (typeof left === 'number' && typeof right === 'number' && left !== right) return left - right
    return (a.position?.y || 0) - (b.position?.y || 0) || (a.position?.x || 0) - (b.position?.x || 0)
  }).map(node => ({ id: node.id, url: completedVideoUrl(node) }))
}

/** Persisted production order is authoritative; canvas movement cannot rewrite the story. */
export function orderJianyingClips<T extends { id: string }>(clips: readonly T[], plannedNodeIds: readonly string[]): T[] {
  const rank = new Map<string, number>()
  for (const id of plannedNodeIds) if (!rank.has(id)) rank.set(id, rank.size)
  return clips.map((clip, index) => ({ clip, index })).sort((left, right) =>
    (rank.get(left.clip.id) ?? Number.MAX_SAFE_INTEGER) - (rank.get(right.clip.id) ?? Number.MAX_SAFE_INTEGER) || left.index - right.index,
  ).map(item => item.clip)
}
