import { z } from 'zod/v4'
import { ProductionDocumentBaseSchema, ProductionStyleSchema, ProductionTargetSchema, validateProductionDocument, type ProductionDocument } from './production-document'

export const NOVEL_PRO_KEY = 'mingstudio-novel-pro'
export const NOVEL_PRO_NAME = '小说转短剧 pro版'
export const ProScopeSchema = z.object({ projectId: z.string().min(1), flowId: z.string().min(1), chapterId: z.string().optional() }).strict()
export const ProStageSchema = z.enum(['script', 'assets', 'storyboard'])
export type ProStage = z.infer<typeof ProStageSchema>
const common = {
  status: z.enum(['complete', 'needs_input']).describe('complete表示本步可供用户审阅并继续；确有阻断交付的信息缺口才用needs_input。'),
  content: z.string().min(1).max(100000),
  issues: z.array(z.string().max(2000)).max(30).describe('complete时为非阻断的制作说明和审阅提醒；needs_input时列明必须补充的阻断事项。'),
}
export const ProScriptSchema = z.object(common).strict()
export const ProReuseSchema = z.object({ sourceId: z.string().min(1), mode: z.enum(['reuse', 'reference']) }).strict()
export const ProProjectAssetSchema = z.object({
  sourceId: z.string(), scope: ProScopeSchema, nodeId: z.string(), name: z.string(), canvasName: z.string(),
  role: z.enum(['character','pet','scene','prop']), aspect: z.string(), prompt: z.string(), voice: z.string(), stateVersion: z.string(), imageUrl: z.string(),
})
export type ProProjectAsset = z.infer<typeof ProProjectAssetSchema>
export const ProAssetsSchema = z.object({ ...common, title: z.string().min(1).max(200), assets: z.array(ProductionDocumentBaseSchema.shape.assets.element.extend({ reuse: ProReuseSchema.nullable().optional() }).strict()).max(100) }).strict()
export const ProStoryboardSchema = z.object({ ...common, episodes: z.array(ProductionDocumentBaseSchema.shape.episodes.element).max(30), shots: z.array(ProductionDocumentBaseSchema.shape.shots.element).max(150) }).strict()
export type ProAssets = z.infer<typeof ProAssetsSchema>
export type ProStoryboard = z.infer<typeof ProStoryboardSchema>
export const ProCreateSchema = z.object({ scope: ProScopeSchema, origin: z.enum(['novel', 'script']), source: z.string().trim().min(1).max(48000), requirements: z.string().max(8000), adaptationMode: z.enum(['faithful', 'reconstruct']) }).strict()
export const ProGenerateSchema = z.object({
  stage: ProStageSchema, expectedRevision: z.number().int().nonnegative(), modelKey: z.string().min(1), reasoningEffort: z.enum(['minimal','low','medium','high','xhigh']).optional(),
  screenplay: z.string().max(50000).optional(), assets: ProAssetsSchema.optional(), visualStyle: ProductionStyleSchema.optional(), target: ProductionTargetSchema.optional(),
}).strict()
export type ProGenerate = z.infer<typeof ProGenerateSchema>
export const proSkillKeys: Record<ProStage, string> = { script: 'mingstudio-novel-to-screenplay', assets: 'mingstudio-screenplay-to-assets', storyboard: 'mingstudio-screenplay-to-storyboard' }
export function proOutputSchema(stage: ProStage): Record<string, unknown> {
  return z.toJSONSchema(stage === 'script' ? ProScriptSchema : stage === 'assets' ? ProAssetsSchema : ProStoryboardSchema, { target: 'draft-7' })
}
export const ProAttemptSchema = z.object({
  id: z.string(), stage: ProStageSchema, modelKey: z.string(), startedAt: z.string(), finishedAt: z.string().optional(),
  input: z.record(z.string(), z.unknown()), candidate: z.string(), result: z.unknown().optional(), error: z.string().optional(), diagnostics: z.record(z.string(), z.unknown()).optional(),
})
export const ProDraftSchema = z.object({
  id: z.string().uuid(), owner: z.string(), scope: ProScopeSchema, origin: z.enum(['novel', 'script']), source: z.string(), requirements: z.string(), adaptationMode: z.enum(['faithful','reconstruct']),
  revision: z.number().int(), stage: ProStageSchema, status: z.enum(['source','running','ready','needs_input','failed']),
  screenplay: z.string(), assets: ProAssetsSchema.optional(), storyboard: ProStoryboardSchema.optional(), visualStyle: ProductionStyleSchema.optional(), target: ProductionTargetSchema.optional(),
  projectAssets: z.array(ProProjectAssetSchema).optional(),
  error: z.string(), attempts: z.array(ProAttemptSchema), updatedAt: z.string(),
})
export type ProDraft = z.infer<typeof ProDraftSchema>
export type ProScope = z.infer<typeof ProScopeSchema>
export function completedProIssues(draft: ProDraft | null): string[] {
  if (!draft || draft.status !== 'ready') return []
  if (draft.stage === 'assets') return draft.assets?.issues ?? []
  if (draft.stage === 'storyboard') return draft.storyboard?.issues ?? []
  const result = ProScriptSchema.safeParse(draft.attempts.at(-1)?.result)
  return result.success && result.data.status === 'complete' ? result.data.issues : []
}
export function textOnlyProStyle(input: unknown) {
  const style = ProductionStyleSchema.parse(input)
  if (!style.stylePrompt.trim()) throw new Error('请填写文字画风说明；pro版不会自动附加风格样图')
  return { ...style, referenceImageUrl: null }
}
export function proProductionDocument(draft: Pick<ProDraft, 'origin'|'screenplay'|'assets'|'storyboard'|'visualStyle'|'target'>): ProductionDocument {
  if (!draft.assets || draft.assets.status !== 'complete' || !draft.storyboard || draft.storyboard.status !== 'complete' || !draft.target || !draft.visualStyle) throw new Error('请先完成并确认资产与分镜')
  return validateProductionDocument({ format: 'mingstudio-production', version: 1, origin: draft.origin, title: draft.assets.title,
    scriptText: draft.screenplay, target: draft.target, visualStyle: textOnlyProStyle(draft.visualStyle),
    assets: draft.assets.assets.map(({reuse: _reuse, ...asset}) => asset), episodes: draft.storyboard.episodes, shots: draft.storyboard.shots, selfCheck: draft.storyboard.issues.join('\n'),
  })
}
