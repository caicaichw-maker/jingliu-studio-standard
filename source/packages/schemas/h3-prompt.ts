import { z } from 'zod'

export const H3_PROMPT_RULES_VERSION = 'h3-ref2va-20261103-v1'
export const H3_PROMPT_FIELDS = ['subject_definitions', 'summary', 'retention_analysis', 'detailed_description', 'overall_soundscape', 'non_diegetic_music'] as const
export const H3AudioReferenceSchema = z.object({ url: z.string().min(1), name: z.string().max(500), usage: z.string().max(4000) }).strict()
export type H3AudioReference = z.infer<typeof H3AudioReferenceSchema>
export const H3PromptArtifactSchema = z.discriminatedUnion('status', [
  z.object({ status: z.literal('ready'), prompt: z.string().min(1).max(20000), selfCheck: z.string().min(1), warnings: z.array(z.string()) }).strict(),
  z.object({ status: z.literal('needs_input'), issues: z.array(z.string().min(1)).min(1) }).strict(),
])
export const h3PromptOutputContract: Record<string, unknown> = {
  type: 'object', required: ['status'], properties: {
    status: { type: 'string', enum: ['ready', 'needs_input'] }, prompt: { type: 'string' }, selfCheck: { type: 'string' }, warnings: { type: 'array', items: { type: 'string' } }, issues: { type: 'array', items: { type: 'string' } },
  }, additionalProperties: false,
}

/** Structural checks only. Creative interpretation belongs to the authoring Skill. */
export function validateH3PromptStructure(prompt: string, referenceCount: number, audioCount = 0): void {
  if (!Number.isInteger(referenceCount) || referenceCount < 1 || referenceCount > 9) throw new Error('H3 多图参考需要 1–9 张图片')
  let previous = -1
  for (const field of H3_PROMPT_FIELDS) {
    const marker = `${field}:`, position = prompt.indexOf(marker)
    if (position < 0 || position <= previous || prompt.indexOf(marker, position + marker.length) >= 0) throw new Error(`H3 提示词字段缺失、重复或顺序不正确：${field}`)
    previous = position
  }
  for (const match of prompt.matchAll(/<Picture (\d+)>/g)) {
    if (Number(match[1]) < 1 || Number(match[1]) > referenceCount) throw new Error(`H3 提示词引用了不存在的图片：${match[0]}`)
  }
  if (/<Video \d+>/.test(prompt)) throw new Error('当前 H3 多图工作流没有视频输入，不能引用 Video 素材标签')
  for (const match of prompt.matchAll(/<Audio (\d+)>/g)) if (Number(match[1]) < 1 || Number(match[1]) > audioCount) throw new Error('H3 提示词引用了不存在的音频素材标签')
}

export const H3PromptVersionSchema = z.object({
  id: z.string(), inputKey: z.string(), sourcePrompt: z.string(), prompt: z.string(), targetModel: z.string(), duration: z.number(), aspect: z.string(), resolution: z.string(),
  references: z.array(z.object({ url: z.string(), name: z.string(), usage: z.string() })), modelKey: z.string(), createdAt: z.string(), selfCheck: z.string(), warnings: z.array(z.string()), rulesVersion: z.string(),
  audioReferences: z.array(H3AudioReferenceSchema).max(3).optional(),
})
export type H3PromptVersion = z.infer<typeof H3PromptVersionSchema>
export const H3PromptResponseSchema = z.discriminatedUnion('status', [
  z.object({ status: z.literal('ready'), version: H3PromptVersionSchema, diagnostics: z.record(z.unknown()) }),
  z.object({ status: z.literal('needs_input'), issues: z.array(z.string()), diagnostics: z.record(z.unknown()) }),
])
export type H3PromptResponse = z.infer<typeof H3PromptResponseSchema>
