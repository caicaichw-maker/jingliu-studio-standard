import type { Edge, Node } from '@xyflow/react'
import { buildAssetRefId } from '../../../runner/assetReference'
import { isRemoteUrl } from './utils'
import { DOUBAO_CANVAS_VIDEO_MODEL } from '../../../../../../packages/schemas/doubao-desktop-channel'

type NodeDataRecord = Record<string, unknown>
type UnknownRecord = Record<string, unknown>

export type OrderedUpstreamImageSource = {
  edgeId: string
  node: Node
}

export type OrderedUpstreamVideoTailSource = {
  edgeId: string
  node: Node
  previewUrl: string
  videoUrl: string
}

export type OrderedUpstreamReferenceItem = {
  edgeId: string
  sourceNodeId: string
  sourceKind: 'image' | 'imageEdit' | 'video'
  label: string
  previewUrl: string
  videoUrl?: string
  isCurrentImage?: boolean
}

export type NodePrimaryAssetReference = {
  url: string
  assetId: string | null
  assetRefId: string
  displayName: string
}

// storyboardImage 是 image-core 节点（大故事板母板/子板单图），生成结果落在 imageResults/imageUrl，
// 必须能作为下游节点（video 等）的参考图被收集——否则大故事板拆板后「子板→视频」喂图断链。
const IMAGE_REFERENCE_NODE_KINDS = new Set(['image', 'imageEdit', 'storyboard', 'storyboardImage'])

function isVideoReferenceNodeKind(kind: string): boolean {
  return kind === 'video' || kind === 'composeVideo'
}

function getReferenceOrderForTargetNode(nodes: Node[], targetId: string): string[] {
  const targetNode = nodes.find((node) => node.id === targetId)
  const data = getNodeDataRecord(targetNode)
  const raw = data.upstreamReferenceOrder
  if (!Array.isArray(raw)) return []
  return raw
    .map((item) => (typeof item === 'string' ? item.trim() : ''))
    .filter(Boolean)
}

function applyReferenceOrder<T extends { sourceNodeId: string }>(items: T[], order: string[]): T[] {
  if (!items.length || !order.length) return items
  const rankById = new Map(order.map((id, index) => [id, index] as const))
  return [...items].sort((left, right) => {
    const leftRank = rankById.get(left.sourceNodeId)
    const rightRank = rankById.get(right.sourceNodeId)
    if (leftRank === undefined && rightRank === undefined) return 0
    if (leftRank === undefined) return 1
    if (rightRank === undefined) return -1
    return leftRank - rightRank
  })
}

function getNodeDataRecord(node: Pick<Node, 'data'> | null | undefined): NodeDataRecord {
  const raw = node?.data
  return raw && typeof raw === 'object' ? (raw as NodeDataRecord) : {}
}

function getTrimmedString(value: unknown): string {
  return typeof value === 'string' ? value.trim() : ''
}

function getRecordArray(value: unknown): UnknownRecord[] {
  if (!Array.isArray(value)) return []
  return value.filter((item): item is UnknownRecord => Boolean(item) && typeof item === 'object')
}

function resolvePrimaryIndex(length: number, rawIndex: unknown): number {
  return typeof rawIndex === 'number' && rawIndex >= 0 && rawIndex < length ? rawIndex : 0
}

export function getNodeLabel(node: Node): string {
  const data = getNodeDataRecord(node)
  return getTrimmedString(data.label) || String(node.id)
}

function getPrimaryImageResultRecord(node: Node | null | undefined): UnknownRecord | null {
  const data = getNodeDataRecord(node)
  const results = getRecordArray(data.imageResults)
  if (results.length === 0) return null
  const primaryIndex = resolvePrimaryIndex(results.length, data.imagePrimaryIndex)
  return results[primaryIndex] || results[0] || null
}

export function extractNodePrimaryAssetReference(node: Node | null | undefined): NodePrimaryAssetReference | null {
  if (!node) return null
  const data = getNodeDataRecord(node)
  const url = pickPrimaryImageFromNode(node)
  if (!isRemoteUrl(url)) return null

  const primaryResult = getPrimaryImageResultRecord(node)
  const assetId =
    getTrimmedString(primaryResult?.assetId) ||
    getTrimmedString(data.assetId) ||
    ''
  const displayName =
    getTrimmedString(primaryResult?.assetName) ||
    getTrimmedString(primaryResult?.title) ||
    getTrimmedString(data.assetName) ||
    getNodeLabel(node)
  const assetRefId =
    getTrimmedString(primaryResult?.assetRefId) ||
    getTrimmedString(data.assetRefId) ||
    buildAssetRefId({
      assetId: assetId || null,
      name: displayName || null,
      title: getNodeLabel(node),
      fallbackPrefix: 'ref',
    })

  return {
    url,
    assetId: assetId || null,
    assetRefId,
    displayName,
  }
}

export function pickPrimaryImageFromNode(node: Node | null | undefined): string {
  const data = getNodeDataRecord(node)
  const results = getRecordArray(data.imageResults)
  const primaryIndex = resolvePrimaryIndex(results.length, data.imagePrimaryIndex)
  const primaryFromResults = getTrimmedString(results[primaryIndex]?.url)
  const primaryFallback = getTrimmedString(data.imageUrl)
  if (primaryFromResults || primaryFallback) return primaryFromResults || primaryFallback

  const storyboardCells = getRecordArray(data.storyboardEditorCells)
  const firstStoryboardCellImage = storyboardCells
    .map((cell) => getTrimmedString(cell.imageUrl))
    .find(Boolean)

  return firstStoryboardCellImage || ''
}

export function pickVideoTailFrameFromNode(node: Node | null | undefined): string {
  const data = getNodeDataRecord(node)
  const results = getRecordArray(data.videoResults)
  const primaryIndex = resolvePrimaryIndex(results.length, data.videoPrimaryIndex)
  const fromResults = getTrimmedString(results[primaryIndex]?.thumbnailUrl) || getTrimmedString(results[0]?.thumbnailUrl)
  const fromNode = getTrimmedString(data.videoThumbnailUrl)
  return fromResults || fromNode || ''
}

export function pickVideoUrlFromNode(node: Node | null | undefined): string {
  const data = getNodeDataRecord(node)
  const results = getRecordArray(data.videoResults)
  const primaryIndex = resolvePrimaryIndex(results.length, data.videoPrimaryIndex)
  const fromResults = getTrimmedString(results[primaryIndex]?.url) || getTrimmedString(results[0]?.url)
  return fromResults || getTrimmedString(data.videoUrl) || ''
}

export function collectPoseReferenceUrlsFromNode(node: Node | null | undefined): string[] {
  const data = getNodeDataRecord(node)
  const output: string[] = []
  const poseRefs = Array.isArray(data.poseReferenceImages) ? data.poseReferenceImages : []
  if (poseRefs.length > 0) {
    poseRefs.forEach((value) => {
      const url = getTrimmedString(value)
      if (url) output.push(url)
    })
    return output
  }
  const stickmanUrl = getTrimmedString(data.poseStickmanUrl)
  if (stickmanUrl) output.push(stickmanUrl)
  return output
}

export function replicaReplacementImageNodeIds(asset: Node, nodes: Node[]): string[] {
  const refs = Array.isArray(asset.data.referenceImageNodeIds) ? asset.data.referenceImageNodeIds : []
  const replacements = Array.isArray(asset.data.replicaReplacesReferenceNodeIds) ? asset.data.replicaReplacesReferenceNodeIds : refs.filter(ref => {
    const original = nodes.find(node => node.id === ref)
    return original && asset.data.replicaAssetSubject && original.data.replicaAssetSubject === asset.data.replicaAssetSubject && original.data.replicaAssetRole === asset.data.replicaAssetRole
  })
  return replacements.filter((id): id is string => typeof id === 'string' && id !== asset.id)
}

export function removedReferenceVersionIds(nodes: Node[], targetId: string, sourceId: string, edges: Edge[]): string[] {
  const data = nodes.find(node => node.id === targetId)?.data
  const candidates = new Set([...(Array.isArray(data?.referenceImageNodeIds) ? data.referenceImageNodeIds : []), ...edges.filter(edge => edge.target === targetId).map(edge => edge.source)])
  const removed = new Set([sourceId])
  let previous = -1
  while (removed.size !== previous) {
    previous = removed.size
    for (const node of nodes) {
      if (!candidates.has(node.id) || !node.data.replicaAssetRole) continue
      const replacements = replicaReplacementImageNodeIds(node, nodes)
      if (removed.has(node.id) || replacements.some(id => removed.has(id))) { removed.add(node.id); replacements.forEach(id => removed.add(id)) }
    }
  }
  return [...removed]
}

export function removedReferenceImagePatch(data: Record<string, unknown>, sourceNodeId: string, previewUrl: string, versions: readonly string[] = []): Record<string, unknown> {
  const ids = Array.isArray(data.referenceImageNodeIds) ? data.referenceImageNodeIds : []
  const excluded = Array.isArray(data.excludedReferenceImageNodeIds) ? data.excludedReferenceImageNodeIds : []
  const removed = new Set([sourceNodeId, ...versions])
  return {
    referenceImageNodeIds: ids.filter(id => !removed.has(String(id))),
    excludedReferenceImageNodeIds: [...new Set([...excluded, ...removed])],
    referenceImages: Array.isArray(data.referenceImages) ? data.referenceImages.filter(url => url !== previewUrl) : [],
    referenceImageAutoUrls: Array.isArray(data.referenceImageAutoUrls) ? data.referenceImageAutoUrls.filter(url => url !== previewUrl) : [],
    styleImages: Array.isArray(data.styleImages) ? data.styleImages.filter(url => url !== previewUrl) : [],
    roleCardReferenceImages: Array.isArray(data.roleCardReferenceImages) ? data.roleCardReferenceImages.filter(url => url !== previewUrl) : [],
    assetInputs: Array.isArray(data.assetInputs) ? data.assetInputs.filter(input => !input || typeof input !== 'object' || (input as Record<string, unknown>).url !== previewUrl) : [],
    anchorBindings: Array.isArray(data.anchorBindings) ? data.anchorBindings.map(binding => binding && typeof binding === 'object' && (binding as Record<string, unknown>).imageUrl === previewUrl ? { ...binding as Record<string, unknown>, imageUrl: '' } : binding) : [],
  }
}

export function selectReferenceImageNodes(nodes: Node[], targetId: string, candidateIds: readonly string[]): { nodeIds: string[]; suppressedUrls: Set<string> } {
  const target = nodes.find(node => node.id === targetId)
  const excluded = new Set(Array.isArray(target?.data.excludedReferenceImageNodeIds) ? target.data.excludedReferenceImageNodeIds : [])
  const byId = new Map(nodes.map(node => [node.id, node]))
  const selected = new Set(candidateIds.filter(id => !excluded.has(id)))
  const suppressed = new Set<string>([...excluded].filter((id): id is string => typeof id === 'string'))
  for (const id of [...selected]) {
    const asset = byId.get(id)
    if (!asset?.data.replicaAssetRole) continue
    const ids = replicaReplacementImageNodeIds(asset, nodes)
    if (pickPrimaryImageFromNode(asset)) {
      ids.forEach(ref => { selected.delete(ref); suppressed.add(ref) })
    } else {
      ids.filter(ref => !excluded.has(ref) && pickPrimaryImageFromNode(byId.get(ref))).forEach(ref => selected.add(ref))
    }
  }
  const suppressedUrls = new Set<string>()
  for (const id of suppressed) {
    const node = byId.get(id)
    const data = getNodeDataRecord(node)
    for (const url of [pickPrimaryImageFromNode(node), getTrimmedString(data.imageUrl), ...getRecordArray(data.imageResults).map(result => getTrimmedString(result.url))]) if (url) suppressedUrls.add(url)
  }
  // Reused asset aliases can share the original image URL; retain the chosen version once.
  for (const id of selected) { const url = pickPrimaryImageFromNode(byId.get(id)); if (url && !excluded.has(id) && !suppressed.has(id)) suppressedUrls.delete(url) }
  return { nodeIds: [...selected].filter(id => !suppressed.has(id)), suppressedUrls }
}

export function collectOrderedUpstreamMediaSources(
  nodes: Node[],
  edges: Edge[],
  targetId: string,
): {
  imageSources: OrderedUpstreamImageSource[]
  videoTailSource: OrderedUpstreamVideoTailSource | null
} {
  const target=nodes.find(n=>n.id===targetId),excluded=new Set(target?.data.referenceImageMode==='optional'&&Array.isArray(target.data.excludedReferenceImageNodeIds)?target.data.excludedReferenceImageNodeIds:[])
  const inbound = edges.filter((edge) => edge.target === targetId&&!excluded.has(edge.source))
  if (target?.data.kind === 'video') {
    const explicit = Array.isArray(target.data.referenceImageNodeIds) ? target.data.referenceImageNodeIds : []
    const selection = selectReferenceImageNodes(nodes, targetId, [...inbound.map(edge => edge.source), ...explicit.filter((id): id is string => typeof id === 'string')])
    const selected = new Set(selection.nodeIds)
    for (let i = inbound.length - 1; i >= 0; i--) if (!selected.has(inbound[i].source)) inbound.splice(i, 1)
    for (const id of selection.nodeIds) if (!inbound.some(edge => edge.source === id)) inbound.push({ id: `reference:${targetId}:${id}`, source: id, target: targetId })
  }
  if (inbound.length === 0) {
    return {
      imageSources: [],
      videoTailSource: null,
    }
  }

  const imageSources: OrderedUpstreamImageSource[] = []
  const seen = new Set<string>()
  let videoTailSource: OrderedUpstreamVideoTailSource | null = null

  for (const edge of [...inbound].reverse()) {
    const sourceNode = nodes.find((node) => node.id === edge.source)
    if (!sourceNode || seen.has(sourceNode.id)) continue

    const data = getNodeDataRecord(sourceNode)
    const kind = getTrimmedString(data.kind)
    if (!kind) continue

    if (!videoTailSource && isVideoReferenceNodeKind(kind)) {
      const previewUrl = pickVideoTailFrameFromNode(sourceNode)
      const videoUrl = pickVideoUrlFromNode(sourceNode)
      seen.add(sourceNode.id)
      if (isRemoteUrl(previewUrl) || isRemoteUrl(videoUrl)) {
        videoTailSource = {
          edgeId: edge.id,
          node: sourceNode,
          previewUrl,
          videoUrl,
        }
      }
      continue
    }

    if (!IMAGE_REFERENCE_NODE_KINDS.has(kind)) continue

    seen.add(sourceNode.id)
    imageSources.push({
      edgeId: edge.id,
      node: sourceNode,
    })
  }

  // Video image references follow connection/insertion order. Keep the reverse
  // traversal above for selecting the most recently connected video tail frame.
  // Explicit importer/editor order still takes precedence below.
  if (target?.data.kind === 'video') imageSources.reverse()

  const referenceOrder = getReferenceOrderForTargetNode(nodes, targetId)
  const orderedImageSources = applyReferenceOrder(
    imageSources.map((item) => ({ ...item, sourceNodeId: item.node.id })),
    referenceOrder,
  ).map(({ sourceNodeId: _sourceNodeId, ...item }) => item)
  const orderedVideoTailSource = videoTailSource
    ? applyReferenceOrder(
        [{ ...videoTailSource, sourceNodeId: videoTailSource.node.id }],
        referenceOrder,
      )[0] ?? null
    : null

  return {
    imageSources: orderedImageSources,
    videoTailSource: orderedVideoTailSource,
  }
}

export function collectOrderedUpstreamReferenceItems(
  nodes: Node[],
  edges: Edge[],
  targetId: string,
): OrderedUpstreamReferenceItem[] {
  const { imageSources, videoTailSource } = collectOrderedUpstreamMediaSources(nodes, edges, targetId)
  const items: OrderedUpstreamReferenceItem[] = []

  const target=nodes.find(node=>node.id===targetId)
  if (target?.data.videoModel===DOUBAO_CANVAS_VIDEO_MODEL) {
    for(const source of collectOrderedUpstreamVideoSources(nodes,edges,targetId))items.push({edgeId:source.edgeId,sourceNodeId:source.node.id,sourceKind:'video',label:getNodeLabel(source.node),previewUrl:source.previewUrl,videoUrl:source.videoUrl})
  } else if (videoTailSource) {
    items.push({
      edgeId: videoTailSource.edgeId,
      sourceNodeId: videoTailSource.node.id,
      sourceKind: 'video',
      label: getNodeLabel(videoTailSource.node),
      previewUrl: videoTailSource.previewUrl,
      videoUrl: videoTailSource.videoUrl,
    })
  }

  imageSources.forEach(({ edgeId, node }) => {
    const previewUrl = pickPrimaryImageFromNode(node)
    if (!isRemoteUrl(previewUrl)) return
    const kind = getTrimmedString(getNodeDataRecord(node).kind)
    items.push({
      edgeId,
      sourceNodeId: node.id,
      sourceKind: kind === 'imageEdit' ? 'imageEdit' : 'image',
      label: getNodeLabel(node),
      previewUrl,
    })
  })

  return applyReferenceOrder(items, getReferenceOrderForTargetNode(nodes, targetId))
}

/** Full source videos, not extracted frames. Missing/temporary URLs remain visible for validation. */
export function collectOrderedUpstreamVideoSources(nodes:Node[],edges:Edge[],targetId:string):OrderedUpstreamVideoTailSource[] {
  const target=nodes.find(node=>node.id===targetId),excluded=new Set(Array.isArray(target?.data.excludedReferenceImageNodeIds)?target.data.excludedReferenceImageNodeIds:[])
  const seen=new Set<string>(),sources:OrderedUpstreamVideoTailSource[]=[]
  for(const edge of edges){
    if(edge.target!==targetId||excluded.has(edge.source)||seen.has(edge.source))continue
    const node=nodes.find(source=>source.id===edge.source)
    if(!node||!['video','videoCompose','composeVideo'].includes(String(node.data.kind)))continue
    seen.add(node.id);sources.push({edgeId:edge.id,node,previewUrl:pickVideoTailFrameFromNode(node),videoUrl:pickVideoUrlFromNode(node)})
  }
  return applyReferenceOrder(sources.map(source=>({...source,sourceNodeId:source.node.id})),getReferenceOrderForTargetNode(nodes,targetId))
}
