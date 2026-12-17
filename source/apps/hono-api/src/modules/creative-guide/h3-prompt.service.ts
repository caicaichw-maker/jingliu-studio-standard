import { z } from 'zod'
import type { AppContext } from '../../types'
import type { CreativeGuideScope } from '../../../../../packages/schemas/creative-guide'
import { H3_PROMPT_RULES_VERSION, H3PromptArtifactSchema, h3PromptOutputContract, validateH3PromptStructure, type H3PromptResponse } from '../../../../../packages/schemas/h3-prompt'
import { resolveH3WorkflowConfig, h3ResolutionValue } from '../../../../../packages/local-models/src/h3-workflow-config.mjs'
import { H3AudioReferenceSchema } from '../../../../../packages/schemas/h3-prompt'
import { readH3AudioReference } from '../local-models/h3-audio-references'
import { localModelRegistry } from '../local-models/local-models.service'
import { AppError } from '../../middleware/error'
import { loadNovelGraph } from './novel-authoring.graph'
import { authorNovelArtifact, novelHash } from './novel-authoring.cache'
import { readLocalCreativeMedia } from './creative-media-analysis'
import type { CreativeMediaPart } from './creative-video-evidence'

export const H3PromptRequestSchema = z.object({ nodeId: z.string().min(1), modelKey: z.string().min(1), inputKey: z.string().max(60000), sourcePrompt: z.string().max(20000), targetModel: z.string().min(1), duration: z.number().int().min(1).max(120), aspect: z.enum(['16:9', '9:16', '1:1']), resolution: z.string().min(1).max(30), references: z.array(z.object({ url: z.string().min(1), name: z.string().max(500), usage: z.string().max(4000) }).strict()).min(1).max(9), audioReferences: z.array(H3AudioReferenceSchema).max(3).optional(), rulesVersion: z.literal(H3_PROMPT_RULES_VERSION) }).strict()
const pending = new Map<string, Promise<H3PromptResponse>>()
export async function adaptH3Prompt(c: AppContext, owner: string, scope: CreativeGuideScope, raw: unknown): Promise<H3PromptResponse> {
  const input = H3PromptRequestSchema.parse(raw)
  const graph = (await loadNovelGraph(c, owner, scope)).graph
  const node = graph.nodes.find(entry => entry.id === input.nodeId)
  if (!node || node.data.kind !== 'video' || node.data.videoModel !== input.targetModel || String(node.data.prompt || '') !== input.sourcePrompt) throw new AppError('原节点或提示词已变化，请保存当前画布后重试', { status: 409, code: 'h3_prompt_source_changed' })
  const profile = await localModelRegistry(c).resolve(owner, input.targetModel)
  if (profile.provider !== 'autodl') throw new AppError('请先选择已配置的 H3 多图视频模型')
  const workflow = resolveH3WorkflowConfig(profile)
  if (input.duration > workflow.maxDuration || !workflow.resolutionValues.includes(h3ResolutionValue(input.resolution, input.aspect)) || input.references.length < workflow.minImages || input.references.length > workflow.maxImages || (input.audioReferences?.length ?? 0) > workflow.maxAudios) throw new AppError('提示词目标规格或参考数量超出当前 H3 工作流能力，请检查连接配置')
  const upstream = graph.edges.filter(edge => edge.target === input.nodeId).map(edge => graph.nodes.find(entry => entry.id === edge.source)).filter(entry => entry?.data.kind === 'text').map(entry => ({ id: entry!.id, text: String(entry!.data.content || entry!.data.text || entry!.data.prompt || '') }))
  if (!input.sourcePrompt.trim() && !upstream.some(entry => entry.text.trim())) throw new AppError('请填写现有提示词，或连接包含分镜内容的上游文本节点')
  const key = novelHash([owner, scope, input])
  const existing = pending.get(key)
  if (existing) return existing
  const work = (async () => {
    const media: CreativeMediaPart[] = [], imageHashes: string[] = []
    for (const [index, reference] of input.references.entries()) {
      const image = await readLocalCreativeMedia(reference.url, 'image', c.env.LOCAL_ASSET_PUBLIC_BASE_URL || process.env.LOCAL_ASSET_PUBLIC_BASE_URL)
      imageHashes.push(image.contentHash)
      media.push({ type: 'text', text: `Picture ${index + 1}: ${reference.name}; ${reference.usage}` }, { type: 'image_url', image_url: { url: image.dataUrl } })
    }
    const audioHashes: string[] = []
    for (const reference of input.audioReferences ?? []) audioHashes.push((await readH3AudioReference(c, reference.url)).contentHash)
    const { nodeId, modelKey, inputKey, ...facts } = input
    const authored = await authorNovelArtifact(c, { owner, scopeKey: novelHash([scope, nodeId, 'h3-prompt']), requestId: novelHash([facts, modelKey, upstream, imageHashes, audioHashes, workflow]), skillKey: 'mingstudio-h3-prompt', modelKey, reasoningEffort: 'low', facts: { ...facts, upstream, imageHashes, audioHashes, workflowId: profile.model, workflow, audioContentAnalyzed: false }, media, outputSchema: h3PromptOutputContract,
      validate: value => { const parsed = H3PromptArtifactSchema.parse(value); if (parsed.status === 'ready') validateH3PromptStructure(parsed.prompt, input.references.length, input.audioReferences?.length ?? 0); return parsed } })
    if (authored.artifact.status === 'needs_input') return { status: 'needs_input' as const, issues: authored.artifact.issues, diagnostics: authored.diagnostics }
    return { status: 'ready' as const, version: { id: key, inputKey, sourcePrompt: input.sourcePrompt, prompt: authored.artifact.prompt, targetModel: input.targetModel, duration: input.duration, aspect: input.aspect, resolution: input.resolution, references: input.references, ...(input.audioReferences?.length ? { audioReferences: input.audioReferences } : {}), rulesVersion: H3_PROMPT_RULES_VERSION, modelKey, createdAt: new Date().toISOString(), selfCheck: authored.artifact.selfCheck, warnings: authored.artifact.warnings }, diagnostics: authored.diagnostics }
  })()
  pending.set(key, work)
  try { return await work } finally { pending.delete(key) }
}
