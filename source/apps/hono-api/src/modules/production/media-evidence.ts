import { z } from 'zod/v4'
import type { AppContext } from '../../types'
import type { ProScope } from '../../../../../packages/schemas/novel-pro'
import { loadNovelGraph } from '../creative-guide/novel-authoring.graph'
import { readLocalCreativeMedia } from '../creative-guide/creative-media-analysis'
import { prepareCreativeVideoPackage, type CreativeMediaPart } from '../creative-guide/creative-video-evidence'
import { replicaSourceAspect } from '../../../../../packages/schemas/compact-canvas-plan'

const inputsSchema = z.array(z.object({ nodeId: z.string().min(1), mediaType: z.enum(['image', 'video']), role: z.string().min(1), url: z.string().optional() }).passthrough()).min(1).max(12)

/** Scope and exact live node identity are checked before any local media bytes are read. */
export async function loadScopedMediaEvidence(c: AppContext, owner: string, scope: ProScope, raw: unknown, rawAudioTransport:unknown='source') {
  const audioTransport=z.enum(['source','speech-16k-mono']).parse(rawAudioTransport)
  const inputs = inputsSchema.parse(raw)
  if (new Set(inputs.map(input => input.nodeId)).size !== inputs.length) throw new Error('媒体引用重复，请重新选择')
  if (inputs.filter(input => input.mediaType === 'video').length !== 1) throw new Error('请明确附上一条原视频，每次拆解一条')
  const { graph } = await loadNovelGraph(c, owner, scope)
  const selected = inputs.map(input => {
    const node = graph.nodes.find(node => node.id === input.nodeId)
    const url = node?.data[input.mediaType === 'video' ? 'videoUrl' : 'imageUrl']
    if (!node || typeof url !== 'string' || !url || node.data.kind !== input.mediaType && !(input.mediaType === 'image' && node.data.kind === 'imageEdit')) throw new Error('所选媒体不属于当前画布或已经不可用')
    if (input.url && input.url !== url) throw new Error('所选媒体版本已变化，请重新附上当前版本')
    return { input, node, url }
  })
  const video = selected.find(item => item.input.mediaType === 'video')!
  const original = await readLocalCreativeMedia(video.url, 'video')
  const prepared = await prepareCreativeVideoPackage(original.dataUrl,audioTransport)
  const mediaParts: CreativeMediaPart[] = [...prepared.parts]
  const references: { id: string; sourceId: string; name: string; usage: 'reference' | 'information'; role: string | null }[] = []
  for (const item of selected.filter(item => item.input.mediaType === 'image')) {
    const information = item.input.role === 'context'
    const role = item.node.data.novelAssetRole ?? item.node.data.replicaAssetRole ?? item.node.data.referenceType
    if (!information && !['character', 'pet', 'scene', 'prop'].includes(String(role))) throw new Error('请先明确每张图片的生成参考类别，或将其标为事实资料')
    const image = await readLocalCreativeMedia(item.url, 'image')
    const reference = { id: item.node.id, sourceId: JSON.stringify([scope.chapterId ? 'chapter' : 'flow', scope.flowId, item.node.id]), name: String(item.node.data.label || item.node.id), usage: information ? 'information' as const : 'reference' as const, role: information ? null : String(role) }
    references.push(reference)
    mediaParts.push({ type: 'text', text: JSON.stringify(reference) }, { type: 'image_url', image_url: { url: image.dataUrl } })
  }
  return { scope, sourceMedia: { nodeId: video.node.id, name: String(video.node.data.label || video.node.id), contentHash: original.contentHash, duration: prepared.duration, width: prepared.width, height: prepared.height, aspect: replicaSourceAspect(prepared.width, prepared.height), frameDuration: prepared.frameDuration, audio:prepared.audio }, references, mediaParts }
}
