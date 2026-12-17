import type { Edge, Node } from '@xyflow/react'
import { useRFStore } from '../canvas/store'
import { useUIStore } from '../ui/uiStore'
import { persistCodexCanvasBeforeDispatch } from '../ui/chat/codex/codexCanvasPersistence'
import type { CreativeGuideScope } from '../ui/creative-guide/creativeGuideClient'
import { buildShotPromptUpdatePatch } from './studioDoubaoPromptUtils'

export const MAX_SHOT_REFERENCES = 10

async function persistScope(scope: CreativeGuideScope | null): Promise<void> {
  if (!scope) return
  await persistCodexCanvasBeforeDispatch({
    flowId: scope.chapterId ? null : scope.flowId,
    chapterId: scope.chapterId ?? null,
  }).catch(() => undefined)
}

function makeShotNodeId(): string {
  const rand = typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID().slice(0, 8)
    : Math.random().toString(36).slice(2, 10)
  return `studio_shot_${Date.now().toString(36)}_${rand}`
}

export function makeReferenceEdge(shotId: string, assetId: string): Edge {
  return {
    id: `${shotId}-ref-${assetId}`,
    source: assetId,
    target: shotId,
    sourceHandle: 'out-image',
    targetHandle: 'in-any',
    type: 'default',
    data: {
      executionRole: 'reference_only',
      relationKind: 'optional_image_reference',
    },
  }
}

/** 原子写入某条分镜的有序参考图列表（严格对齐 production-import.ts 与 doubaoNodeDraft.ts 协议） */
export async function setShotReferenceAssetIds(
  shotId: string,
  orderedAssetIds: readonly string[],
  scope: CreativeGuideScope | null,
): Promise<void> {
  const uniqueIds = Array.from(new Set(orderedAssetIds.map((id) => id.trim()).filter(Boolean)))
  if (uniqueIds.length > MAX_SHOT_REFERENCES) {
    throw new Error(`单条分镜最多绑定 ${MAX_SHOT_REFERENCES} 张参考图`)
  }

  useRFStore.setState((state) => {
    const assetIdSet = new Set(
      state.nodes
        .filter((node) => {
          const kind = String((node.data as Record<string, unknown>)?.kind ?? '')
          return kind === 'image' || kind === 'imageEdit'
        })
        .map((node) => node.id),
    )

    // 保留该分镜指向非图片资产的边（如有），替换所有图片资产引用边并按最新顺序排布
    const retainedEdges = state.edges.filter(
      (edge) => !(edge.target === shotId && assetIdSet.has(edge.source)),
    )
    const nextRefEdges = uniqueIds
      .filter((id) => assetIdSet.has(id))
      .map((assetId) => makeReferenceEdge(shotId, assetId))

    const nextNodes = state.nodes.map((node) => {
      if (node.id !== shotId) return node
      const data = (node.data as Record<string, unknown>) ?? {}
      return {
        ...node,
        data: {
          ...data,
          referenceImageNodeIds: uniqueIds,
          upstreamReferenceOrder: uniqueIds,
          referenceImageMode: 'optional',
        },
      }
    })

    return {
      nodes: nextNodes,
      edges: [...retainedEdges, ...nextRefEdges],
    }
  })

  await persistScope(scope)
}

/** 勾选或取消勾选某张参考图 */
export async function toggleShotReferenceAsset(
  shotId: string,
  currentRefIds: readonly string[],
  assetId: string,
  scope: CreativeGuideScope | null,
): Promise<void> {
  const next = currentRefIds.includes(assetId)
    ? currentRefIds.filter((id) => id !== assetId)
    : [...currentRefIds, assetId]
  await setShotReferenceAssetIds(shotId, next, scope)
}

/** 调整参考图顺序（delta = -1 前移一位，+1 后移一位） */
export async function moveShotReferenceAsset(
  shotId: string,
  currentRefIds: readonly string[],
  assetId: string,
  delta: -1 | 1,
  scope: CreativeGuideScope | null,
): Promise<void> {
  const idx = currentRefIds.indexOf(assetId)
  const target = idx + delta
  if (idx < 0 || target < 0 || target >= currentRefIds.length) return
  const next = [...currentRefIds]
  ;[next[idx], next[target]] = [next[target], next[idx]]
  await setShotReferenceAssetIds(shotId, next, scope)
}

/** 拖拽或一键置顶重排参考图顺序（将 sourceAssetId 移动到 targetAssetId 所在槽位） */
export async function reorderShotReferenceAsset(
  shotId: string,
  currentRefIds: readonly string[],
  sourceAssetId: string,
  targetAssetId: string,
  scope: CreativeGuideScope | null,
): Promise<number> {
  const fromIdx = currentRefIds.indexOf(sourceAssetId)
  const toIdx = currentRefIds.indexOf(targetAssetId)
  if (fromIdx < 0 || toIdx < 0 || fromIdx === toIdx) return -1
  const next = [...currentRefIds]
  const [moved] = next.splice(fromIdx, 1)
  next.splice(toIdx, 0, moved)
  await setShotReferenceAssetIds(shotId, next, scope)
  return toIdx
}

/** 更新分镜的时长、画幅、标题或台词摘要 */
export async function patchStudioShotNode(
  shotId: string,
  patch: {
    label?: string
    duration?: number
    ratio?: string
    dialogue?: string
    prompt?: string
  },
  scope: CreativeGuideScope | null,
): Promise<void> {
  useRFStore.setState((state) => ({
    nodes: state.nodes.map((node) => {
      if (node.id !== shotId) return node
      const data = (node.data as Record<string, unknown>) ?? {}
      return {
        ...node,
        data: {
          ...data,
          ...(patch.label !== undefined ? { label: patch.label } : {}),
          ...(patch.duration !== undefined
            ? { duration: patch.duration, videoDurationSeconds: patch.duration }
            : {}),
          ...(patch.ratio !== undefined ? { aspect: patch.ratio, videoSize: patch.ratio } : {}),
          ...(patch.dialogue !== undefined ? { shotScript: patch.dialogue } : {}),
          ...(patch.prompt !== undefined ? buildShotPromptUpdatePatch(patch.prompt) : {}),
        },
      }
    }),
  }))
  useUIStore.setState({ isDirty: true })
  await persistScope(scope)
}

/** 按新顺序重排全部视频分镜的 novelLayoutOrder */
export async function reorderStudioShots(
  orderedShotIds: readonly string[],
  scope: CreativeGuideScope | null,
): Promise<void> {
  const orderMap = new Map(orderedShotIds.map((id, idx) => [id, idx + 1]))
  useRFStore.setState((state) => ({
    nodes: state.nodes.map((node) => {
      const nextOrder = orderMap.get(node.id)
      if (!nextOrder) return node
      return {
        ...node,
        data: {
          ...(node.data as Record<string, unknown>),
          novelLayoutOrder: nextOrder,
        },
      }
    }),
  }))
  await persistScope(scope)
}

/** 在当前剧集里新增一条分镜并绑定初始参考图 */
export async function createStudioShotNode(
  input: {
    title: string
    duration: number
    ratio: string
    dialogue?: string
    prompt: string
    refIds?: readonly string[]
  },
  scope: CreativeGuideScope | null,
): Promise<Node> {
  const state = useRFStore.getState()
  const videoCount = state.nodes.filter((n) => (n.data as Record<string, unknown>)?.kind === 'video').length
  const id = makeShotNodeId()
  const refIds = Array.from(new Set((input.refIds ?? []).filter(Boolean))).slice(0, MAX_SHOT_REFERENCES)
  const node: Node = {
    id,
    type: 'taskNode',
    position: { x: videoCount * 360, y: 420 },
    data: {
      kind: 'video',
      label: input.title.trim() || `镜 ${String(videoCount + 1).padStart(2, '0')}`,
      prompt: input.prompt.trim(),
      shotScript: input.dialogue?.trim() || '',
      duration: input.duration,
      videoDurationSeconds: input.duration,
      aspect: input.ratio || '9:16',
      videoSize: input.ratio || '9:16',
      novelLayoutOrder: videoCount + 1,
      referenceImageNodeIds: refIds,
      upstreamReferenceOrder: refIds,
      referenceImageMode: 'optional',
      status: 'idle',
    },
  }
  const refEdges = refIds.map((assetId) => makeReferenceEdge(id, assetId))
  useRFStore.setState((prev) => ({
    nodes: [...prev.nodes, node],
    edges: [...prev.edges, ...refEdges],
  }))
  await persistScope(scope)
  return node
}

/** 删除单条分镜及其关联边 */
export async function deleteStudioShotNode(
  shotId: string,
  scope: CreativeGuideScope | null,
): Promise<void> {
  useRFStore.setState((state) => ({
    nodes: state.nodes.filter((node) => node.id !== shotId),
    edges: state.edges.filter((edge) => edge.source !== shotId && edge.target !== shotId),
  }))
  await persistScope(scope)
}
