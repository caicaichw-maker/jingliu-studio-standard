const LAST_VIDEO_MODEL_STORAGE_KEY = 'tapcanvas:last-video-model'

function readLocalStorage(): Storage | null {
  try {
    return typeof window !== 'undefined' ? window.localStorage : null
  } catch {
    return null
  }
}

/** 记住用户最近一次主动选择的视频模型，作为后续新建视频节点的默认值。 */
export function readLastVideoModel(): string {
  try {
    return readLocalStorage()?.getItem(LAST_VIDEO_MODEL_STORAGE_KEY)?.trim() || ''
  } catch {
    return ''
  }
}

export function rememberLastVideoModel(value: string): void {
  const normalized = String(value || '').trim()
  if (!normalized) return
  try {
    readLocalStorage()?.setItem(LAST_VIDEO_MODEL_STORAGE_KEY, normalized)
  } catch {
    // 隐私模式或存储被禁用时静默降级，不影响本次选择。
  }
}
