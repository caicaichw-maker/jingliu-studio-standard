import { currentDoubaoCanvasScope } from '../../../ui/doubao/doubaoCanvasScope'
import { focusCanvasNode } from '../../../ui/chat/blocks/blockActions'
import { buildProjectChapterCanvasUrl, buildStudioUrl } from '../../../utils/appRoutes'
import { useRFStore } from '../../store'
import { useWorkbenchViewStore } from '../workbenchViewStore'
import { requireWorkbenchScope, assertWorkbenchScope } from '../workbenchScope'
import { persistCodexCanvasBeforeDispatch } from '../../../ui/chat/codex/codexCanvasPersistence'
import { useUIStore } from '../../../ui/uiStore'
import { spaNavigate } from '../../../utils/spaNavigate'
import type { ReceivedBoard } from './receivedShots'

let focusRevision = 0

function matchesScope(
  current: ReturnType<typeof currentDoubaoCanvasScope>,
  target: ReceivedBoard['scope'],
): boolean {
  return Boolean(
    current &&
      current.projectId === target.projectId &&
      current.kind === target.kind &&
      current.canvasId === target.canvasId,
  )
}

function hasCanvasFocusHandler(): boolean {
  return typeof (window as Window & { __tcFocusNode?: (id: string) => void }).__tcFocusNode === 'function'
}

/**
 * 等待目标画布与分镜节点就绪后聚焦并居中定位该节点。
 * 兼容同画布恢复、跨画布/章节切换以及冷启动拉起画布四种场景。
 */
function scheduleFocusReceivedNode(scope: ReceivedBoard['scope'], nodeId: string): void {
  const revision = ++focusRevision
  const deadline = Date.now() + 15000
  const expectedProvenance = `${scope.kind}:${scope.canvasId}`

  const focusOnceReady = () => {
    if (revision !== focusRevision) return
    const current = currentDoubaoCanvasScope()
    const state = useRFStore.getState()
    const nodeLoaded = (state.nodes || []).some((node) => node.id === nodeId)
    const boardReady =
      matchesScope(current, scope) &&
      hasCanvasFocusHandler() &&
      nodeLoaded &&
      (!state.graphProvenanceKey || state.graphProvenanceKey === expectedProvenance)

    if (boardReady) {
      useWorkbenchViewStore.getState().setView('canvas')
      requestAnimationFrame(() => {
        if (revision !== focusRevision) return
        requestAnimationFrame(() => {
          if (revision !== focusRevision) return
          focusCanvasNode(nodeId)
          // 防止初次载入画布时的默认 fitView/zoom 覆盖刚触发的节点聚焦
          window.setTimeout(() => {
            if (revision !== focusRevision) return
            if (matchesScope(currentDoubaoCanvasScope(), scope) && hasCanvasFocusHandler()) {
              focusCanvasNode(nodeId)
            }
          }, 260)
        })
      })
      return
    }

    if (Date.now() < deadline) {
      window.setTimeout(focusOnceReady, 120)
    }
  }

  focusOnceReady()
}

export async function returnToReceivedCanvas({scope,id}:{scope:ReceivedBoard['scope'];id?:string}){
  const current=currentDoubaoCanvasScope()
  if(matchesScope(current,scope)){
    useWorkbenchViewStore.getState().setView('canvas')
    if(id)scheduleFocusReceivedNode(scope,id)
    return
  }
  if(current&&!useUIStore.getState().viewOnly){
    const saved=requireWorkbenchScope()
    await persistCodexCanvasBeforeDispatch({flowId:saved.flowId,chapterId:saved.chapterId})
    assertWorkbenchScope(saved)
  }
  const url=scope.kind==='chapter'?buildProjectChapterCanvasUrl(scope.projectId,scope.canvasId):
    buildStudioUrl({projectId:scope.projectId,ownerType:'project',ownerId:scope.projectId,flowId:scope.canvasId,shotId:id})
  spaNavigate(url)
  if(id)scheduleFocusReceivedNode(scope,id)
}
