import { useState } from 'react'
import type { DoubaoTransfer } from '../../../ui/doubao/doubaoApi'
import type { WorkbenchTaskAction } from '../../../ui/desktop-media/desktopMediaApi'
import { activeShotTask } from './shotTaskState'
import { workbenchError } from './workbenchError'
export type ShotTaskAction = WorkbenchTaskAction|'recover'|'cancel'
export type ShotTaskHandler = (action: ShotTaskAction, task: DoubaoTransfer) => Promise<void>

export function shotTaskActions(task: DoubaoTransfer): [ShotTaskAction,string][] {
  if (task.supersededBy) return []
  if (activeShotTask(task)) return task.phase==='returning'?[]:[['cancel','停止交接']]
  if (task.phase==='completed') {
    const actions:[ShotTaskAction,string][]=[]
    const bound=task.mode==='chat'?task.conversationUrl:task.canvasUrl&&task.nodeId
    if(task.video&&task.sendIntentAt&&bound&&task.resultVariant!=='local-parser')actions.push(['retrieve-original','取回原文件'])
    if(task.warning&&!task.reviewedAt)actions.push(['review-result','已核对'])
    return actions
  }
  if (!['error','cancelled'].includes(task.phase)) return []
  if (task.localVideo) return [['recover','重试回填']]
  const original = task.mode==='chat'?task.conversationUrl:task.nodeId
  if (task.video) return task.sendIntentAt&&original?[['recover','取回原视频']]:[]
  const actions: [ShotTaskAction,string][]=[]
  if(task.mode==='chat'&&task.phase==='error'&&(task.sendIntentAt||task.canCheckManualChat)&&!task.acknowledged)actions.push(['continue-chat',task.sendIntentAt?'继续原对话':'接回手动发送'])
  if ((task.sendIntentAt || task.submittedAt) && (original || task.mode==='chat'&&task.phase==='error'&&task.acknowledged&&task.sendIntentAt)) {
    actions.push(['recover','取回原视频'])
  }
  if (!task.acknowledged) actions.push(['acknowledge-rejection','确认未生成'])
  return actions
}
export function ShotTaskActions({task,onAction}:{task:DoubaoTransfer;onAction:ShotTaskHandler}) {
  const [pending,setPending]=useState<ShotTaskAction|null>(null)
  const [feedback,setFeedback]=useState<{text:string;error:boolean}|null>(null)
  const actions=shotTaskActions(task)
  if (!actions.length&&!feedback&&!pending) return null
  return <div className="dw-shot-task-actions" aria-busy={Boolean(pending)}>{actions.map(([action,label],index)=><button key={action} type="button" className={index===0?'dw-shot-task-primary':undefined} disabled={Boolean(pending)} onClick={()=>{
    if(pending)return
    setPending(action);setFeedback(null)
    void onAction(action,task).then(()=>setFeedback({text:['acknowledge-rejection','acknowledge-unsent'].includes(action)?'已确认未生成，本机占用已解除，原记录已保留。':action==='recover'?'已受理原视频取回／回填，请查看任务状态；不会重新生成。':action==='continue-chat'?'已找到原提示词，正在继续这条豆包对话。':action==='retrieve-original'?'原文件已取回，可在版本历史查看。':'操作已完成，状态已更新。',error:false}))
      .catch(failure=>setFeedback({text:workbenchError(failure,task),error:true})).finally(()=>setPending(null))
  }}>{pending===action?'正在处理…':label}</button>)}
    {pending&&<p className="dw-shot-task-feedback" role="status">正在处理，不会重新生成…</p>}
    {!pending&&feedback&&<p className="dw-shot-task-feedback" data-error={feedback.error} role={feedback.error?'alert':'status'}>{feedback.text}</p>}
  </div>
}
