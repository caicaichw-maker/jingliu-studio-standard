import type { ShotTableData } from '@tapcanvas/shot-table-protocol'
import { useRFStore } from '../../../store'
import { planSegmentVideos } from './segmentVideoPlan'

type NodeLike = { id: string; position: { x: number; y: number }; measured?: { width?: number; height?: number }; data?: Record<string, unknown> }

/** 把分镜表的 15 秒生成段落成可点击生成的 video 节点；按 tableId+段号 去重。 */
export function materializeSegmentVideos(input: {
  table: ShotTableData
  shotTableNodeId: string
  aspect?: string
}): number {
  const store = useRFStore.getState()
  const nodes = store.nodes as NodeLike[]
  const tableNode = nodes.find((node) => node.id === input.shotTableNodeId)
  const existingKeys = nodes
    .map((node) => String(node.data?.segmentKey || ''))
    .filter(Boolean)
  const plans = planSegmentVideos({
    table: input.table,
    shotTableNodeId: input.shotTableNodeId,
    aspect: input.aspect,
    existingSegmentKeys: existingKeys,
  })
  if (!plans.length) return 0

  const tableX = Number(tableNode?.position?.x ?? 0)
  const tableY = Number(tableNode?.position?.y ?? 0)
  const tableWidth = Number(tableNode?.measured?.width ?? 900)
  let created = 0
  plans.forEach((plan, offset) => {
    const nodeId = `seg_video_${plan.segmentKey.replace(/[^a-zA-Z0-9_-]/g, '_')}`
    if (nodes.some((node) => node.id === nodeId)) return
    store.addNode('taskNode', plan.label, {
      nodeId,
      autoLabel: false,
      kind: 'video',
      prompt: plan.prompt,
      duration: Math.min(15, Math.max(1, Math.ceil(plan.durationSeconds))),
      aspect: input.aspect || '16:9',
      segmentKey: plan.segmentKey,
      sourceShotTableId: input.shotTableNodeId,
      shotNos: plan.shotNos,
      position: { x: tableX + tableWidth + 160, y: tableY + offset * 300 },
    })
    const connect = (source: string) => {
      try {
        store.onConnect({ source, target: nodeId, sourceHandle: null, targetHandle: null })
      } catch {
        // 连线规则拒绝时不影响节点本身，用户仍可手动连接。
      }
    }
    connect(input.shotTableNodeId)
    for (const assetId of plan.assetNodeIds) {
      if (useRFStore.getState().nodes.some((node: { id: string }) => node.id === assetId)) connect(assetId)
    }
    created += 1
  })
  return created
}
