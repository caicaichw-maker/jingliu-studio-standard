import type { AppContext } from '../../types'
import { AppError } from '../../middleware/error'
import type { VideoCanvasScope } from '../../../../../packages/schemas/video-generation'
import { FlowRevisionConflictError, getFlowByIdUnsafe } from '../flow/flow.repo'
import { getUserFlow, upsertUserFlow } from '../flow/flow.service'
import { loadChapterCanvasAsFlowRow, mutateChapterCanvasGraph } from './agents-tool-bridge.chapter-canvas-write'
import { DEFAULT_CANVAS_REVISION_CONFLICT_TIMEOUT_MS, waitForCanvasRevisionRetry } from './chapter-canvas-write-queue'

export async function assertVideoCanvasAccess(c: AppContext, owner: string, scope: VideoCanvasScope): Promise<void> {
  if (scope.kind === 'chapter') {
    await loadChapterCanvasAsFlowRow(c, owner, scope.canvasId, scope.projectId)
    return
  }
  const row = await getFlowByIdUnsafe(c.env.DB, scope.canvasId)
  if (!row || row.project_id !== scope.projectId) throw new AppError('目标画布与项目不一致', { status: 404 })
  await getUserFlow(c, row.id, owner)
}

/** Resolve the saved submission target, never the browser's currently selected canvas. */
export async function mutateVideoCanvas(c: AppContext, owner: string, scope: VideoCanvasScope, nodeId: string, mutate: (graph: unknown) => unknown): Promise<void> {
  if (scope.kind === 'chapter') {
    await assertVideoCanvasAccess(c, owner, scope)
    await mutateChapterCanvasGraph({ c, userId: owner, chapterId: scope.canvasId, broadcastNodeIds: [nodeId], mutate })
    return
  }
  const deadlineMs = Date.now() + DEFAULT_CANVAS_REVISION_CONFLICT_TIMEOUT_MS
  for (let attempt = 0; ; attempt++) {
    const row = await getFlowByIdUnsafe(c.env.DB, scope.canvasId)
    if (!row || row.project_id !== scope.projectId) throw new AppError('目标画布与项目不一致', { status: 404 })
    const flow = await getUserFlow(c, scope.canvasId, owner)
    const data = mutate(flow.data)
    if (data === flow.data) return
    try {
      await upsertUserFlow(c, owner, { id: flow.id, name: flow.name, projectId: scope.projectId, ownerType: flow.ownerType ?? undefined, ownerId: flow.ownerId, data, expectedRevision: row.canvas_revision, source: 'agent' })
      return
    } catch (error) {
      if (!(error instanceof FlowRevisionConflictError)) throw error
      const { retry } = await waitForCanvasRevisionRetry({ attempt, deadlineMs })
      if (!retry) throw error
    }
  }
}
