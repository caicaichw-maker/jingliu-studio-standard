import { useRFStore } from '../../canvas/store'
import { currentDoubaoCanvasScope, isDoubaoCanvasCurrent } from './doubaoCanvasScope'
import { desktopCanvasId } from '../../../../../packages/schemas/video-generation'
import { doubaoState } from './useDoubao'
import { doubaoNodeTransferPatch } from './doubaoNodeTransfer'
import { DOUBAO_CANVAS_VIDEO_MODEL } from './doubaoVideoModel'
import { canvasWorkbenchApi } from './canvasWorkbenchApi'

/** Cancel the exact desktop handoff, then project its receipt instead of faking a local stop. */
export async function cancelDoubaoVideoNode(nodeId: string): Promise<string> {
  const scope = currentDoubaoCanvasScope()
  const projectId = scope?.projectId, flowId = scope ? desktopCanvasId(scope) : ''
  const node = useRFStore.getState().nodes.find(item => item.id === nodeId)
  const transferId = node?.data.doubaoTransferId
  if (!projectId || !flowId || typeof transferId !== 'string') throw new Error('未取得豆包任务回执，请在本项目任务中核对')
  if(node?.data.videoModel===DOUBAO_CANVAS_VIDEO_MODEL){const receipt=await canvasWorkbenchApi.cancel(transferId,{projectId,episodeId:flowId,shotId:nodeId});if(scope&&isDoubaoCanvasCurrent(scope))useRFStore.getState().updateNodeData(nodeId,doubaoNodeTransferPatch(node.data,receipt));return receipt.progress||'已停止本机交接，平台任务可能继续'}
  await doubaoState.refresh()
  const state = doubaoState.store.getState()
  if (!state.connected) throw new Error(state.error || '豆包桌面通道未连接，尚未取消交接')
  const task = state.status?.transfers.find(item => item.id === transferId
    && item.target.projectId === projectId && item.target.episodeId === flowId && item.target.shotId === nodeId)
  if (!task || task.supersededBy) throw new Error('原豆包任务已变化，请在本项目任务中核对')
  if (task.phase === 'completed') throw new Error('原视频已回传，无需取消')
  if (task.phase !== 'cancelled') await doubaoState.operate('cancel', { id: transferId })
  const receipt = doubaoState.store.getState().status?.transfers.find(item => item.id === transferId)
  if (receipt?.phase !== 'cancelled') throw new Error('未取得取消回执，请核对原任务状态')
  const graph = useRFStore.getState()
  const live = graph.nodes.find(item => item.id === nodeId)
  if (scope && isDoubaoCanvasCurrent(scope) && live?.data.doubaoTransferId === transferId) {
    graph.updateNodeData(nodeId, doubaoNodeTransferPatch(live.data, receipt))
  }
  return receipt.progress || '已取消本机交接'
}
