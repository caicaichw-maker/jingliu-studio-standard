import { H3AudioReferenceSchema, type H3AudioReference } from '../../../../../packages/schemas/h3-prompt'

/** Explicit node attachments are the sole ordered audio list for preview, rewrite and submission. */
export function h3AudioReferences(data: Record<string, unknown>): H3AudioReference[] {
  if (data.h3ReferenceAudios === undefined) return []
  if (!Array.isArray(data.h3ReferenceAudios)) throw new Error('H3 参考音频列表格式错误，请重新选择')
  return data.h3ReferenceAudios.map(item => H3AudioReferenceSchema.parse(item))
}
