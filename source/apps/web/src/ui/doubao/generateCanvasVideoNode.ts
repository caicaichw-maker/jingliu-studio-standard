import { useRFStore } from '../../canvas/store'
import { assertManualNodePrerequisites } from '../../runner/dag'
import { currentDoubaoCanvasScope,isDoubaoCanvasCurrent } from './doubaoCanvasScope'
import { desktopCanvasId } from '../../../../../packages/schemas/video-generation'
import { buildDoubaoNodeDraft,validateDoubaoDraft } from './doubaoNodeDraft'
import { DOUBAO_CANVAS_VIDEO_MODEL,DOUBAO_VIDEO_MODEL_NAME } from './doubaoVideoModel'
import { canvasWorkbenchApi, type DoubaoSubmissionMode } from './canvasWorkbenchApi'
import { doubaoNodeTransferPatch } from './doubaoNodeTransfer'
import { DOUBAO_AUTO_ACCOUNT, submissionAccount } from './doubaoAccountSelection'
import { canvasAccountIssue, canvasAccountName } from './canvasAccountSelection'
import { ensureLocalReferenceImagesForShot } from './localizeDoubaoReferences'
import { captureVersion } from '../../canvas/workbench/doubao/versionSnapshot'
import { readGenerationStatus, submissionBlock } from '../../canvas/workbench/doubao/generationPlan'
const pending=new Set<string>()
export async function generateCanvasVideoNode(nodeId:string,save:()=>Promise<boolean>,accountSelection=DOUBAO_AUTO_ACCOUNT,submissionMode?:DoubaoSubmissionMode){
  const allocation=submissionAccount(accountSelection)
  const scope=currentDoubaoCanvasScope();if(!scope)throw Error('请先创建并保存画布')
  const key=JSON.stringify([scope,nodeId]);if(pending.has(key))throw Error('此节点正在准备，请勿重复点击');pending.add(key)
  try{
    await ensureLocalReferenceImagesForShot(nodeId, scope.projectId)
    if(!isDoubaoCanvasCurrent(scope))throw Error('画布已切换，未提交')
    const graph=useRFStore.getState(),draft=buildDoubaoNodeDraft(nodeId,graph.nodes,graph.edges);validateDoubaoDraft(draft);assertManualNodePrerequisites(nodeId,graph.nodes,graph.edges)
    const source = graph.nodes.find(node=>node.id===nodeId)
    if(!source || source.data.generationLocked===true || source.data.readOnly===true) throw Error('分镜已锁定或只读')
    const nodeMode = source.data.doubaoCreationMode
    const mode = submissionMode ?? (nodeMode === 'chat' ? 'chat' : 'canvas')
    const assertCurrent=()=>{const live=useRFStore.getState();if(live.nodes.find(n=>n.id===nodeId)?.data.generationLocked===true)throw Error('分镜已锁定');if(!isDoubaoCanvasCurrent(scope)||live.nodes.find(n=>n.id===nodeId)?.data.videoModel!==DOUBAO_CANVAS_VIDEO_MODEL||JSON.stringify(buildDoubaoNodeDraft(nodeId,live.nodes,live.edges))!==JSON.stringify(draft))throw Error('画布或节点内容已变化，未提交')}
    await window.ensureJingliuBackground?.()
    const status=await readGenerationStatus(()=>canvasWorkbenchApi.status({projectId:scope.projectId,episodeId:desktopCanvasId(scope)}),assertCurrent)
    assertCurrent()
    const reason=submissionBlock(status.tasks.filter(task=>task.target.shotId===nodeId&&task.target.projectId===scope.projectId&&task.target.episodeId===desktopCanvasId(scope)))
    if(reason)throw Error(reason)
    if(!status.generationEnabled)throw Error('豆包生成通道未开启，请检查工作台连接')
    const accounts=status.accounts.filter(a=>!a.directoryArchived)
    if(mode==='chat'&&draft.videos?.length)throw Error('豆包聊天支持图片参考；含参考视频的分镜请选择豆包画布')
    if(allocation.accountId){
      const account=accounts.find(a=>a.id===allocation.accountId),issue=canvasAccountIssue(account,mode)
      if(issue)throw Error(`指定账号${account?`「${canvasAccountName(account)}」`:''}：${issue}；未提交，不会自动切换账号`)
    }else if(!accounts.some(a=>!canvasAccountIssue(a,mode)))throw Error('请在镜流中启用并登录可用于本次创作的豆包账号，核对本机剩余次数')
    if(!await save())throw Error('画布未保存，未生成');assertCurrent()
    const snapshot=captureVersion(source,graph,draft,mode,DOUBAO_CANVAS_VIDEO_MODEL,DOUBAO_VIDEO_MODEL_NAME)
    const receipt=await canvasWorkbenchApi.enqueue({...allocation,mode,target:{projectId:scope.projectId,episodeId:desktopCanvasId(scope),shotId:nodeId},title:draft.title,text:draft.prompt,inlinePrompt:draft.submissionPrompt,referenceMentions:draft.referenceMentions,model:DOUBAO_VIDEO_MODEL_NAME,duration:draft.duration,ratio:draft.ratio,images:draft.references,...(draft.videos?.length?{videos:draft.videos}:{})})
    if(isDoubaoCanvasCurrent(scope)){const current=useRFStore.getState(),node=current.nodes.find(n=>n.id===nodeId);if(node){
      const submitted={...node.data,doubaoSubmittedPrompt:draft.prompt,generationSnapshot:{id:receipt.id,config:snapshot}}
      current.updateNodeData(nodeId,{doubaoSubmittedPrompt:draft.prompt,generationSnapshot:submitted.generationSnapshot,...doubaoNodeTransferPatch(submitted,receipt)})
    }}
    return receipt
  }finally{pending.delete(key)}
}
