import { useUIStore } from '../uiStore'
import { requireWorkbenchScope, assertWorkbenchScope, isWorkbenchScopeCurrent } from '../../canvas/workbench/workbenchScope'
import { persistCodexCanvasBeforeDispatch } from '../chat/codex/codexCanvasPersistence'
import { buildProjectChapterCanvasUrl, buildStudioUrl } from '../../utils/appRoutes'
import { spaNavigate } from '../../utils/spaNavigate'
import type { ProjectChapterCatalogEntry } from './projectChapterCatalogModel'

export async function returnToCanvasProjectList(projectId: string | null): Promise<void> {
  const ui = useUIStore.getState()
  if (projectId) {
    if (ui.currentProject?.id !== projectId) throw new Error('项目已切换，请重新返回画布项目页')
    if (!ui.viewOnly) {
      const scope = requireWorkbenchScope()
      await persistCodexCanvasBeforeDispatch({ flowId: scope.flowId, chapterId: scope.chapterId })
      assertWorkbenchScope(scope)
      if (!isWorkbenchScopeCurrent(scope)) throw new Error('保存期间已切换画布，请重新返回项目页')
    }
  }
  spaNavigate('/canvas')
}

/** Save the canvas being left, then open the exact saved canvas selected in the directory. */
export async function openProjectChapterCatalogEntry(entry: ProjectChapterCatalogEntry): Promise<void> {
  const ui = useUIStore.getState()
  if (ui.currentProject?.id !== entry.projectId || ui.currentChapter && ui.currentChapter.projectId !== entry.projectId) throw new Error('项目已切换，请在当前项目重新选择制作集')
  const currentChapterId = ui.currentChapter?.chapterId || null
  if (entry.kind === 'chapter' ? currentChapterId === entry.chapter.id : !currentChapterId && ui.currentFlow.id === entry.flow.id) return
  if (!ui.viewOnly) {
    const scope = requireWorkbenchScope()
    await persistCodexCanvasBeforeDispatch({ flowId: scope.flowId, chapterId: scope.chapterId })
    assertWorkbenchScope(scope)
    if (!isWorkbenchScopeCurrent(scope)) throw new Error('保存期间已切换画布，请重新选择制作集')
  }
  spaNavigate(entry.kind === 'chapter'
    ? buildProjectChapterCanvasUrl(entry.projectId, entry.chapter.id)
    : buildStudioUrl({ projectId: entry.projectId, ownerType: 'project', ownerId: entry.projectId, flowId: entry.flow.id }))
}
