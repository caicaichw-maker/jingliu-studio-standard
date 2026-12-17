import type { WorkbenchItem } from '../workbenchModel'
import type { DoubaoTransfer } from '../../../ui/doubao/doubaoApi'

export const activeShotTask = (task: DoubaoTransfer): boolean => !['completed','cancelled','canceled','error','timeout'].includes(task.phase)
export const safelyUnsent = (task: DoubaoTransfer): boolean => !task.canCheckManualChat && !task.sendIntentAt && !task.submittedAt && !task.uncertainSubmission

export function showShotTaskOrbit(task: DoubaoTransfer): boolean {
  if (task.phase !== 'submitted') return false
  const platform = task.platformText || task.progress || ''
  if (task.platformGenerating === true) return true
  if (/正在排队/.test(platform)) return false
  if (task.mode === 'chat' && task.chatConfirmationObservedAt) {
    return task.progress === '已在原豆包对话确认，等待视频生成'
  }
  return task.platformGenerating === undefined && /正在生成视频|\d\s*%/.test(platform)
}

/** Acknowledged history never keeps a current shot in its former failure state. */
export function shotExecutionState(item: Pick<WorkbenchItem,'hasResult'|'busy'|'status'|'error'>, receipt?: DoubaoTransfer, problem='') {
  if (!receipt && item.busy) return {status:item.status==='queued'?'queued' as const:'running' as const,label:item.status==='queued'?'排队中':'正在执行',detail:''}
  const needsReview = receipt && ['error','timeout'].includes(receipt.phase) && !receipt.acknowledged && !receipt.supersededBy &&
    Boolean(item.error || receipt.sendIntentAt || receipt.submittedAt || receipt.uncertainSubmission || receipt.canCheckManualChat)
  if (item.hasResult && (!receipt || !activeShotTask(receipt) && !needsReview)) return {status:'success' as const,label:'已完成',detail:''}
  if (receipt?.acknowledged&&['error','cancelled','canceled','timeout'].includes(receipt.phase)) return problem?{status:'error' as const,label:'素材待准备',detail:problem}:{status:'idle' as const,label:'待生成',detail:''}
  if (receipt?.phase==='error' || receipt?.phase==='timeout') {
    if (receipt.acknowledged || receipt.supersededBy) return problem?{status:'error' as const,label:'素材待准备',detail:problem}:{status:'idle' as const,label:'待生成',detail:''}
    if (receipt.localVideo && !receipt.video) return {status:'error' as const,label:'待回填',detail:receipt.error||'原视频已保存在本机，点击重试回填'}
    return {status:'error' as const,label:safelyUnsent(receipt)?'未发送失败':'需要处理',detail:receipt.error||receipt.platformFailure||item.error||'请核对原任务'}
  }
  if (receipt?.phase==='completed') return {status:'success' as const,label:item.hasResult?'已完成':'结果同步中',detail:''}
  if (receipt?.phase==='queued') return {status:'queued' as const,label:'排队中',detail:receipt.waitingReason||''}
  if (receipt?.phase==='preparing') return {status:'running' as const,label:'准备中',detail:receipt.progress||receipt.stage||''}
  if (receipt?.phase==='filled' || receipt?.phase==='dispatching') return {status:'running' as const,label:'提交中',detail:receipt.progress||''}
  if (receipt?.phase==='submitted') {
    const platform=receipt.platformText||receipt.progress||''
    const confirming=receipt.mode==='chat'&&receipt.progress?.includes('确认')
    const label=receipt.platformGenerating===true?'生成中':/正在排队/.test(platform)?'豆包排队中':
      receipt.platformGenerating===undefined&&/正在生成视频|\d\s*%/.test(platform)?'生成中':
      receipt.mode==='chat'&&receipt.chatConfirmationObservedAt?'等待原视频':confirming?'确认生成':'等待原视频'
    return {status:'running' as const,label,detail:receipt.progress||''}
  }
  if (receipt?.phase==='returning') return {status:'running' as const,label:'回填中',detail:receipt.progress||''}
  if (receipt?.phase==='canceled'||receipt?.phase==='cancelled') return {status:'canceled' as const,label:'已取消',detail:''}
  if (problem) return {status:'error' as const,label:'素材待准备',detail:problem}
  if (item.error) return {status:'error' as const,label:'需要处理',detail:item.error}
  if (item.busy) return {status:item.status==='queued'?'queued' as const:'running' as const,label:item.status==='queued'?'排队中':'正在执行',detail:''}
  return {status:'idle' as const,label:'待生成',detail:''}
}

export function shotProgress(task?: DoubaoTransfer): number | null {
  if (task?.phase!=='submitted' || task.mode==='chat') return null
  const match=(task.platformText||task.progress||'').match(/(\d+(?:\.\d+)?)\s*%/)
  const value=match?Number(match[1]):NaN
  return Number.isFinite(value)&&value>=0&&value<=100?value:null
}
