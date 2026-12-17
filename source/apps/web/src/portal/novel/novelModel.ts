import { z } from 'zod'

export const novelDocumentSchema = z.object({ id: z.string(), title: z.string(), body: z.string() })
export const novelReplySchema = z.object({
  reply: z.string().min(1),
  document: z.object({ title: z.string().min(1), body: z.string().min(1) }).nullable(),
}).strict()
export type NovelReply = z.infer<typeof novelReplySchema>
export type NovelDocument = z.infer<typeof novelDocumentSchema>
export const novelMessageSchema = z.object({
  id: z.string(), conversationId: z.string(), role: z.enum(['user', 'assistant']), text: z.string(), createdAt: z.string(),
  documentId: z.string(), draft: novelReplySchema.shape.document.optional(), applied: z.boolean().optional(),
  error: z.string().optional(),
  cancelled: z.boolean().optional(),
})
export type NovelMessage = z.infer<typeof novelMessageSchema>
const novelPendingTurnSchema = z.object({
  id: z.string(), prompt: z.string(), context: z.string(), documentId: z.string(), baseTitle: z.string(), baseBody: z.string(),
  model: z.object({ field: z.enum(['modelKey', 'modelAlias']), model: z.string() }),
  settings: z.object({ reasoningEffort: z.enum(['minimal', 'low', 'medium', 'high', 'xhigh']).optional(), serviceTier: z.enum(['default', 'priority']).optional() }),
  lastError: z.string().optional(),
})
export const novelBookSchema = z.object({
  id: z.string(), title: z.string(), updatedAt: z.string(), conversationId: z.string(),
  activeDocumentId: z.string(), documents: z.array(novelDocumentSchema),
  chapters: z.array(novelDocumentSchema), messages: z.array(novelMessageSchema),
  versions: z.array(z.object({ id: z.string(), documentId: z.string(), title: z.string(), body: z.string(), createdAt: z.string(), reason: z.string() })),
  pendingPrompt: z.string().optional(),
  pendingTurn: novelPendingTurnSchema.optional(),
  abandonedTurns: z.array(novelPendingTurnSchema),
})
export type NovelBook = z.infer<typeof novelBookSchema>
export type NovelVersion = NovelBook['versions'][number]

export function createNovelBook(prompt = ''): NovelBook {
  const id = crypto.randomUUID(), chapterId = crypto.randomUUID()
  return { id, title: '未命名作品', updatedAt: new Date().toISOString(), conversationId: crypto.randomUUID(), activeDocumentId: chapterId,
    documents: [{ id: 'story', title: '故事设定', body: '' }, { id: 'characters', title: '人物设定', body: '' }, { id: 'outline', title: '章节大纲', body: '' }],
    chapters: [{ id: chapterId, title: '第1章', body: '' }], messages: [], versions: [], abandonedTurns: [], ...(prompt.trim() ? { pendingPrompt: prompt.trim() } : {}),
  }
}
export function findNovelDocument(book: NovelBook, id = book.activeDocumentId): NovelDocument {
  const doc = [...book.documents, ...book.chapters].find(item => item.id === id)
  if (!doc) throw new Error('找不到这篇正文或设定，请重新打开作品')
  return doc
}
export function changeNovelDocument(book: NovelBook, id: string, patch: Partial<Pick<NovelDocument, 'title' | 'body'>>): NovelBook {
  findNovelDocument(book, id)
  const change = (doc: NovelDocument) => doc.id === id ? { ...doc, ...patch } : doc
  return { ...book, documents: book.documents.map(change), chapters: book.chapters.map(change) }
}
export function snapshotNovelDocument(book: NovelBook, id: string, reason: string): NovelBook {
  const doc = findNovelDocument(book, id)
  return { ...book, versions: [...book.versions, { ...doc, id: crypto.randomUUID(), documentId: id, reason, createdAt: new Date().toISOString() }] }
}
export function applyNovelDraft(book: NovelBook, messageId: string): NovelBook {
  const message = book.messages.find(item => item.id === messageId)
  if (!message?.draft) throw new Error('这条回复没有可采用的草稿')
  const next = changeNovelDocument(snapshotNovelDocument(book, message.documentId, '采用 AI 草稿前'), message.documentId, message.draft)
  return { ...next, messages: next.messages.map(item => item.id === messageId ? { ...item, applied: true } : item) }
}
