import { isDoubaoDesktopModel } from '../../ui/doubao/doubaoVideoModel'
import type { Edge, Node } from '@xyflow/react'
import type { CreativeGuide } from '../../ui/creative-guide/creativeGuideClient'
import type { WorkbenchItem } from './workbenchModel'
import { collectOrderedUpstreamReferenceItems, removedReferenceImagePatch, removedReferenceVersionIds, selectReferenceImageNodes } from '../nodes/taskNode/upstreamReferences'
import { readReferenceImageDescriptions } from '../nodes/taskNode/referenceImageDescriptions'
import { buildDoubaoNodeDraft } from '../../ui/doubao/doubaoNodeDraft'
import { collectNodeReferenceImageUrls } from '../../runner/nodeReferenceInputs'

export const PRODUCTION_PHASES = [
  { id: 'prepare', label: '内容准备' }, { id: 'assets', label: '资产制作' },
  { id: 'shots', label: '分镜制作' }, { id: 'delivery', label: '成片' },
] as const
export type ProductionPhase = typeof PRODUCTION_PHASES[number]['id']
export const readString = (value: unknown): string => typeof value === 'string' ? value : ''
export const stringIds = (value: unknown): string[] => Array.isArray(value) ? value.filter((id): id is string => typeof id === 'string') : []

/** Edit the field that owns this document; generated result history remains immutable. */
export function productionDocument(data: Record<string, unknown>, projectedText: string): { value: string; field: string | null } {
  if (Array.isArray(data.textResults) && data.textResults.some(result => typeof result === 'string' ? result.trim() : result && typeof result === 'object' && readString((result as Record<string, unknown>).text).trim())) return { value: projectedText, field: null }
  for (const field of ['text', 'content', 'scriptText', 'scriptContent', 'scriptDoc', 'script', 'markdown', 'chapterText', 'storyboardScript']) {
    if (readString(data[field]).trim()) return { value: readString(data[field]), field }
  }
  return projectedText && projectedText !== readString(data.prompt) ? { value: projectedText, field: null } : { value: readString(data.prompt), field: 'prompt' }
}

/** Scope comes from persisted stage membership, never a prompt or filename guess. */
export function productionBatchItems(items: WorkbenchItem[], nodes: Node[], guide: CreativeGuide | null, batchId: string | null): WorkbenchItem[] {
  if (!guide || !batchId) return items
  const batch = guide.batches?.find(entry => entry.id === batchId)
  const ids = new Set([batch?.sourceNodeId, ...(batch?.materialNodeIds ?? []), ...guide.stages.filter(stage => stage.batchId === batchId).flatMap(stage => stage.nodeIds),
    ...nodes.filter(node => node.data.workbenchBatchId === batchId).map(node => node.id)])
  return items.filter(item => ids.has(item.id))
}

export function productionOutputs(items: WorkbenchItem[], phase: ProductionPhase, sourceIds: ReadonlySet<string>): WorkbenchItem[] {
  if (phase === 'prepare') return items.filter(item => sourceIds.has(item.id) || item.kind === 'text' || item.category === 'script')
  if (phase === 'assets') return items.filter(item => !sourceIds.has(item.id) && !['video', 'final', 'audio', 'script'].includes(item.category) && (item.kind === 'image' || item.kind === 'imageEdit' || item.imageUrl || ['character', 'scene', 'prop', 'storyboard'].includes(item.category)))
  if (phase === 'shots') return items.filter(item => !sourceIds.has(item.id) && item.category === 'video')
  return items.filter(item => !sourceIds.has(item.id) && (item.category === 'final' || (item.category === 'video' && item.videoUrl)))
}

export type ProductionReference = { id: string; nodeId: string | null; url: string; name: string; usage: string }
export function productionReferences(nodes: Node[], edges: Edge[], targetId: string): ProductionReference[] {
  const node = nodes.find(entry => entry.id === targetId)
  const linked = collectOrderedUpstreamReferenceItems(nodes, edges, targetId).filter(item => item.sourceKind !== 'video')
  const refs: ProductionReference[] = linked.map(item => ({ id: item.sourceNodeId, nodeId: item.sourceNodeId, url: item.previewUrl, name: item.label, usage: '' }))
  const descriptions = readReferenceImageDescriptions(node?.data.referenceImageDescriptions)
  for (const ref of refs) {
    const description = descriptions[ref.nodeId!]
    if (description) { ref.name = description.name || ref.name; ref.usage = description.usage }
  }
  const raw = [...collectNodeReferenceImageUrls(node?.data, Number.MAX_SAFE_INTEGER), ...['firstFrameUrl', 'veoFirstFrameUrl', 'lastFrameUrl', 'veoLastFrameUrl'].map(field => readString(node?.data[field])).filter(Boolean)]
  const selection = selectReferenceImageNodes(nodes, targetId, [...linked.map(ref => ref.sourceNodeId), ...stringIds(node?.data.referenceImageNodeIds)])
  for (const url of raw) if (!selection.suppressedUrls.has(url) && !refs.some(ref => ref.url === url)) refs.push({ id: `url:${url}`, nodeId: null, url, name: '上传参考图', usage: '' })
  if (node?.data.kind === 'video' && isDoubaoDesktopModel(node.data.videoModel)) return buildDoubaoNodeDraft(targetId, nodes, edges).references.map(reference => {
    const linked = refs.find(ref => ref.url === reference.url)
    return linked ?? { id: `url:${reference.url}`, nodeId: null, url: reference.url, name: reference.name, usage: '' }
  })
  return refs
}

/** Delete the whole reference slot exactly as the canvas does; hidden versions cannot return. */
export function removeProductionReference(nodes: Node[], edges: Edge[], targetId: string, ref: ProductionReference): { patch: Record<string, unknown>; edges: Edge[] } {
  const data = nodes.find(node => node.id === targetId)?.data ?? {}
  const versions = ref.nodeId ? removedReferenceVersionIds(nodes, targetId, ref.nodeId, edges) : []
  const patch = removedReferenceImagePatch(data, ref.nodeId ?? '', ref.url, versions)
  if (data.firstFrameUrl === ref.url || data.veoFirstFrameUrl === ref.url) Object.assign(patch, { firstFrameUrl: '', veoFirstFrameUrl: '', firstFrameFromNodeId: null })
  if (data.lastFrameUrl === ref.url || data.veoLastFrameUrl === ref.url) Object.assign(patch, { lastFrameUrl: '', veoLastFrameUrl: '', lastFrameFromNodeId: null })
  return { patch, edges: edges.filter(edge => edge.target !== targetId || !versions.includes(edge.source)) }
}

export function resultVersions(node: Node | undefined, kind: 'image' | 'video'): Array<{ url: string; index: number }> {
  const results: unknown = node?.data[`${kind}Results`]
  if (!Array.isArray(results)) return []
  return results.flatMap((entry: unknown, index) => {
    const url = entry && typeof entry === 'object' ? readString((entry as Record<string, unknown>).url) : ''
    return url ? [{ url, index }] : []
  })
}
