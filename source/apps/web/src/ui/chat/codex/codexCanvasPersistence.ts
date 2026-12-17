import { getServerFlow } from '../../../api/server'
import { useUIStore } from '../../uiStore'

type CodexCanvasPersistenceScope = {
  flowId: string | null
  chapterId: string | null
}

export type CodexCanvasPersistenceDependencies = {
  isProjectDirty: () => boolean
  readCurrentFlowId: () => string
  saveProject: () => Promise<boolean>
  readFlowRevision: (flowId: string) => Promise<number | null>
  saveChapter: (chapterId: string) => Promise<number>
}

type CodexCanvasPersistenceWindow = Window & {
  silentSaveProject?: () => Promise<boolean>
  __TAPCANVAS_CODEX_CHAPTER_SAVE__?: (chapterId: string) => Promise<number>
}

export type PersistedCodexCanvasScope = {
  flowId: string | null
  chapterId: string | null
  canvasRevision: number | null
}

function requireCanvasRevision(value: number | null, scope: string): number {
  if (!Number.isInteger(value) || value === null || value < 0) {
    throw new Error(`${scope} 保存完成后没有返回可验证的画布版本`)
  }
  return value
}

const browserDependencies: CodexCanvasPersistenceDependencies = {
  isProjectDirty: () => useUIStore.getState().isDirty,
  readCurrentFlowId: () => String(useUIStore.getState().currentFlow.id || '').trim(),
  saveProject: async () => {
    const save = (window as CodexCanvasPersistenceWindow).silentSaveProject
    if (!save) {
      throw new Error('当前项目画布没有注册持久化能力，未发送给miim')
    }
    return save()
  },
  readFlowRevision: async (flowId) => {
    const flow = await getServerFlow(flowId)
    return typeof flow.canvasRevision === 'number' ? flow.canvasRevision : null
  },
  saveChapter: async (chapterId) => {
    const save = (window as CodexCanvasPersistenceWindow)
      .__TAPCANVAS_CODEX_CHAPTER_SAVE__
    if (!save) {
      throw new Error('当前章节画布没有注册持久化能力，未发送给miim')
    }
    return save(chapterId)
  },
}

export async function persistCodexCanvasBeforeDispatch(
  scope: CodexCanvasPersistenceScope,
  dependencies: CodexCanvasPersistenceDependencies = browserDependencies,
): Promise<PersistedCodexCanvasScope> {
  if (scope.flowId && scope.chapterId) {
    throw new Error('画布作用域不能同时包含 flowId 与 chapterId')
  }

  if (scope.chapterId) {
    const revision = await dependencies.saveChapter(scope.chapterId)
    return {
      flowId: null,
      chapterId: scope.chapterId,
      canvasRevision: requireCanvasRevision(revision, '章节画布'),
    }
  }

  let flowId = scope.flowId || dependencies.readCurrentFlowId() || null
  const assertCurrentFlow = (): void => {
    const current = dependencies.readCurrentFlowId()
    if (flowId && current && current !== flowId) throw new Error('保存期间已切换画布，请回到目标画布后重新发送。')
  }
  // A save may finish before follow-up local edits (including newly mounted node
  // layout) settle. Flush the newer snapshot, never dispatch an older revision.
  for (let attempt = 0; attempt < 3; attempt += 1) {
    assertCurrentFlow()
    if (dependencies.isProjectDirty()) {
      if (!await dependencies.saveProject()) throw new Error('画布尚未保存成功，本次未发送。请查看画布保存提示后重试。')
      assertCurrentFlow()
      flowId = flowId || dependencies.readCurrentFlowId() || null
      if (dependencies.isProjectDirty()) {
        console.info('[canvas-dispatch-save] newer local changes require another save', { flowId, attempt: attempt + 1 })
        continue
      }
    }
    if (!flowId) return { flowId: null, chapterId: null, canvasRevision: null }
    assertCurrentFlow()
    const revision = requireCanvasRevision(await dependencies.readFlowRevision(flowId), '项目画布')
    assertCurrentFlow()
    if (!dependencies.isProjectDirty()) return { flowId, chapterId: null, canvasRevision: revision }
    console.info('[canvas-dispatch-save] local changes arrived during revision read', { flowId, attempt: attempt + 1 })
  }
  throw new Error('画布仍在持续变化，本次未发送。请停止拖动或编辑，等画布保存完成后再发送。')
}
