import { playGenerationSound } from '../ui/generationSound'
import { toast } from '../ui/toast'
import { getTaskNodeCoreType } from './nodes/taskNodeSchema'

/** Called on live task writes, including reconciliation of a pending receipt. */
export function notifyMediaGeneration(
  previous: Record<string, unknown>,
  status: unknown,
  result: Record<string, unknown>,
): void {
  if (previous.canceled || result.canceled || previous.status === status) return
  const kind = getTaskNodeCoreType(typeof previous.kind === 'string' ? previous.kind : undefined)
  if (kind !== 'image' && kind !== 'video' && kind !== 'storyboard') return
  if (status === 'error' || status === 'failed') {
    if (result.lastError !== '任务已取消') playGenerationSound('error')
    return
  }
  if (status !== 'success' || kind === 'video' || typeof result.imageUrl !== 'string' || !result.imageUrl.trim()) return
  const label = typeof previous.label === 'string' ? previous.label.trim() : ''
  toast(label ? `图片生成成功 · ${label}` : '图片生成成功', 'success')
  playGenerationSound('success')
}
