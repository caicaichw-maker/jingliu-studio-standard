import type { ProDraft } from '../../../../../packages/schemas/novel-pro'
import { proDraftRequest, watchProDraft } from './proClient'

function waitForStatus(signal: AbortSignal): Promise<void> {
  return new Promise(resolve => {
    const done = () => { window.clearTimeout(timer); signal.removeEventListener('abort', done); resolve() }
    const timer = window.setTimeout(done, 3000)
    signal.addEventListener('abort', done, { once: true })
    if (signal.aborted) done()
  })
}

/** Observe the same job only. A broken live stream is disclosed, never resubmitted. */
export async function observeProDraft(id: string, signal: AbortSignal, onDraft: (value: ProDraft) => void, onNotice: (value: string) => void): Promise<void> {
  onNotice('')
  try { await watchProDraft(id, signal, onDraft); return }
  catch (cause: unknown) {
    if (signal.aborted) return
    const reason = cause instanceof Error ? cause.message : String(cause)
    onNotice(`正文实时连接已断开，正在只读同步原任务状态；没有重新调用模型。连接信息：${reason}`)
  }
  while (!signal.aborted) {
    const current = await proDraftRequest(`/drafts/${id}`, undefined, signal)
    if (signal.aborted) return
    onDraft(current)
    if (current.status !== 'running') { onNotice(''); return }
    await waitForStatus(signal)
  }
}
