import type { ModelOption } from '../../config/models'
import { THINKING_LEVELS, type ChatModelSettings } from './useChatModelSettings'

export type ChatModelCapabilities = { reasoning: boolean; priority: boolean; reasoningLevels: ReadonlyArray<ChatModelSettings['reasoningEffort']> }

/** Deterministic transport capabilities, never a user-intent or model-selection rule. */
export function chatModelCapabilities(identifier: string | null): ChatModelCapabilities {
  let model=identifier
  if(model?.startsWith('local:')){
    const separator=model.indexOf('/')
    try{model=separator<0?null:decodeURIComponent(model.slice(separator+1))}catch{model=null}
  }
  const reasoning = model === 'gpt-6-astra' || model?.startsWith('gpt-5') === true
  const gemini = model?.startsWith('gemini-3') === true
  const grok = model === 'grok-4.6' || model === 'grok-4.5'
  // DeepSeek's current public alias defaults to high. Offer explicit native
  // low/high choices rather than labeling its high-mapped "medium" as medium.
  const deepseekFlash=model==='deepseek-flash'
  return {
    reasoningLevels: deepseekFlash ? ['low','high'] : model === 'grok-4.5' ? ['low', 'medium', 'high'] : gemini ? ['minimal', 'low', 'medium', 'high'] : ['low', 'medium', 'high', 'xhigh'],
    reasoning: deepseekFlash || grok || gemini || reasoning || model === 'deepseek-v4-flash' || model === 'deepseek-v4-pro' || model === 'deepseek-v4.1-flash',
    // The current Harness provider schema has no serviceTier request override.
    priority: false,
  }
}

export function chatModelSettingsPayload(model: string, settings: ChatModelSettings): Partial<ChatModelSettings> {
  const capabilities = chatModelCapabilities(model)
  if (capabilities.reasoning && !capabilities.reasoningLevels.includes(settings.reasoningEffort)) {
    throw new Error('当前模型不支持所选思考档位，请在模型菜单重新选择；资产提取可先选择“低”。')
  }
  if (settings.serviceTier === 'priority') {
    throw new Error('当前执行引擎不支持优先服务，请关闭优先服务设置后重试。')
  }
  return {
    ...(capabilities.reasoning && capabilities.reasoningLevels.includes(settings.reasoningEffort) ? { reasoningEffort: settings.reasoningEffort } : {}),
    ...(capabilities.priority ? { serviceTier: settings.serviceTier } : {}),
  }
}

export function selectedModelCapabilities(option: ModelOption | null): ChatModelCapabilities {
  return chatModelCapabilities(option?.modelKey ?? option?.modelAlias ?? option?.value ?? null)
}

export function availableThinkingLevels(capabilities: ChatModelCapabilities) {
  return THINKING_LEVELS.filter((level) => capabilities.reasoningLevels.includes(level.value))
}
