import type { CanvasWorkbenchAccount, DoubaoSubmissionMode } from './canvasWorkbenchApi'

export function canvasAccountName(account: CanvasWorkbenchAccount): string {
  const nickname = account.login.nickname
  return nickname && !account.name.includes(nickname) ? `${account.name} · ${nickname}` : account.name
}

/** These are published account facts; the queue still owns quota and task locks. */
export function canvasAccountIssue(account: CanvasWorkbenchAccount | undefined, mode: DoubaoSubmissionMode): string {
  if (!account) return '账号已移除'
  if (!account.enabled) return '账号已停用'
  if (account.login.state !== 'logged-in') return '需要登录核验'
  const supported = account.supportedModes ?? 'both'
  if (mode === 'chat' && supported === 'canvas') return '仅支持画布创作'
  if (mode === 'canvas' && supported === 'chat') return '仅支持聊天创作'
  if (mode === 'canvas' && account.canvas.state === 'unavailable') return '账号无画布功能'
  if (account.quota?.remaining === 0) return '本机可用次数不足'
  return ''
}
