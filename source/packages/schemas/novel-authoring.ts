import { z } from 'zod'

export const NOVEL_BOUNDED_SKILL = 'mingstudio-novel-bounded'
export const PRODUCTION_BOUNDED_SKILL = 'mingstudio-production-bounded'
export const NovelAdaptationModeSchema = z.enum(['faithful', 'reconstruct'])
export type NovelAdaptationMode = z.infer<typeof NovelAdaptationModeSchema>
export const NOVEL_STAGES = [
  { id: 'script', title: '小说转剧本', purpose: '阅读所选正文并交付完整剧本，确认一次后进入制作方案。', completion: 'review' as const },
  { id: 'production', title: '资产、分镜与视频提示词', purpose: '以已确认剧本生成资产和完整分镜提示词，不再逐步确认。', completion: 'review' as const },
]
const text = z.string().trim().min(1)
const id = text.max(160)
export const NovelTargetSchema = z.object({ model: text.max(200), label: text.max(200), aspect: text.max(30), maxDuration: z.number().int().min(1).max(120), resolution: z.string().optional(), promptFormat: z.literal('h3-ref2va').optional(), rulesVersion: z.string().optional() }).strict().superRefine((value, ctx) => { if (value.promptFormat === 'h3-ref2va' && !/^\d{3,4}p$/.test(value.resolution || '')) ctx.addIssue({ code: 'custom', message: '请选择 H3 视频分辨率' }) })
export const NovelVisualStyleSchema = z.object({
  styleId: text.max(200), styleName: text.max(200), stylePrompt: z.string().trim().max(8000),
  referenceImageUrl: z.string().url().nullable(),
}).strict().refine(value => Boolean(value.stylePrompt || value.referenceImageUrl), { message: '请选择风格库预设或填写自定义画风' })
export type NovelVisualStyle = z.infer<typeof NovelVisualStyleSchema>
export type NovelTarget = z.infer<typeof NovelTargetSchema>
export const NovelScriptSchema = z.object({
  title: text.max(200),
  episodes: z.array(z.object({ id, title: text.max(200), sourceChapterIds: z.array(id), scenes: z.array(z.object({ id, title: text.max(200), content: text.max(32000) }).strict()).min(1).max(100) }).strict()).min(1).max(30),
  selfCheck: text.max(2000),
}).strict().superRefine((value, ctx) => {
  const ids = [...value.episodes.map(episode => episode.id), ...value.episodes.flatMap(episode => episode.scenes.map(scene => scene.id))]
  if (new Set(ids).size !== ids.length) ctx.addIssue({ code: 'custom', message: '剧集与场次ID必须唯一' })
})
export type NovelScript = z.infer<typeof NovelScriptSchema>
export const NovelProductionSchema = z.object({
  assets: z.array(z.object({ id, role: z.enum(['character', 'pet', 'scene', 'prop']), name: text.max(200), prompt: text.max(16000), referenceIds: z.array(id).max(20), voice: z.string().max(2000), stateVersion: z.string().max(2000) }).strict()).max(100),
  shots: z.array(z.object({ id, episodeId: id, sceneIds: z.array(id).min(1).max(30), label: text.max(200), duration: z.number().positive(), prompt: text.max(20000), referenceIds: z.array(id).max(20) }).strict()).min(1).max(150),
  selfCheck: text.max(2000),
}).strict()
export type NovelProduction = z.infer<typeof NovelProductionSchema>
export const NovelAssetsSchema = NovelProductionSchema.pick({ assets: true, selfCheck: true })
export const NovelShotsSchema = NovelProductionSchema.pick({ shots: true, selfCheck: true })

export function validateNovelAssets(value: unknown, availableImageIds: string[]) {
  const result = NovelAssetsSchema.parse(value)
  const ids = result.assets.map(asset => asset.id)
  if (new Set(ids).size !== ids.length || ids.some(id => availableImageIds.includes(id))) throw new Error('资产ID重复或与已有图片冲突')
  for (const asset of result.assets) if (new Set(asset.referenceIds).size !== asset.referenceIds.length || asset.referenceIds.some(id => !availableImageIds.includes(id))) throw new Error('资产只能引用输入中已有的图片ID')
  return result
}

export function renderNovelScript(script: NovelScript): string {
  return [`# ${script.title}`, ...script.episodes.map(episode => [`## ${episode.title}`, ...episode.scenes.map(scene => `### ${scene.title}\n\n${scene.content}`)].join('\n\n'))].join('\n\n')
}

/** Structural checks only. Story, adaptation and visual decisions stay with the Skill. */
export function validateNovelProduction(value: unknown, script: NovelScript, availableImageIds: string[], maxDuration: number): NovelProduction {
  const plan = NovelProductionSchema.parse(value)
  const ids = [...plan.assets.map(asset => asset.id), ...plan.shots.map(shot => shot.id)]
  if (new Set(ids).size !== ids.length || ids.some(value => availableImageIds.includes(value))) throw new Error('新节点ID重复或与现有图片ID冲突')
  const references = new Set([...availableImageIds, ...plan.assets.map(asset => asset.id)])
  for (const asset of plan.assets) if (new Set(asset.referenceIds).size !== asset.referenceIds.length || asset.referenceIds.some(ref => !availableImageIds.includes(ref))) throw new Error('资产只可引用输入中已存在的图片ID')
  const covered = new Set<string>()
  for (const shot of plan.shots) {
    const episode = script.episodes.find(entry => entry.id === shot.episodeId)
    if (!episode || shot.sceneIds.some(scene => !episode.scenes.some(entry => entry.id === scene))) throw new Error('分镜的剧集或场次引用不存在')
    if (shot.duration > maxDuration) throw new Error('分镜生成段超过所选通道时长')
    if (new Set(shot.referenceIds).size !== shot.referenceIds.length || shot.referenceIds.some(ref => !references.has(ref))) throw new Error('分镜引用了未知或重复的资产ID')
    shot.sceneIds.forEach(scene => covered.add(scene))
  }
  if (script.episodes.some(episode => episode.scenes.some(scene => !covered.has(scene.id)))) throw new Error('分镜未覆盖所选剧本的全部场次')
  return plan
}

const string = { type: 'string', minLength: 1 }
const strings = { type: 'array', items: string }
const object = (properties: Record<string, unknown>) => ({ type: 'object', properties, required: Object.keys(properties), additionalProperties: false })
export const novelScriptOutputContract = object({ title: string, episodes: { type: 'array', minItems: 1, items: object({ id: string, title: string, sourceChapterIds: strings, scenes: { type: 'array', minItems: 1, items: object({ id: string, title: string, content: string }) } }) }, selfCheck: string })
export const novelProductionOutputContract = object({ assets: { type: 'array', items: object({ id: string, role: { type: 'string', enum: ['character', 'pet', 'scene', 'prop'] }, name: string, prompt: string, referenceIds: strings, voice: { type: 'string' }, stateVersion: { type: 'string' } }) }, shots: { type: 'array', minItems: 1, items: object({ id: string, episodeId: string, sceneIds: { ...strings, minItems: 1 }, label: string, duration: { type: 'number', exclusiveMinimum: 0 }, prompt: string, referenceIds: strings }) }, selfCheck: string })
export const novelAssetsOutputContract = object({ assets: novelProductionOutputContract.properties.assets, selfCheck: string })
export const novelShotsOutputContract = object({ shots: novelProductionOutputContract.properties.shots, selfCheck: string })
