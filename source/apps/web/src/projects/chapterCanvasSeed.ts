import type { CanvasFlow } from './chapterCanvasFlow.types'
import { convertPlainTextToHtml } from '../canvas/nodes/taskNode/textNodeContent'

export const CHAPTER_SEED_NODE_ID_PREFIX = 'chapter-seed-'
export const RETIRED_CHAPTER_EMPTY_TEXT = '该章节尚无构思或正文。可在左侧目录编辑本章构思，也可以新增文本节点，与Ming 助手逐步完成本章。'

export function removeRetiredChapterSeedHint<T extends { id?: unknown; data?: unknown }>(node: T, chapterId: string): T {
  if (node.id !== `${CHAPTER_SEED_NODE_ID_PREFIX}${chapterId}` || !node.data || typeof node.data !== 'object' || Array.isArray(node.data)) return node
  const data = node.data as Record<string, unknown>
  if (data.preset !== 'chapter-info') return node
  const title = typeof data.chapterTitle === 'string' ? data.chapterTitle : ''
  const prefix = `【${title}】\n\n`
  const prompt = prefix + RETIRED_CHAPTER_EMPTY_TEXT
  const emptySource = !data.chapterText && !data.content && (data.prompt === prefix || data.prompt === prefix.trim())
  const isAppHint = (value: unknown): boolean => value === RETIRED_CHAPTER_EMPTY_TEXT || value === prompt
  const fields = [data.chapterText, data.content, data.prompt].filter(value => typeof value === 'string' && value.trim())
  const hasRetiredResult = Array.isArray(data.textResults) && data.textResults.some(result =>
    result && typeof result === 'object' && !Array.isArray(result) && isAppHint((result as Record<string, unknown>).text))
  if (!emptySource && (fields.some(value => !isAppHint(value)) || (!fields.length && !hasRetiredResult))) return node
  const appHtml = emptySource ? [convertPlainTextToHtml(prefix), convertPlainTextToHtml(prefix.trim())] : [convertPlainTextToHtml(prompt), convertPlainTextToHtml(RETIRED_CHAPTER_EMPTY_TEXT)]
  if (typeof data.textHtml === 'string' && data.textHtml.trim() && !appHtml.includes(data.textHtml)) return node
  // Imported text nodes can reconstruct prompt from textResults. Remove only
  // receipts synthesized from this app hint; keep all actual authored results.
  const textResults = Array.isArray(data.textResults) ? data.textResults.filter(result => {
    if (!result || typeof result !== 'object' || Array.isArray(result)) return true
    return !isAppHint((result as Record<string, unknown>).text)
  }) : data.textResults
  return { ...node, data: { ...data, chapterText: '', content: '', prompt: '', textHtml: '',
    ...(isAppHint(data.text) ? { text: '' } : {}),
    ...(Array.isArray(data.textResults) ? { textResults } : {}),
  } }
}

/** Apply at every server ingress, including PUT receipts and conflict reads. */
export function normalizeChapterCanvasFlow(flow: CanvasFlow, chapterId: string): CanvasFlow {
  const nodes = flow.nodes.map(node => removeRetiredChapterSeedHint(node, chapterId))
  return nodes.some((node, index) => node !== flow.nodes[index]) ? { ...flow, nodes } : flow
}
