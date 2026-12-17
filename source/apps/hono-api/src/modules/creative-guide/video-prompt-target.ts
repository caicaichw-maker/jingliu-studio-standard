import type { AppContext } from '../../types'
import type { NovelTarget } from '../../../../../packages/schemas/novel-authoring'
import { localModelRegistry } from '../local-models/local-models.service'
import { H3_PROMPT_RULES_VERSION } from '../../../../../packages/schemas/h3-prompt'
import { resolveH3WorkflowConfig, h3ResolutionValue } from '../../../../../packages/local-models/src/h3-workflow-config.mjs'

/** Bind a user-selected protocol, never infer prompt semantics from model names. */
export async function resolveVideoPromptTarget(c: AppContext, owner: string, target: NovelTarget): Promise<NovelTarget & { rulesVersion?: string }> {
  if (!target.model.startsWith('local:')) { if (target.promptFormat === 'h3-ref2va') throw new Error('H3 执行格式必须绑定已接入的 H3 模型连接'); return target }
  const profile = await localModelRegistry(c).resolve(owner, target.model)
  if (profile.kind !== 'video') throw new Error('提示词目标必须为视频模型')
  if (profile.provider !== 'autodl') { if (target.promptFormat === 'h3-ref2va') throw new Error('所选连接不是 H3，不能声明 H3 执行格式'); return target }
  const workflow = resolveH3WorkflowConfig(profile)
  if (!['16:9', '9:16', '1:1'].includes(target.aspect) || target.maxDuration > workflow.maxDuration || !workflow.resolutionValues.includes(h3ResolutionValue(target.resolution || '', target.aspect))) throw new Error('请选择当前 H3 工作流支持的画幅、时长和分辨率')
  return { ...target, promptFormat: 'h3-ref2va', rulesVersion: H3_PROMPT_RULES_VERSION }
}
