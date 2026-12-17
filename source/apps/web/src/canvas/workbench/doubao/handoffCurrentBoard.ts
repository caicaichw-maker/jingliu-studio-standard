import {useRFStore} from '../../store'
import {useUIStore} from '../../../ui/uiStore'
import {persistCodexCanvasBeforeDispatch} from '../../../ui/chat/codex/codexCanvasPersistence'
import {assertWorkbenchScope,requireWorkbenchScope} from '../workbenchScope'
import {orderGenerationShots,projectGenerationShots} from './receivedShots'

export async function handoffCurrentBoard() {
  const receive=window.jingliuHandoff
  if(!receive)throw Error('当前窗口未连接独立镜流')
  const saved=requireWorkbenchScope()
  await persistCodexCanvasBeforeDispatch({flowId:saved.flowId,chapterId:saved.chapterId})
  assertWorkbenchScope(saved)
  const {currentProject,currentFlow,currentChapter}=useUIStore.getState()
  const {nodes,edges}=useRFStore.getState()
  const references=nodes.filter(n=>n.data?.canvasMediaRole==='reference').map(n=>n.id)
  const items=orderGenerationShots(projectGenerationShots(nodes,edges,references),nodes)
  const byId=new Map(nodes.map(n=>[n.id,n.data]))
  await receive({
    version:1,scope:{projectId:saved.projectId,kind:saved.chapterId?'chapter':'flow',canvasId:(saved.chapterId??saved.flowId)!},
    projectName:currentProject?.name,name:(currentChapter?currentChapter.chapterTitle:currentFlow.name)||saved.chapterId||saved.flowId!,
    receivedAt:new Date().toISOString(),shots:items.map(item=>{
      const data=byId.get(item.id)
      return {...item,rawPrompt:String(data?.prompt??''),readOnly:data?.readOnly===true,
        poster:typeof data?.videoThumbnailUrl==='string'?data.videoThumbnailUrl:undefined}
    }),
  },'open')
}
