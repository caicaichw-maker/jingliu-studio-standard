export type CanvasViewportSnapshot = {
  x: number
  y: number
  zoom: number
}

const CANVAS_VIEWPORT_KEY_PREFIX = 'tapcanvas:canvas-viewport'

export function resolveLoadedCanvasViewportKey(input: {
  flowId?: string | null
  projectId?: string | null
  chapterId?: string | null
  flowOwnerType?: string | null
  flowOwnerId?: string | null
  graphProvenanceKey: string | null
}): string | null {
  if (input.chapterId) {
    if (input.graphProvenanceKey !== `chapter:${input.chapterId}`) return null
  } else if (input.flowId) {
    if (input.graphProvenanceKey !== `flow:${input.flowId}`) return null
    if (input.flowOwnerType === 'project' && input.flowOwnerId !== input.projectId) return null
  }
  return resolveCanvasViewportStorageKey(input.flowId, input.projectId, input.chapterId)
}

/**
 * 每个画布/项目一个视口槽位。刷新页面后优先恢复这个位置，
 * 与后端保存的快照解耦，避免“刚拖到别处但还没保存就刷新”回到旧位置。
 */
export function resolveCanvasViewportStorageKey(
  flowId?: string | null,
  projectId?: string | null,
  chapterId?: string | null,
): string | null {
  const chapter = String(chapterId || '').trim()
  if (chapter) return `${CANVAS_VIEWPORT_KEY_PREFIX}:chapter:${chapter}`
  const flow = String(flowId || '').trim()
  if (flow) return `${CANVAS_VIEWPORT_KEY_PREFIX}:flow:${flow}`
  const project = String(projectId || '').trim()
  // Project selection precedes flow loading. This intermediate state owns no viewport.
  if (project) return null
  return `${CANVAS_VIEWPORT_KEY_PREFIX}:local`
}

export function readCanvasViewport(key: string | null): CanvasViewportSnapshot | null {
  if (!key) return null
  try {
    const raw = window.localStorage.getItem(key)
    if (!raw) return null
    const parsed = JSON.parse(raw) as Partial<CanvasViewportSnapshot> | null
    if (!parsed || typeof parsed !== 'object') return null
    const x = Number(parsed.x)
    const y = Number(parsed.y)
    const zoom = Number(parsed.zoom)
    if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(zoom)) return null
    if (zoom < 0.05 || zoom > 4) return null
    return { x, y, zoom }
  } catch (error: unknown) {
    console.error('[canvas-viewport] read failed', { key, error })
    throw new Error('读取画布位置失败，请检查本机存储')
  }
}

export function writeCanvasViewport(key: string | null, viewport: CanvasViewportSnapshot): void {
  if (!key) return
  const x = Number(viewport.x)
  const y = Number(viewport.y)
  const zoom = Number(viewport.zoom)
  if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(zoom)) return
  if (zoom < 0.05 || zoom > 4) return
  try {
    window.localStorage.setItem(key, JSON.stringify({ x, y, zoom }))
  } catch (error: unknown) {
    console.error('[canvas-viewport] save failed', { key, error })
    throw new Error('保存画布位置失败，请检查本机存储')
  }
}
