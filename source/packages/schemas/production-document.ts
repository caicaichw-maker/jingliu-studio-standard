import { z } from 'zod/v4'
import { validateH3PromptStructure } from './h3-prompt'

const id = z.string().trim().min(1).max(160)
const text = z.string().trim().min(1)
export const ProductionTargetSchema = z.object({
  model: text.max(200), label: text.max(200), aspect: text.max(30), maxDuration: z.number().int().min(1).max(120),
  resolution: z.string().max(30).optional(), promptFormat: z.literal('h3-ref2va').optional(), rulesVersion: z.string().max(100).optional(),
}).strict()
export const ProductionStyleSchema = z.object({ styleId: text.max(200), styleName: text.max(200), stylePrompt: z.string().max(8000), referenceImageUrl: z.url().nullable() }).strict()
const asset = z.object({ id, role: z.enum(['character', 'pet', 'scene', 'prop']), aspect: z.enum(['16:9','9:16','1:1','4:3','3:4','3:2','2:3']), name: text.max(200), prompt: text.max(16000), referenceIds: z.array(id).max(20), voice: z.string().max(2000), stateVersion: z.string().max(2000) }).strict()
const shot = z.object({ id, episodeId: id, sceneIds: z.array(id).min(1).max(30), label: text.max(200), duration: z.number().positive().max(120), prompt: text.max(20000), referenceIds: z.array(id).max(20) }).strict()
export const ProductionDocumentBaseSchema = z.object({
  format: z.literal('mingstudio-production'), version: z.literal(1), title: text.max(200),
  origin: z.enum(['novel', 'script', 'replica']), target: ProductionTargetSchema, visualStyle: ProductionStyleSchema,
  scriptText: z.string().max(100000).optional(),
  episodes: z.array(z.object({ id, title: text.max(200), scenes: z.array(z.object({ id, title: text.max(200) }).strict()).min(1).max(100) }).strict()).min(1).max(30),
  assets: z.array(asset).max(100), shots: z.array(shot).min(1).max(150), selfCheck: z.string().max(4000),
}).strict()
export type ProductionDocument = z.infer<typeof ProductionDocumentBaseSchema>
export type ProductionTarget = z.infer<typeof ProductionTargetSchema>
export type ProductionStyle = z.infer<typeof ProductionStyleSchema>

/** One schema owns model instructions, file validation and the importer. */
export const productionDocumentJsonSchema = z.toJSONSchema(ProductionDocumentBaseSchema, { target: 'draft-7' })

/** The model never needs to re-emit the original script; freeze known target fields. */
export function productionGenerationSchema(target: ProductionTarget): Record<string, unknown> {
  const schema = JSON.parse(JSON.stringify(productionDocumentJsonSchema)) as Record<string, unknown>
  const properties = schema.properties as Record<string, unknown>
  delete schema.$schema; delete properties.scriptText
  properties.target = { type: 'object', additionalProperties: false, required: Object.keys(target), properties: Object.fromEntries(Object.entries(target).map(([key, value]) => [key, { type: typeof value === 'number' ? 'integer' : 'string', enum: [value] }])) }
  const stripUnsupportedAnnotations = (value: unknown): void => {
    if (!value || typeof value !== 'object') return
    if (!Array.isArray(value)) { const record = value as Record<string, unknown>; if (record.format === 'uri') delete record.format; Object.values(record).forEach(stripUnsupportedAnnotations) }
    else value.forEach(stripUnsupportedAnnotations)
  }
  stripUnsupportedAnnotations(schema); return schema
}

export function validateProductionDocument(value: unknown, availableImageIds: readonly string[] = []): ProductionDocument {
  const doc = ProductionDocumentBaseSchema.parse(value)
  if (!doc.visualStyle.stylePrompt.trim() && !doc.visualStyle.referenceImageUrl) throw new Error('请提供风格说明或风格参考图')
  if (doc.target.promptFormat === 'h3-ref2va' && !/^\d{3,4}p$/.test(doc.target.resolution || '')) throw new Error('H3 制作文件缺少明确分辨率')
  validateProductionReferences(doc, availableImageIds)
  for (const s of doc.shots) {
    if (s.duration > doc.target.maxDuration) throw new Error(`分镜 ${s.id} 超过所选单段时长上限`)
    if (doc.target.promptFormat === 'h3-ref2va' && (!s.referenceIds.length || s.referenceIds.length > 9)) throw new Error(`H3 分镜 ${s.id} 需要 1–9 个参考资产`)
    if (doc.target.promptFormat === 'h3-ref2va') validateH3PromptStructure(s.prompt, s.referenceIds.length)
  }
  return doc
}
export function validateProductionReferences(doc: Pick<ProductionDocument, 'assets' | 'episodes' | 'shots'>, availableImageIds: readonly string[] = []): void {
  const unique = (ids: string[], label: string) => { if (new Set(ids).size !== ids.length) throw new Error(`${label}编号重复`) }
  unique(doc.episodes.map(e => e.id), '集'); unique(doc.episodes.flatMap(e => e.scenes.map(s => s.id)), '场景')
  unique([...doc.assets.map(a => a.id), ...doc.shots.map(s => s.id)], '资产或分镜')
  const assets = new Map(doc.assets.map(a => [a.id, a])), images = new Set([...availableImageIds, ...assets.keys()])
  for (const a of doc.assets) {
    unique(a.referenceIds, '资产参考图')
    if (a.referenceIds.some(ref => !images.has(ref) || ref === a.id)) throw new Error(`资产 ${a.id} 引用了不存在的参考图或自身`)
  }
  const visited = new Set<string>(), active = new Set<string>()
  const visit = (assetId: string): void => {
    if (active.has(assetId)) throw new Error(`资产参考关系形成循环：${assetId}`)
    if (visited.has(assetId)) return
    active.add(assetId); for (const ref of assets.get(assetId)?.referenceIds ?? []) if (assets.has(ref)) visit(ref)
    active.delete(assetId); visited.add(assetId)
  }
  for (const assetId of assets.keys()) visit(assetId)
  const covered = new Set<string>()
  for (const s of doc.shots) {
    const episode = doc.episodes.find(e => e.id === s.episodeId)
    if (!episode || s.sceneIds.some(scene => !episode.scenes.some(e => e.id === scene))) throw new Error(`分镜 ${s.id} 的集或场景引用无效`)
    unique(s.sceneIds, '分镜场景'); unique(s.referenceIds, '分镜参考图')
    if (s.referenceIds.some(ref => !images.has(ref))) throw new Error(`分镜 ${s.id} 引用了不存在的资产`)
    s.sceneIds.forEach(scene => covered.add(scene))
  }
  if (doc.episodes.some(e => e.scenes.some(s => !covered.has(s.id)))) throw new Error('制作文件存在未被分镜引用的场景')
}

export type ParsedProductionDocument = { document: ProductionDocument; raw: string; normalized: string; changes: string[] }
import { readRecoverableJSON } from './json-format.mjs'
export const readProductionJSON = readRecoverableJSON

export function parseProductionDocument(raw: string, availableImageIds: readonly string[] = []): ParsedProductionDocument {
  const { value, normalized, changes } = readProductionJSON(raw)
  return { document: validateProductionDocument(value, availableImageIds), raw, normalized, changes }
}
