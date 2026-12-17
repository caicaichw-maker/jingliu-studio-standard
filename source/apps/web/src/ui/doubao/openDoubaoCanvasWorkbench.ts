import { currentDoubaoCanvasScope } from './doubaoCanvasScope'
import { useWorkbenchViewStore } from '../../canvas/workbench/workbenchViewStore'
import { desktopCanvasId } from '../../../../../packages/schemas/video-generation'

/** Open the workbench for the currently selected canvas. */
export async function openDoubaoCanvasWorkbench(projectId?: string, episodeId?: string): Promise<void> {
  const scope=currentDoubaoCanvasScope()
  if(!scope||projectId!==undefined&&scope.projectId!==projectId||episodeId!==undefined&&desktopCanvasId(scope)!==episodeId)throw Error('当前项目画布已变化，请在当前项目内打开视频工作台。')
  if(window.jingliuHandoff){
    const {handoffCurrentBoard}=await import('../../canvas/workbench/doubao/handoffCurrentBoard')
    await handoffCurrentBoard()
    return
  }
  useWorkbenchViewStore.getState().setView('workbench')
}
