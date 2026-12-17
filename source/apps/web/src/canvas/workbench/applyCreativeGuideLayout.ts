import { useRFStore } from '../store'
import { planCreativeGuideLayout } from './creativeGuideLayout'

/** 把创作阶段排成从左到右的列并补齐阶段连线；重复调用是幂等的。 */
export function applyCreativeGuideLayout(guide: { sourceNodeIds: string[]; stages: Array<{ nodeIds: string[] }> }): number {
  const store = useRFStore.getState()
  const plan = planCreativeGuideLayout({
    guide,
    nodes: store.nodes as never,
    edges: store.edges as never,
  })
  if (plan.positions.size) {
    store.onNodesChange(
      [...plan.positions].map(([id, position]) => ({ id, type: 'position', position, dragging: false })) as never,
    )
  }
  for (const edge of plan.edges) {
    try {
      store.onConnect({ source: edge.source, target: edge.target, sourceHandle: null, targetHandle: null })
    } catch {
      // 连线规则拒绝时继续，位置仍然生效。
    }
  }
  return plan.positions.size
}
