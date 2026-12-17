import { useEffect } from 'react'
import { useRFStore } from '../../canvas/store'
import { currentDoubaoCanvasScope } from './doubaoCanvasScope'
import { desktopCanvasId } from '../../../../../packages/schemas/video-generation'
import { DOUBAO_CANVAS_VIDEO_MODEL } from './doubaoVideoModel'
import { canvasWorkbenchApi } from './canvasWorkbenchApi'
import { doubaoNodeTransferPatch } from './doubaoNodeTransfer'
import { persistCodexCanvasBeforeDispatch } from '../chat/codex/codexCanvasPersistence'
import type { DoubaoTransfer } from './doubaoApi'

/** 将最新的豆包任务状态即时回写到当前画布节点；若有新视频结果落地，自动持久化 */
export function applyCanvasNodeTransfers(
  projectId: string,
  flowId: string,
  allTasks: readonly DoubaoTransfer[],
  persistOnMediaChange = false,
): boolean {
  const scope = currentDoubaoCanvasScope()
  if (!scope || scope.projectId !== projectId || desktopCanvasId(scope) !== flowId) return false
  const current = useRFStore.getState()
  let updatedAny = false
  let mediaUpdated = false
  for (const node of current.nodes) {
    if (!node.data || node.data.videoModel !== DOUBAO_CANVAS_VIDEO_MODEL) continue
    const tasks = allTasks
      .filter(t => t.target.projectId === projectId && t.target.episodeId === flowId && t.target.shotId === node.id)
      .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''))
    const task = typeof node.data.doubaoTransferId === 'string'
      ? tasks.find(t => t.id === node.data.doubaoTransferId) ?? tasks[0]
      : tasks[0]
    if (!task) continue
    // 若存在比节点当前记录更新的已完成任务，优先以最新完成任务为准，确保重新生成的视频自动成为默认主视频
    const latestCompleted = tasks.find(t => t.phase === 'completed' && Boolean(t.video))
    const effectiveTask =
      latestCompleted &&
      latestCompleted.id !== task.id &&
      (latestCompleted.createdAt || '') > (task.createdAt || '') &&
      !['queued', 'received', 'preparing', 'filled', 'dispatching', 'submitted', 'returning'].includes(task.phase)
        ? latestCompleted
        : task
    const patch = doubaoNodeTransferPatch(node.data, effectiveTask)
    if (Object.entries(patch).some(([k, v]) => JSON.stringify(node.data[k]) !== JSON.stringify(v))) {
      current.updateNodeData(node.id, patch)
      updatedAny = true
      if (typeof patch.videoUrl === 'string' && patch.videoUrl) mediaUpdated = true
    }
  }
  if (persistOnMediaChange && (mediaUpdated || updatedAny)) {
    void persistCodexCanvasBeforeDispatch({
      flowId: scope.kind === 'chapter' ? null : scope.canvasId,
      chapterId: scope.kind === 'chapter' ? scope.canvasId : null,
    }).catch(() => undefined)
  }
  return updatedAny
}

/** Poll only when this graph actually contains independent canvas-channel nodes. */
export function useCanvasNodeSync(projectId:string,flowId:string,options?:{persistOnChange?:boolean}):void{
  useEffect(()=>{let stopped=false,timer:ReturnType<typeof setTimeout>|undefined
    const poll=async()=>{
      try{
        const scope=currentDoubaoCanvasScope(),graph=useRFStore.getState()
        if(!scope||scope.projectId!==projectId||desktopCanvasId(scope)!==flowId||!graph.nodes.some(n=>n.data?.videoModel===DOUBAO_CANVAS_VIDEO_MODEL))return
        const status=await canvasWorkbenchApi.status({projectId,episodeId:flowId})
        if(stopped)return
        const liveScope=currentDoubaoCanvasScope();if(!liveScope||JSON.stringify(liveScope)!==JSON.stringify(scope))return
        applyCanvasNodeTransfers(projectId, flowId, status.tasks, Boolean(options?.persistOnChange))
      }catch(error:unknown){console.error('[doubao-canvas] status',error instanceof Error?error.message:String(error))}
      finally{if(!stopped)timer=setTimeout(()=>{void poll()},5000)}
    };void poll();return()=>{stopped=true;clearTimeout(timer)}
  },[projectId,flowId,options?.persistOnChange])
}
