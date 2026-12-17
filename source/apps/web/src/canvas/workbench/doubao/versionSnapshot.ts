import { z } from 'zod'
import type { Node, Edge } from '@xyflow/react'
import type { DoubaoGenerationDraft } from '../../../ui/doubao/doubaoNodeDraft'

const media = z.object({ name: z.string(), url: z.string() })
export const versionSchema = z.object({
  prompt: z.string(), submitted: z.string().optional(), model: z.string(), modelName: z.string(),
  ratio: z.string(), duration: z.number().positive(), resolution: z.string(), mode: z.enum(['canvas','chat','api']),
  createdAt: z.string(), images: z.array(media), videos: z.array(media),
  ids: z.array(z.string()), inline: z.boolean(), hint: z.string().optional(),
  captions: z.record(z.string(), z.object({ name: z.string(), usage: z.string(), inheritUsage: z.literal(false).optional() })).optional()
})
export type VersionSnapshot = z.infer<typeof versionSchema>
export function readVersion(value: unknown) {
  const result = versionSchema.safeParse(value)
  return result.success ? result.data : null
}

export function captureVersion(node: Node, graph: { nodes: Node[]; edges: Edge[] }, draft: DoubaoGenerationDraft,
  mode: VersionSnapshot['mode'], model: string, modelName: string): VersionSnapshot {
  const data = node.data
  const assets = new Set(graph.nodes.filter(n => ['image','imageEdit'].includes(String(n.data.kind))).map(n => n.id))
  const linked = graph.edges.filter(e => e.target === node.id && assets.has(e.source)).map(e => e.source)
  const order = Array.isArray(data.upstreamReferenceOrder) ? data.upstreamReferenceOrder :
    Array.isArray(data.referenceImageNodeIds) ? data.referenceImageNodeIds : []
  const ids = [...new Set([...order.filter((id): id is string => typeof id === 'string' && linked.includes(id)), ...linked])]
  const captions = versionSchema.shape.captions.safeParse(data.referenceImageDescriptions)
  return { prompt: draft.prompt, submitted: draft.submissionPrompt, model, modelName, mode,
    ratio: draft.ratio, duration: draft.duration, resolution: String(data.videoResolution || draft.outputHints?.resolution || ''),
    createdAt: new Date().toISOString(), images: draft.references.map(({ name, url }) => ({ name, url })),
    videos: draft.videos ?? [], ids, inline: data.doubaoReferenceLegendMode === 'inline',
    hint: draft.outputHints?.text, captions: captions.success ? captions.data : undefined }
}

export function preservePrimary(data: Record<string, unknown>, video: string) {
  const versions: unknown[] = Array.isArray(data.videoResults) ? data.videoResults : []
  if (!video || versions.some(row => row && typeof row === 'object' && 'url' in row && row.url === video)) return {}
  return { videoPrimaryIndex: versions.length, videoResults: [...versions, {
    url: video, title: data.videoTitle, assetId: data.assetId, thumbnailUrl: data.videoThumbnailUrl, duration: data.videoDuration,
  }] }
}
