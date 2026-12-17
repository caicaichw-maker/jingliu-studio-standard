import { useRFStore } from '../../canvas/store'
import { assertManualNodePrerequisites } from '../../runner/dag'
import { buildDoubaoNodeDraft, validateDoubaoDraft, type DoubaoGenerationDraft } from './doubaoNodeDraft'
import { assertNoActiveDoubaoTransfer } from './doubaoPresentation'
import { DOUBAO_VIDEO_MODEL, DOUBAO_VIDEO_MODEL_NAME } from './doubaoVideoModel'
import { doubaoState } from './useDoubao'
import type { DoubaoTransfer } from './doubaoApi'
import { DOUBAO_AUTO_ACCOUNT, effectiveDoubaoAccountSelection, submissionAccount } from './doubaoAccountSelection'

import { currentDoubaoCanvasScope, isDoubaoCanvasCurrent } from './doubaoCanvasScope'
import { desktopCanvasId } from '../../../../../packages/schemas/video-generation'
import { DOUBAO_CANVAS_VIDEO_MODEL } from './doubaoVideoModel'
import { generateCanvasVideoNode } from './generateCanvasVideoNode'
import { useWorkbenchViewStore } from '../../canvas/workbench/workbenchViewStore'
import { followAcceptedGeneration, resetGenerationView } from '../../canvas/workbench/doubao/generationView'
import { doubaoNodeTransferPatch } from './doubaoNodeTransfer'

const pending = new Set<string>()
const draftIdentity = (draft: DoubaoGenerationDraft): string => JSON.stringify({
  prompt: draft.prompt, duration: draft.duration, ratio: draft.ratio,
  references: draft.references.map(image => ({ url: image.url, name: image.name })),
  referenceMentions:draft.referenceMentions,
  editorPrompt:draft.editorPrompt,
  submissionPrompt:draft.submissionPrompt,
})

/** A manual node click opens its chosen managed browser and submits one exact node. */
export async function generateDoubaoVideoNode(nodeId: string, save: () => Promise<boolean>): Promise<DoubaoTransfer> {
  if(useRFStore.getState().nodes.find(n=>n.id===nodeId)?.data.videoModel===DOUBAO_CANVAS_VIDEO_MODEL){
    const ticket=resetGenerationView(),scope=currentDoubaoCanvasScope()
    const receipt=await generateCanvasVideoNode(nodeId,save)
    if(window.mingDesktop?.doubaoControl && scope && isDoubaoCanvasCurrent(scope) && followAcceptedGeneration(ticket,receipt))
      useWorkbenchViewStore.getState().setView('workbench')
    return receipt
  }
  if(useRFStore.getState().nodes.find(n=>n.id===nodeId)?.data.videoModel===DOUBAO_VIDEO_MODEL)throw new Error('旧浏览器通道已停用，请将节点模型切换为豆包画布，并在镜流管理账号')
  const scope = currentDoubaoCanvasScope()
  if (!scope) throw new Error('请先创建并保存当前画布，再生成豆包视频')
  const projectId = scope.projectId, flowId = desktopCanvasId(scope)
  const key = `${projectId}:${flowId}:${nodeId}`
  if (pending.has(key)) throw new Error('此节点正在准备豆包任务，请勿重复点击')
  pending.add(key)
  try {
    const initial = useRFStore.getState()
    const node = initial.nodes.find(item => item.id === nodeId)
    if (node?.data.videoModel !== DOUBAO_VIDEO_MODEL) throw new Error('当前视频节点未选择豆包模型')
    const draft = buildDoubaoNodeDraft(nodeId, initial.nodes, initial.edges)
    validateDoubaoDraft(draft)
    assertManualNodePrerequisites(nodeId, initial.nodes, initial.edges)
    const accountId = effectiveDoubaoAccountSelection(doubaoState.store.getState().selectedByProject[projectId])
    const assertCurrent = (): void => {
      if (!isDoubaoCanvasCurrent(scope)) throw new Error('当前画布已切换，本次未提交豆包')
      if (effectiveDoubaoAccountSelection(doubaoState.store.getState().selectedByProject[projectId]) !== accountId) throw new Error('生成账号已变化，请重新点击节点生成')
      const graph = useRFStore.getState()
      const live = graph.nodes.find(item => item.id === nodeId)
      if (live?.data.videoModel !== DOUBAO_VIDEO_MODEL
        || draftIdentity(buildDoubaoNodeDraft(nodeId, graph.nodes, graph.edges)) !== draftIdentity(draft)) {
        throw new Error('准备期间节点提示词、参数或参考图已变化，请重新核对后生成')
      }
    }
    await doubaoState.refresh()
    assertCurrent()
    const state = doubaoState.store.getState()
    if (!state.connected) throw new Error(state.error || '豆包桌面通道未连接，请先启动 miimTV 豆包浏览器')
    const account = state.status?.accounts.find(item => item.id === accountId)
    const autoAssign = accountId === DOUBAO_AUTO_ACCOUNT
    if (!autoAssign && !account?.enabled) throw new Error('所选豆包账号不存在或已停用，请在左侧重新选择')
    const target = { projectId, episodeId: flowId, shotId: nodeId }
    assertNoActiveDoubaoTransfer(target, state.status?.transfers || [])
    // /open uses the existing Electron host, never a new browser profile or a web modal.
    if (!autoAssign) {
      await doubaoState.operate('open', { id: accountId })
      assertCurrent()
      const opened = doubaoState.store.getState().status?.accounts.find(item => item.id === accountId)
      if (!opened || !['ready', 'standby'].includes(opened.status)) {
        throw new Error('已打开所选豆包浏览器，请完成登录确认并核对本机限制后重新生成')
      }
    }
    const receipt = await doubaoState.enqueue(async () => {
      assertCurrent()
      assertNoActiveDoubaoTransfer(target, doubaoState.store.getState().status?.transfers || [])
      if (!await save()) throw new Error('画布尚未保存，本次未提交豆包')
      assertCurrent()
      return { target, title: draft.title, text: draft.prompt, ...submissionAccount(accountId), model: DOUBAO_VIDEO_MODEL_NAME,
        duration: draft.duration, ratio: draft.ratio, images: draft.references,referenceMentions:draft.referenceMentions,inlinePrompt:draft.submissionPrompt }
    })
    if (isDoubaoCanvasCurrent(scope)) {
      const graph = useRFStore.getState()
      if (graph.nodes.some(item => item.id === nodeId && item.data.kind === 'video')) {
        graph.updateNodeData(nodeId, { ...doubaoNodeTransferPatch(node.data,receipt), doubaoSubmittedPrompt: draft.prompt })
        graph.appendLog(nodeId, `[${new Date().toISOString()}] doubao_queued transferId=${receipt.id} accountId=${receipt.accountId} selection=${accountId}`)
      }
      // Automatic allocation is resolved by the receipt, never by account order.
      // Show the same account window after preserving the accepted task so a
      // visibility failure cannot be mistaken for an unsubmitted generation.
      if (autoAssign) {
        try { await doubaoState.operate('open', { id: receipt.accountId }) }
        catch (error: unknown) {
          throw new Error(`任务已加入豆包队列，回执 ${receipt.id}；账号浏览器未能显示：${error instanceof Error ? error.message : String(error)}。请从账号栏打开原任务，请勿再次点击生成`)
        }
      }
    }
    return receipt
  } finally { pending.delete(key) }
}
