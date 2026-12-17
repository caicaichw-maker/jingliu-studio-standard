import { useEffect } from 'react'
import type { ReactFlowInstance } from '@xyflow/react'
import { useRFStore } from '../store'
import { createConstructionFocus } from '../constructionFocus'
import { constructionNodeBounds } from '../constructionBounds'
import { useLiveChatRunStore } from '../../ui/chat/liveChatRunStore'
import { productionImportActivity } from '../../ui/production/productionActivity'
import { guideScopeKey } from '../../ui/creative-guide/creativeGuideClient'

/** Graph scans are deferred and scoped to construction, outside the drag path. */
export function useConstructionFocus(rf: ReactFlowInstance, scope: { projectId?: string | null; flowId?: string | null; chapterId?: string | null; graphKey: string | null }): void {
  const { projectId, flowId, chapterId, graphKey } = scope
  useEffect(() => {
    const canvasId = chapterId || flowId
    if (!projectId || !canvasId || !graphKey) return
    const novelScope = guideScopeKey({ projectId, flowId: canvasId, ...(chapterId ? { chapterId } : {}) })
    let runKey = ''
    let select: ReturnType<typeof createConstructionFocus> | null = null
    let timer: ReturnType<typeof setTimeout> | undefined
    let finishing: ReturnType<typeof setTimeout> | undefined
    const fit = () => {
      timer = undefined
      const nodes = useRFStore.getState().nodes
      const bounds = constructionNodeBounds(nodes, select?.(nodes) ?? [])
      if (bounds) void rf.fitBounds(bounds, { padding: 0.3, duration: 180 })
    }
    const schedule = () => { if (select && !timer) timer = setTimeout(fit, 200) }
    const updateRun = () => {
      const run = useLiveChatRunStore.getState().activeRun
      const chatKey = run?.status === 'active' && run.projectId === projectId && run.flowId === canvasId ? run.runId : ''
      const next = chatKey || (productionImportActivity.getState().activeScopes[novelScope] ? `production:${novelScope}` : '')
      if (next === runKey) return
      if (finishing) clearTimeout(finishing)
      if (next) {
        if (timer) clearTimeout(timer)
        timer = undefined
        select = createConstructionFocus(useRFStore.getState().nodes)
      } else if (select) {
        // Allow the final server reload to settle, then release manual zoom.
        finishing = setTimeout(() => { if (timer) clearTimeout(timer); fit(); select = null; finishing = undefined }, 350)
      }
      runKey = next
    }
    const unsubscribeNodes = useRFStore.subscribe((state, previous) => { if (state.nodes !== previous.nodes) schedule() })
    const unsubscribeChat = useLiveChatRunStore.subscribe(updateRun)
    const unsubscribeNovel = productionImportActivity.subscribe(updateRun)
    updateRun()
    return () => {
      unsubscribeNodes(); unsubscribeChat(); unsubscribeNovel()
      if (timer) clearTimeout(timer)
      if (finishing) clearTimeout(finishing)
    }
  }, [rf, projectId, flowId, chapterId, graphKey])
}
