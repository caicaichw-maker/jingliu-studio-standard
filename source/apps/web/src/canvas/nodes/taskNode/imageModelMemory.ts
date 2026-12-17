const PREFIX = 'tapcanvas:last-image-model:'
const listeners = new Set<() => void>()
export function initialImageModel(data: Record<string, unknown>, remembered: string, preference?: string | null): string {
  for (const value of [data.imageModel, data.modelAlias, remembered, preference]) {
    if (typeof value === 'string' && value.trim()) return value.trim()
  }
  return ''
}
export function readLastImageModel(owner: string): string {
  if (!owner || typeof window === 'undefined') return ''
  try { return window.localStorage.getItem(PREFIX + encodeURIComponent(owner))?.trim() || '' }
  catch { return '' }
}
/** Persist only the exact model key selected by the user, never a guessed provider. */
export function rememberLastImageModel(owner: string, modelKey: string): void {
  if (!owner || !modelKey.trim()) throw new Error('未能读取当前账号，图片模型记忆未保存')
  try { window.localStorage.setItem(PREFIX + encodeURIComponent(owner), modelKey.trim()) }
  catch { throw new Error('本机存储不可用，图片模型记忆未保存；当前节点的选择已保留') }
  listeners.forEach(listener => listener())
}
export function subscribeImageModelMemory(listener: () => void): () => void {
  listeners.add(listener)
  window.addEventListener('storage', listener)
  return () => { listeners.delete(listener); window.removeEventListener('storage', listener) }
}
export function canInheritImageModel(data: Record<string, unknown>, manuallySelected = false): boolean {
  if (manuallySelected) return false
  if (data.status === 'running' || data.status === 'queued') return false
  if ([data.taskId, data.imageTaskId, data.imageUrl].some(value => typeof value === 'string' && !!value.trim())) return false
  if (Array.isArray(data.imageResults) && data.imageResults.length) return false
  const selected = typeof data.imageModel === 'string' && !!data.imageModel.trim()
  const alias = typeof data.modelAlias === 'string' && !!data.modelAlias.trim()
  return (!selected && !alias) || data.imageModelSelectionSource === 'default' || data.imageModelSelectionSource === 'remembered'
}
