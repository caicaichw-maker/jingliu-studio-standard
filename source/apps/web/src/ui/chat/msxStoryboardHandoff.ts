import type { CreativeGuideScope } from '../../../../../packages/schemas/creative-guide'
import { isMsxSkill, parseMsxPreview, parseMsxRequest, sameMsxScope, type MsxRequest } from '../../../../../packages/schemas/msx-storyboard'

type MsxTurn = {
  selectedSkill?: { id: string; source: string } | null
  msxRequest?: string
  msxHandoffPending?: boolean
  finalResponse: string | null
  logicalTaskState: { status: string }
}

export function readMsxResult(turn: MsxTurn | null | undefined) {
  if (!turn || !isMsxSkill(turn.selectedSkill)
    || turn.logicalTaskState.status !== 'succeeded') return null
  if (turn.msxHandoffPending) return { kind: 'pending' as const }
  try {
    if (!turn.msxRequest || !turn.finalResponse) throw new Error('找不到本次开拍设置或已保存的结果')
    const request = parseMsxRequest(turn.msxRequest)
    return request.step === 'preview'
      ? { kind: 'preview' as const, request, preview: parseMsxPreview(turn.finalResponse, request.settings) }
      : { kind: 'creation' as const, request, rawJSON: turn.finalResponse }
  } catch (error: unknown) {
    return { kind: 'error' as const, message: error instanceof Error ? error.message : String(error) }
  }
}

/** The scope-checked durable result owns the actions, including before chat bubbles are reconciled. */
export function selectCompletedMsxHandoff(snapshot: {
  activeTurn: boolean
  turn: (MsxTurn & { turnId: string }) | null
} | null, scope: CreativeGuideScope | null) {
  if (!scope || snapshot?.activeTurn !== false || !snapshot.turn || !isMsxSkill(snapshot.turn.selectedSkill)) return null
  const result = readMsxResult(snapshot.turn)
  if (!result) return null
  if ((result.kind === 'preview' || result.kind === 'creation') && !sameMsxScope(result.request.scope, scope)) return null
  return { turnId: snapshot.turn.turnId, skillId: snapshot.turn.selectedSkill.id, result }
}

export function msxDisplayPrompt(request: MsxRequest): string {
  if (request.step === 'creation' && request.approvedPreview) return '已确认时间总览，生成完整分镜与资产。'
  return request.scriptText.length <= 2000 ? request.scriptText : `${request.scriptText.slice(0, 1930)}…\n（完整剧本随本轮提交）`
}
