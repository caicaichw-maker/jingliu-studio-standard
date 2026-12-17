import type { AppContext } from '../../types'
import type { ProScope } from '../../../../../packages/schemas/novel-pro'
import { loadProProjectAssets } from '../novel-pro/pro-project-assets'
import { loadProContinuity } from '../novel-pro/pro-continuity'
import { loadNovelGraph } from '../creative-guide/novel-authoring.graph'
import { getChapterById } from '../chapter/chapter.repo'

/** Permission checked facts only. The selected skill decides whether and how to reuse them. */
export async function loadCreationContext(c: AppContext, owner: string, scope: ProScope) {
  const current = await loadNovelGraph(c, owner, scope)
  const [projectAssets, continuity, chapter] = await Promise.all([
    loadProProjectAssets(c, owner, scope),
    loadProContinuity(c, owner, scope),
    scope.chapterId ? getChapterById({ db: c.env.DB, chapterId: scope.chapterId }) : null,
  ])
  if (scope.chapterId && (!chapter || chapter.project_id !== scope.projectId)) throw new Error('当前制作集已变化，请重新打开目标画布')
  const currentCanvas = { kind: scope.chapterId ? 'chapter' : 'flow', id: scope.chapterId || scope.flowId, title: chapter?.title ?? current.row.name }
  return { scope, currentCanvas, projectAssets, continuity }
}
