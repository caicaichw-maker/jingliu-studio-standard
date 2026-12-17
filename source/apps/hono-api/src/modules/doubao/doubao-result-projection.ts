function record(value: unknown): Record<string, unknown> { return value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : {} }

/** Pure, repeatable on a fresh graph during chapter revision retries. */
export function projectDoubaoVideoResult(raw: unknown, input: { nodeId: string; assetId: string; url: string; originalPrompt: unknown; transferId?: string }): { graph: Record<string, unknown>; warning: string } {
  const graph = record(raw), nodes = Array.isArray(graph.nodes) ? graph.nodes.map(record) : []
  const node = nodes.find(node => node.id === input.nodeId)
  if (!node) return { graph, warning: '视频已保存到素材库；原节点已移除，未写入其他节点' }
  const data = record(node.data)
  if (data.kind !== 'video') return { graph, warning: '视频已保存到素材库；原节点类型已变化，未覆盖当前节点' }
  const results: unknown[] = Array.isArray(data.videoResults) ? data.videoResults : []
  if (results.some(value => record(value).assetId === input.assetId || record(value).url === input.url)) return { graph, warning: '' }
  const videoResults = [...results, { url: input.url, assetId: input.assetId, title: '豆包视频', ...(input.transferId ? { transferId: input.transferId } : {}) }]
  const changed = typeof input.originalPrompt === 'string' && String(data.prompt || '') !== input.originalPrompt
  const superseded = Boolean(input.transferId && data.doubaoTransferId && input.transferId !== data.doubaoTransferId)
  const applied = input.transferId && !superseded ? { doubaoResultAppliedTransferId: input.transferId } : {}
  const patch = changed || superseded ? { ...data, ...applied, videoResults } : { ...data, ...applied, status: 'success', videoUrl: input.url, assetId: input.assetId, videoResults, videoPrimaryIndex: videoResults.length - 1, videoThumbnailUrl: null, videoDuration: null }
  return { graph: { ...graph, nodes: nodes.map(value => value.id === input.nodeId ? { ...value, data: patch } : value) }, warning: superseded ? '视频已保存到素材库与节点历史；原任务已被新任务替代，未切换当前主结果' : changed ? '视频已保存到素材库与节点历史；当前提示词已变化，未覆盖当前主结果' : '' }
}
