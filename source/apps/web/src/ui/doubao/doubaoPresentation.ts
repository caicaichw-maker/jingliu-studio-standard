import type { DoubaoAccount, DoubaoTransfer, DoubaoStatus, DoubaoTarget } from './doubaoApi'

const activePhases = new Set(['queued', 'received', 'preparing', 'filled', 'dispatching', 'submitted'])
const accountLabels: Record<string, string> = {
  standby: '登录已保存 · 生成前核验', checking: '正在核验账号', ready: '账号已连接',
  'reserved-full': '本机次数已预留', 'quota-exhausted': '本机次数已用完',
  'login-required': '需要登录确认', offline: '浏览器离线', unlinked: '尚未连接', disabled: '已停用',
}
const phaseLabels: Record<string, string> = {
  queued: '排队中', received: '已领取', preparing: '准备素材', filled: '已填入，待提交',
  dispatching: '正在提交，结果待核对', submitted: '已提交，等待结果', completed: '已保存',
  error: '处理失败', timeout: '已超时，需核对', cancelled: '本机交接已取消',
}
export function accountLabel(account: DoubaoAccount, connected: boolean): string {
  return connected ? accountLabels[account.status] || `状态待确认（${account.status}）` : '桌面通道离线 · 状态未知'
}
export function accountTone(account: DoubaoAccount, connected: boolean): string {
  if (!connected || !account.enabled) return 'unknown'
  // 红：登录/通道异常；黄：今日额度用尽；蓝：可正常使用。
  if (['login-required', 'offline', 'disabled'].includes(account.status)) return 'danger'
  const limit = Number(account.dailyLimit || 0)
  const used = Number(account.usedToday || 0) + Number(account.reserved || 0)
  if (account.status === 'quota-exhausted' || account.status === 'reserved-full' || (limit > 0 && used >= limit)) return 'warning'
  return account.online && ['ready', 'standby'].includes(account.status) ? 'normal' : 'unknown'
}
export function projectTransfers(transfers: readonly DoubaoTransfer[], projectId: string): DoubaoTransfer[] {
  return projectId ? transfers.filter(item => item.target.projectId === projectId && !item.supersededBy) : []
}
export function accountActivity(transfers: readonly DoubaoTransfer[], projectId: string): Map<string, number> {
  const result = new Map<string, number>(), seen = new Set<string>()
  for (const item of projectTransfers(transfers, projectId)) {
    if (!item.id || seen.has(item.id) || !item.accountId || !activePhases.has(item.phase)) continue
    seen.add(item.id)
    result.set(item.accountId, (result.get(item.accountId) || 0) + 1)
  }
  return result
}
export function transferLabel(item: DoubaoTransfer): string {
  if (item.warning && item.phase === 'completed') return '已保存 · 回填需核对'
  return phaseLabels[item.phase] || `未知状态（${item.phase}）`
}
export function canCancelTransfer(item: DoubaoTransfer): boolean {
  return activePhases.has(item.phase) || (!item.retryAllowed && ['error', 'timeout'].includes(item.phase))
}
export function needsRetryAcknowledgement(item: DoubaoTransfer): boolean {
  return !item.supersededBy && !item.retryAllowed && !item.video
    && ['cancelled', 'error', 'timeout'].includes(item.phase)
    && Boolean(item.uncertainSubmission || item.submittedAt || item.quotaRecorded)
}
export function blocksDoubaoRetry(item: DoubaoTransfer): boolean {
  return item.phase !== 'completed' && !item.supersededBy
    && (!['cancelled', 'error', 'timeout'].includes(item.phase)
      || !item.retryAllowed && Boolean(item.uncertainSubmission || item.submittedAt || item.quotaRecorded))
}
export function assertNoActiveDoubaoTransfer(target: DoubaoTarget, transfers: readonly DoubaoTransfer[]): void {
  const task = transfers.find(task => task.target.projectId === target.projectId && task.target.episodeId === target.episodeId
    && task.target.shotId === target.shotId && blocksDoubaoRetry(task))
  if (task) {
    if (needsRetryAcknowledgement(task)) throw new Error('原豆包交接已结束；请在当前分镜或「本项目任务」点击“已确认未生成，允许重试”，再生成修改后的提示词')
    throw new Error('此节点已有豆包任务，请在「本项目任务」核对原回执，勿重复提交')
  }
}
export function canRetryReturn(item: DoubaoTransfer, status: DoubaoStatus): boolean {
  const active = status.managed?.accounts?.find(account => account.id === item.accountId)?.active
  return ['error', 'timeout'].includes(item.phase) && item.resultMode === 'local-parser'
    && Boolean(item.submittedAt || item.uncertainSubmission) && active?.id === item.id && !active.returning
}
export function canContinueTransfer(item: DoubaoTransfer, status: DoubaoStatus): boolean {
  const active = status.managed?.accounts?.find(account => account.id === item.accountId)?.active
  return Boolean(item.automatic && !item.supersededBy && active?.id === item.id && !active.returning
    && ['received', 'preparing', 'filled', 'dispatching', 'submitted', 'error'].includes(item.phase))
}
