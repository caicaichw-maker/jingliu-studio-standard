import { useRFStore } from '../../store'
import { requireWorkbenchScope, assertWorkbenchScope } from '../workbenchScope'
import { readVideoClipRunId } from '../../videoClipCanvasFacts'
import { persistCodexCanvasBeforeDispatch } from '../../../ui/chat/codex/codexCanvasPersistence'
import { buildDoubaoNodeDraft } from '../../../ui/doubao/doubaoNodeDraft'
import { patchBatch, referencePatch, saveBatch, type BatchUndo } from '../../../workbench-studio/studioShotBatch'
import { projectStudioEpisodeData } from '../../../workbench-studio/studioProjectData'
import type { VersionSnapshot } from './versionSnapshot'
import type { Edge, Node } from '@xyflow/react'

export function configurationPatch(graph: { nodes: Node[]; edges: Edge[] }, scope: string, id: string, config: VersionSnapshot) {
  const node = graph.nodes.find(n => n.id === id)
  if (!node || node.data.generationLocked === true || readVideoClipRunId(node.data)) throw Error('分镜已锁定或受原任务保护')
  const { shots, assets } = projectStudioEpisodeData(graph.nodes, graph.edges)
  const shot = shots.find(s => s.id === id)
  if (!shot || config.ids.some(ref => !assets.some(a => a.id === ref))) throw Error('原参考资产已缺失，无法恢复配置')
  if (config.ids.length > 10 || new Set(config.ids).size !== config.ids.length) throw Error('参考图数量或顺序无效')
  const refs = JSON.stringify(shot.refIds) === JSON.stringify(config.ids) ? undefined :
    referencePatch(node, { id, oldRefs: shot.refIds, newRefs: config.ids }, graph)
  const after: Record<string, unknown> = {
    ...refs?.after, prompt: config.prompt, videoSize: config.ratio, aspect: config.ratio,
    videoDurationSeconds: config.duration, durationSeconds: config.duration, duration: config.duration,
    videoResolution: config.resolution || undefined, referenceImageDescriptions: config.captions,
    doubaoReferenceLegendMode: config.inline ? 'inline' : undefined,
    ...(config.mode !== 'api' ? { doubaoCreationMode: config.mode,
      doubaoOutputHintOverrides: { [config.resolution === '720p' ? '720p' : 'auto']: config.hint } } : {}),
  }
  const before = Object.fromEntries(Object.keys(after).map(k => [k, node.data[k]]))
  const batch: BatchUndo = { scope, label: '生成配置', patches: [{ id, before, after, links: refs?.links }] }
  const next = patchBatch(graph, batch, false)
  const draft = buildDoubaoNodeDraft(id, next.nodes, next.edges, { videoModel: config.model })
  const inputs = draft.references.map(({ name, url }) => ({ name, url }))
  if (JSON.stringify(inputs) !== JSON.stringify(config.images) || JSON.stringify(draft.videos ?? []) !== JSON.stringify(config.videos)
    || draft.duration !== config.duration || draft.ratio !== config.ratio ||
    (config.submitted !== undefined && draft.submissionPrompt !== config.submitted)) {
    throw Error('原参考素材或生成参数已变化，无法完整恢复。已保留当前配置。')
  }
  return batch
}

export async function restoreGeneration(id: string, config: VersionSnapshot) {
  const scope = requireWorkbenchScope()
  const batch = configurationPatch(useRFStore.getState(), scope.provenance, id, config)
  await saveBatch(batch, false, async () => {
    assertWorkbenchScope(scope)
    const saved = await persistCodexCanvasBeforeDispatch({ chapterId: scope.chapterId, flowId: scope.flowId })
    assertWorkbenchScope(scope)
    if (saved.flowId !== scope.flowId || saved.chapterId !== scope.chapterId) throw Error('未能确认分镜保存')
    return saved.canvasRevision ?? 0
  })
}
