import type { DoubaoTransfer } from '../../../ui/doubao/doubaoApi'
import { safelyUnsent, activeShotTask } from './shotTaskState'

export type PlanMode = 'pending' | 'failed' | 'redo'
export type PlanItem = {
  id: string; title: string; number: number; video: string; mode: PlanMode
  reason: string; advice: string; fingerprint: string; attempts: number
}
export function retryAdvice(message: string) {
  if (/参考|素材|附件|图片/.test(message)) return '先在分镜总览检查参考图与顺序'
  if (/账号|登录|额度|次数/.test(message)) return '检查账号可用次数，可在下方选自动分配或其他可用账号'
  if (/提示词|文本|描述|审核/.test(message)) return '检查提示词是否过长或含冲突描述，修改后再提交'
  if (/网络|连接|timeout|超时|断开|fetch/i.test(message)) return '检查网络，先核对原任务是否已发出'
  return '核对失败详情和生成参数后再试'
}

export function submissionBlock(history: readonly DoubaoTransfer[]): string {
  for (const task of history) {
    if (task.supersededBy) continue
    if (activeShotTask(task)) return '原任务仍在进行'
    if (task.phase === 'completed' || task.acknowledged) continue
    if (task.localVideo && !task.video) return '已有本地视频，请先重试回填'
    if (task.video || !safelyUnsent(task) || task.quotaRecorded) return '可能已提交，请先在任务记录核对或取回原视频'
  }
  return ''
}

export function failureCount(history: readonly DoubaoTransfer[]) {
  let attempts = 0
  for (const t of history) {
    if (t.supersededBy) continue
    if (!['error', 'timeout'].includes(t.phase) || t.acknowledged) break
    attempts++
  }
  return attempts
}

export function planItem(input: {
  id: string; title: string; number: number; video: string; history: DoubaoTransfer[]
  busy: boolean; locked: boolean; readOnly: boolean; problem: string; error: string; fingerprint: string
}): PlanItem {
  const { id, title, number, video, history, fingerprint } = input
  const recent = history.filter(t => !t.supersededBy)
  const attempts = failureCount(recent)
  const failed = attempts > 0 || Boolean(input.error)
  const message = recent[0]?.error || recent[0]?.platformFailure || input.error
  const reason = input.locked ? '已锁定，解锁后才可生成' : input.readOnly ? '分镜只读'
    : input.busy ? '正在执行' : submissionBlock(recent) || input.problem ||
      (attempts >= 3 ? '连续失败三次，已暂停批量重试，请逐镜核对' : '')
  return { id, title, number, video, fingerprint, attempts, reason,
    mode: failed ? 'failed' : video ? 'redo' : 'pending',
    advice: failed ? [message, retryAdvice(message)].filter(Boolean).join(' · ') : '' }
}

// 只重读未派发前的网络状态，不重放可能已计费的提交。
export async function readGenerationStatus<T>(read: () => Promise<T>, check: () => void, delay = 450): Promise<T> {
  for (let attempt = 0; ; attempt++) {
    check()
    try { return await read() }
    catch (cause: unknown) {
      if (attempt >= 2 || !(cause instanceof Error) || !/failed to fetch|networkerror|ECONNRESET|ETIMEDOUT|网络连接中断/i.test(cause.message)) throw cause
      await new Promise(resolve => setTimeout(resolve, delay * (attempt + 1)))
    }
  }
}
