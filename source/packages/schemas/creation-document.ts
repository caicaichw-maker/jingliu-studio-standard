import { z } from 'zod/v4'
import { ProductionDocumentBaseSchema, ProductionStyleSchema, readProductionJSON, validateProductionDocument, validateProductionReferences, type ProductionStyle } from './production-document'

/** Creative output is independent of provider, render settings and the later style selection. */
export const CreationDocumentSchema = ProductionDocumentBaseSchema.omit({ target: true, visualStyle: true }).extend({
  version: z.literal(2),
  scriptText: z.string().trim().min(1).max(100000),
  assets: z.array(ProductionDocumentBaseSchema.shape.assets.element.extend({
    reuse: z.object({ sourceId: z.string().min(1), mode: z.enum(['reuse', 'reference']) }).strict().nullable().optional(),
  }).strict()).max(100),
}).strict()
export type CreationDocument = z.infer<typeof CreationDocumentSchema>
export const creationDocumentJsonSchema = z.toJSONSchema(CreationDocumentSchema, { target: 'draft-7' })
export function validateCreationDocument(value: unknown): CreationDocument {
  const doc = CreationDocumentSchema.parse(value)
  validateProductionReferences(doc)
  return doc
}
export function parseCreationDocument(raw: string): CreationDocument {
  return validateCreationDocument(readProductionJSON(raw).value)
}

export function parseProductionImportDocument(raw: string, availableImageIds: readonly string[] = []) {
  const { value, changes } = readProductionJSON(raw)
  const document = value && typeof value === 'object' && 'version' in value && value.version === 2
    ? validateCreationDocument(value)
    : validateProductionDocument(value, availableImageIds)
  return { document, changes }
}
export function applyCreationStyle(doc: CreationDocument, input: ProductionStyle): CreationDocument & { visualStyle: ProductionStyle } {
  const style = ProductionStyleSchema.parse(input)
  if (!style.stylePrompt.trim()) throw new Error('请选择画风或填写自定义风格说明')
  // A style-library cover is not an automatically authorized reference image.
  const visualStyle = { ...style, referenceImageUrl: null }
  const compose = (prompt: string) => `${prompt}\n\n【画风】\n${style.stylePrompt.trim()}`
  return { ...doc, visualStyle, assets: doc.assets.map(asset => ({ ...asset, prompt: asset.reuse?.mode === 'reuse' ? asset.prompt : compose(asset.prompt) })), shots: doc.shots.map(shot => ({ ...shot, prompt: compose(shot.prompt) })) }
}
