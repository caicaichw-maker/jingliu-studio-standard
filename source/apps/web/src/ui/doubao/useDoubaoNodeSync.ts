import { currentDoubaoCanvasScope } from './doubaoCanvasScope'
import { desktopCanvasId } from '../../../../../packages/schemas/video-generation'
import { useEffect } from 'react'
import { useRFStore } from '../../canvas/store'
import { useDoubao } from './useDoubao'
import { doubaoNodeTransferPatch } from './doubaoNodeTransfer'
import { DOUBAO_VIDEO_MODEL } from './doubaoVideoModel'
import { useCanvasNodeSync } from './useCanvasNodeSync'

/** Project the shared desktop receipts; no second poller or provider submission. */
export function useDoubaoNodeSync(projectId: string, flowId: string): void {
  useCanvasNodeSync(projectId,flowId)
  const { status, connected } = useDoubao()
  useEffect(() => {
    if (!connected || !status || !projectId || !flowId) return
    const current = currentDoubaoCanvasScope()
    if (!current || current.projectId !== projectId || desktopCanvasId(current) !== flowId) return
    const graph = useRFStore.getState()
    if (graph.graphProvenanceKey && graph.graphProvenanceKey !== `${current.kind}:${current.canvasId}`) return
    for (const node of graph.nodes) {
      if (node.data.kind !== 'video' || node.data.videoModel !== DOUBAO_VIDEO_MODEL) continue
      const tasks = status.transfers.filter(task => task.target.projectId === projectId && task.target.episodeId === flowId
        && task.target.shotId === node.id && !task.supersededBy)
      const task = typeof node.data.doubaoTransferId === 'string'
        ? tasks.find(item => item.id === node.data.doubaoTransferId)
        : [...tasks].sort((left, right) => (right.createdAt || '').localeCompare(left.createdAt || ''))[0]
      if (!task) continue
      const patch = doubaoNodeTransferPatch(node.data, task)
      if (Object.entries(patch).some(([key, value]) => JSON.stringify(node.data[key]) !== JSON.stringify(value))) graph.updateNodeData(node.id, patch)
    }
  }, [status, connected, projectId, flowId])
}
