import { useStore } from '@xyflow/react'
import { resolveMediaEdgeExecutionState, resolveWorkflowEdgeExecutionState } from './workflowEdgeVisuals'

/** Constant-time lookups: dragging must not scan every node for every edge. */
export function useCanvasEdgeExecutionState(sourceId: string, targetId: string, workflow: boolean) {
  return useStore(state => {
    const target = state.nodeLookup.get(targetId)?.data
    return workflow
      ? resolveWorkflowEdgeExecutionState(state.nodeLookup.get(sourceId)?.data, target)
      : resolveMediaEdgeExecutionState(target)
  })
}
