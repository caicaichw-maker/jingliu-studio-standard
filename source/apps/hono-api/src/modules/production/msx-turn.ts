import { isDeepStrictEqual } from 'node:util'
import type { AppContext } from '../../types'
import { AppError } from '../../middleware/error'
import type { CreativeGuideScope } from '../../../../../packages/schemas/creative-guide'
import { MSX_SKILL_IDS, parseMsxPreview, parseMsxRequest, sameMsxScope, type MsxRequest } from '../../../../../packages/schemas/msx-storyboard'
import { getSucceededExecutionTraceSystemSkillPrompt } from '../memory/execution-trace-selected-skill.repo'

export function readMsxSubmission(raw: string, scope: CreativeGuideScope | null): MsxRequest {
  try {
    const request = parseMsxRequest(raw)
    if (!sameMsxScope(request.scope, scope)) throw new Error('开拍设置对应的画布已切换')
    return request
  } catch (error: unknown) {
    throw new AppError(`请先确认 MSX 开拍设置。 ${error instanceof Error ? error.message : ''}`, {
      status: 422, code: 'msx_setup_invalid',
    })
  }
}

export async function requireApprovedMsxPreview(c: AppContext, userId: string, sessionKey: string, skillId: string, request: MsxRequest, turn: {
  turnId: string
  finalResponse: string | null
  logicalTaskState: { status: string }
} | null): Promise<void> {
  if (request.step !== 'creation' || !request.previewTurnId || !request.approvedPreview) return
  try {
    if (turn?.turnId !== request.previewTurnId || turn.logicalTaskState.status !== 'succeeded' || !turn.finalResponse) throw new Error('当前预览回合已切换')
    const raw = await getSucceededExecutionTraceSystemSkillPrompt(c.env.DB, { userId, traceId: turn.turnId, sessionKey, skillIds: [skillId] })
    if (!raw) throw new Error('找不到原预览')
    const original = readMsxSubmission(raw, request.scope)
    if (original.step !== 'preview' || original.scriptText !== request.scriptText
      || !isDeepStrictEqual(original.settings, request.settings)
      || !isDeepStrictEqual(parseMsxPreview(turn.finalResponse, original.settings), request.approvedPreview)) {
      throw new Error('剧本、开拍设置或时间总览已变化')
    }
  } catch (error: unknown) {
    throw new AppError(`请核对当前 MSX 预览。 ${error instanceof Error ? error.message : ''}`, {
      status: 409, code: 'msx_preview_not_current',
    })
  }
}

export async function requireMsxImportRequest(
  c: AppContext,
  userId: string,
  scope: CreativeGuideScope,
  source: { turnId: string; sessionKey: string },
): Promise<Extract<MsxRequest, { step: 'creation' }>> {
  const raw = await getSucceededExecutionTraceSystemSkillPrompt(c.env.DB, { userId, traceId: source.turnId, sessionKey: source.sessionKey, skillIds: MSX_SKILL_IDS })
  if (!raw) throw new Error('找不到本次 MSX 制作回合的开拍设置')
  const request = readMsxSubmission(raw, scope)
  if (request.step !== 'creation') throw new Error('请先确认预览并生成完整版')
  return request
}
