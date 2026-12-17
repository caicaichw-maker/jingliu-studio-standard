import type { DoubaoTransfer } from './doubaoApi'
import { shotProgress } from '../../canvas/workbench/doubao/shotTaskState'

export function doubaoNodeTransferPatch(data: Record<string, unknown>, task: DoubaoTransfer): Record<string, unknown> {
  const detail=task.warning||task.error||task.waitingReason||task.progress||''
  const common = { doubaoTransferId: task.id, doubaoPhase: task.phase, doubaoAccountId:task.accountId, doubaoAccountName:task.accountName||'', doubaoMessage: (task.accountName ? `账号 ${task.accountName} · ` : '')+detail }
  if (task.phase === 'completed' && task.video) {
    const results: unknown[] = Array.isArray(data.videoResults) ? data.videoResults : []
    const existingIndex = results.findIndex(value => value && typeof value === 'object' && 'url' in value && value.url === task.video)
    const saved = data.generationSnapshot
    // 完成后把同一任务的配置移入版本。持久化清理器会去掉重复对象引用。
    const pending = saved && typeof saved === 'object' && 'id' in saved && saved.id === task.id && 'config' in saved ? saved.config : null
    const prior = results.find(value => value && typeof value === 'object' && 'transferId' in value && value.transferId === task.id)
    const config = pending || (prior && typeof prior === 'object' && 'generationConfig' in prior ? structuredClone(prior.generationConfig) : null)
    const completed = pending ? { ...common, generationSnapshot: null } : common
    const newResult = { url: task.video, title: task.title, transferId: task.id, ...(config ? { generationConfig: config } : {}) }
    const next = existingIndex < 0 ? [...results, newResult] : !pending ? results : results.map((value, index) =>
      index === existingIndex && value && typeof value === 'object' && 'transferId' in value && value.transferId === task.id
        ? { ...value, generationConfig: pending } : value)
    const submittedPrompt = task.sourceSnapshot?.prompt ?? data.doubaoSubmittedPrompt
    // 仅当明确存在提交时提示词快照且与当前提示词不一致时，才视为用户改写过提示词；
    // 避免重启客户端或 IPC 精简剥离 sourceSnapshot 后误判，导致新生成视频无法自动切换为主视频
    const promptEdited = typeof submittedPrompt === 'string' && data.prompt !== submittedPrompt
    const unchanged = !promptEdited
    const applied = data.doubaoResultAppliedTransferId === task.id
    if (unchanged && !task.warning && !applied && data.generationLocked !== true) {
      const index = existingIndex < 0 ? results.length : existingIndex
      const selected = next[index] as Record<string, unknown>
      return { ...completed, doubaoResultAppliedTransferId: task.id, status: 'success', videoResults: next,
        videoUrl: task.video, videoPrimaryIndex: index, assetId: selected.assetId ?? null, videoTitle: selected.title ?? task.title,
        videoThumbnailUrl: selected.thumbnailUrl ?? null, videoDuration: selected.duration ?? null }
    }
    return { ...completed, doubaoResultAppliedTransferId: task.id, status: data.status === 'running' || data.status === 'queued' ? 'idle' : data.status, videoResults: next }
  }
  if (task.phase === 'error' || task.phase === 'timeout') {
    if (task.acknowledged) {
      return { ...common, status: 'idle', progress: 0, lastError: null, error: null }
    }
    return { ...common, status: 'error', error: task.error || task.progress || '豆包任务未完成，请打开工作台核对回执' }
  }
  if (task.phase === 'cancelled') return { ...common, status: 'idle', progress: 0, lastError: null, error: null }
  if (['queued', 'received'].includes(task.phase)) return { ...common, status: 'queued', progress: undefined, error: null, lastError: null, videoTaskId: '', videoModelVendor: '' }
  if (['preparing', 'filled', 'dispatching', 'submitted','returning'].includes(task.phase)) return { ...common, status: 'running', progress: shotProgress(task) ?? undefined, error: null, lastError: null, videoTaskId: '', videoModelVendor: '' }
  return common
}
