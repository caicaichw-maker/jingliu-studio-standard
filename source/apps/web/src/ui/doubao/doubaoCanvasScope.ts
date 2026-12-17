import type { VideoCanvasScope } from '../../../../../packages/schemas/video-generation'
import { desktopCanvasId } from '../../../../../packages/schemas/video-generation'
import { useUIStore } from '../uiStore'

export function currentDoubaoCanvasScope(): VideoCanvasScope | null {
  const state = useUIStore.getState(), chapter = state.currentChapter
  if (chapter) return { projectId: chapter.projectId, kind: 'chapter', canvasId: chapter.chapterId }
  return state.currentProject?.id && state.currentFlow.id ? { projectId: state.currentProject.id, kind: 'flow', canvasId: state.currentFlow.id } : null
}
export function isDoubaoCanvasCurrent(scope: VideoCanvasScope): boolean {
  const current = currentDoubaoCanvasScope()
  return current?.projectId === scope.projectId && current.kind === scope.kind && current.canvasId === scope.canvasId
}
export function useDoubaoCanvasId(): string {
  return useUIStore(state => state.currentChapter ? desktopCanvasId({ kind: 'chapter', canvasId: state.currentChapter.chapterId }) : state.currentFlow.id || '')
}
