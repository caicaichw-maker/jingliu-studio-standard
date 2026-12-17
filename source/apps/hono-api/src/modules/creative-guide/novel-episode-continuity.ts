import type { AppContext } from '../../types'
import type { CreativeGuideScope } from '../../../../../packages/schemas/creative-guide'
import { NovelEpisodeContextSchema } from '../../../../../packages/schemas/novel-episode'
import { NovelScriptSchema, NovelVisualStyleSchema } from '../../../../../packages/schemas/novel-authoring'
import { getCreativeGuide } from './creative-guide.service'
import { guideContentHash } from './creative-guide.domain'
import { loadNovelGraph, type NovelGraph } from './novel-authoring.graph'

/** Actual confirmed predecessor evidence; no guessed recap and no extra model request. */
export async function loadNovelEpisodeContinuity(c: AppContext, owner: string, scope: CreativeGuideScope, graph: NovelGraph) {
  const contexts = graph.nodes.filter(node => node.data.novelEpisodeContext !== undefined)
  if (!contexts.length) return null
  if (contexts.length !== 1) throw new Error('本集存在多个承接来源，请保留一个明确的承接设置')
  const context = NovelEpisodeContextSchema.parse(contexts[0].data.novelEpisodeContext)
  if (!context.previousCanvas) return { handoffNote: context.handoffNote, previous: null }
  const previous = context.previousCanvas
  if (previous.projectId !== scope.projectId) throw new Error('跨集承接来源不属于当前项目')
  if (previous.kind === (scope.chapterId ? 'chapter' : 'flow') && previous.canvasId === (scope.chapterId || scope.flowId)) throw new Error('不能把本集自身作为上一集')
  const previousScope = { projectId: previous.projectId, flowId: previous.canvasId, ...(previous.kind === 'chapter' ? { chapterId: previous.canvasId } : {}) }
  const saved = await loadNovelGraph(c, owner, previousScope), guide = await getCreativeGuide(c, owner, previousScope)
  const stage = guide?.stages.find(stage => stage.id === 'script')
  if (!stage || stage.status !== 'confirmed') throw new Error('上一集尚无已确认剧本，请先确认上一集剧本后继续')
  if (guideContentHash(stage, saved.graph.nodes) !== stage.contentHash) throw new Error('上一集剧本在确认后发生变化，请先重新确认上一集')
  const scriptNode = saved.graph.nodes.find(node => stage.nodeIds.includes(node.id))
  if (!scriptNode) throw new Error('上一集已确认剧本节点不存在')
  const script = NovelScriptSchema.parse(scriptNode.data.novelScriptArtifact)
  const productionNodes = saved.graph.nodes.filter(node => node.data.novelScriptNodeId === scriptNode.id)
  const styles = [...new Map(productionNodes.filter(node => node.data.novelVisualStyle !== undefined && node.data.sourceMaterialAssetId === undefined).map(node => {
    const style = NovelVisualStyleSchema.parse(node.data.novelVisualStyle)
    return [JSON.stringify(style), style] as const
  })).values()]
  if (styles.length > 1) throw new Error('上一集存在多个制作画风，请先统一上一集画风再继承')
  return { handoffNote: context.handoffNote, previous: { scope: previous, scriptNodeId: scriptNode.id, scriptHash: stage.contentHash, script,
    visualStyle: styles[0] ?? null,
    assets: productionNodes.filter(node => node.data.kind === 'image').map(node => ({ nodeId: node.id, name: node.data.label, role: node.data.novelAssetRole || node.data.referenceType, voice: node.data.voice, stateVersion: node.data.stateVersion, imageUrl: node.data.imageUrl, sourceMaterialAssetId: node.data.sourceMaterialAssetId, sourceMaterialAssetVersionId: node.data.sourceMaterialAssetVersionId })),
    lastShot: productionNodes.filter(node => node.data.kind === 'video').at(-1)?.data ?? null,
  } }
}
