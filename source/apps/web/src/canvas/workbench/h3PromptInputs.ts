import type { Node, Edge } from '@xyflow/react'
import { H3_PROMPT_RULES_VERSION, H3PromptVersionSchema, type H3PromptVersion } from '../../../../../packages/schemas/h3-prompt'
import { productionReferences, readString } from './productionModel'
import { readVideoDurationSeconds } from '../../utils/videoDuration'
import { getProjectImageSettings, mergeChapterCreativeOverrideIntoProjectImageSettings } from '../projectImageSettingsStore'
import { mergeNovelVisualStyleIntoProjectImageSettings } from '../novelVisualStyleSettings'
import { useUIStore } from '../../ui/uiStore'
import { h3AudioReferences } from './h3AudioReferences'

export function collectH3PromptInputs(nodes: Node[], edges: Edge[], nodeId: string, styleImages: string[] = []) {
  const node = nodes.find(entry => entry.id === nodeId)
  if (!node || node.data.kind !== 'video') throw new Error('当前视频节点不存在')
  const references = productionReferences(nodes, edges, nodeId).map(ref => ({ url: ref.url, name: ref.name, usage: ref.usage }))
  for (const url of styleImages) if (!references.some(ref => ref.url === url)) references.push({ url, name: '制作画风参考', usage: '只参考画风、材质、色彩与光影，不替换人物、剧情或场景身份' })
  const audioReferences = h3AudioReferences(node.data)
  return { sourcePrompt: readString(node.data.prompt), targetModel: readString(node.data.videoModel), duration: readVideoDurationSeconds(node.data, 15), aspect: readString(node.data.videoSize || node.data.aspect), resolution: readString(node.data.videoResolution || node.data.resolution), references, ...(audioReferences.length ? { audioReferences } : {}), rulesVersion: H3_PROMPT_RULES_VERSION }
}
export function h3StyleImages(node: Node): string[] {
  const ui = useUIStore.getState(), projectId = ui.currentProject?.id
  if (!projectId) return []
  return mergeNovelVisualStyleIntoProjectImageSettings(node.data.novelVisualStyle, mergeChapterCreativeOverrideIntoProjectImageSettings(getProjectImageSettings(projectId), ui.currentChapterCreativeOverride)).styleImages
}
export function h3PromptInputKey(input: ReturnType<typeof collectH3PromptInputs>): string { return JSON.stringify(input) }
export function h3PromptVersionMatchesInput(input: ReturnType<typeof collectH3PromptInputs>, version: H3PromptVersion, appliedId?: unknown): boolean {
  // Pixel resolution belongs to the video request, not the prompt's content/reference binding.
  // Keep the original version and cache key intact; model capability validation still checks resolution at submission.
  const sourcePrompt = appliedId === version.id && input.sourcePrompt === version.prompt ? version.sourcePrompt : input.sourcePrompt
  return h3PromptInputKey({ ...input, sourcePrompt, resolution: version.resolution }) === version.inputKey
}
export function assertH3PromptReferenceBinding(data: Record<string, unknown>, current: ReturnType<typeof collectH3PromptInputs>): void {
  if (typeof data.h3PromptAppliedId !== 'string' || !data.h3PromptAppliedId) return
  const raw = Array.isArray(data.h3PromptVersions) ? data.h3PromptVersions.find(value => value && typeof value === 'object' && 'id' in value && value.id === data.h3PromptAppliedId) : undefined
  const version = H3PromptVersionSchema.parse(raw)
  if (h3PromptVersionMatchesInput({ ...current, sourcePrompt: version.sourcePrompt, rulesVersion: version.rulesVersion }, version)) return
  const changes = [
    current.targetModel !== version.targetModel ? '模型' : '',
    current.duration !== version.duration ? `时长（${version.duration}秒 → ${current.duration}秒）` : '',
    current.aspect !== version.aspect ? `比例（${version.aspect} → ${current.aspect}）` : '',
    JSON.stringify(current.references) !== JSON.stringify(version.references) ? '参考图顺序或用途' : '',
    JSON.stringify(current.audioReferences ?? []) !== JSON.stringify(version.audioReferences ?? []) ? '参考音频顺序或用途' : '',
  ].filter(Boolean)
  throw new Error(`H3 稿绑定的${changes.join('、') || '输入内容'}已变化，请重新适配后再生成；未提交视频`)
}
export function resolveEffectiveH3Prompt(data: Record<string, unknown>, current: ReturnType<typeof collectH3PromptInputs>): { prompt: string; version: H3PromptVersion } | null {
  if (typeof data.h3PromptAppliedId !== 'string' || !data.h3PromptAppliedId) return null
  const raw = Array.isArray(data.h3PromptVersions)
    ? data.h3PromptVersions.find(value => value && typeof value === 'object' && 'id' in value && value.id === data.h3PromptAppliedId)
    : undefined
  if (!raw) return null
  const parsed = H3PromptVersionSchema.safeParse(raw)
  if (!parsed.success) return null
  const version = parsed.data
  if (!h3PromptVersionMatchesInput(current, version, data.h3PromptAppliedId)) return null
  const adapted = version.prompt.trim()
  return adapted ? { prompt: adapted, version } : null
}
