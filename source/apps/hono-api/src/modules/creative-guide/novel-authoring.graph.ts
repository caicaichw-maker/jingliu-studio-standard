import { z } from 'zod'
import type { AppContext } from '../../types'
import type { CreativeGuideScope } from '../../../../../packages/schemas/creative-guide'
import { AppError } from '../../middleware/error'
import { getFlowForOwner } from '../flow/flow.repo'
import { upsertUserFlow } from '../flow/flow.service'
import { readFlowOwnerMeta } from '../flow/flow.storage-envelope'
import { loadChapterCanvasAsFlowRow, mutateChapterCanvasGraph } from '../task/agents-tool-bridge.chapter-canvas-write'

const node = z.object({ id: z.string(), data: z.record(z.unknown()) }).passthrough()
const graph = z.object({ nodes: z.array(node), edges: z.array(z.record(z.unknown())) }).passthrough()
export type NovelNode = z.infer<typeof node>
export type NovelGraph = z.infer<typeof graph>
export async function loadNovelGraph(c: AppContext, owner: string, scope: CreativeGuideScope) {
  const row = scope.chapterId ? await loadChapterCanvasAsFlowRow(c, owner, scope.chapterId, scope.projectId) : await getFlowForOwner(c.env.DB, scope.flowId, owner)
  if (!row || row.project_id !== scope.projectId) throw new AppError('当前画布不可访问', { status: 404, code: 'novel_scope_missing' })
  return { row, graph: graph.parse(JSON.parse(row.data)) }
}
export async function appendNovelGraph(c: AppContext, owner: string, scope: CreativeGuideScope, nodes: NovelNode[], edges: Record<string, unknown>[]): Promise<void> {
  const merge = (raw: unknown): NovelGraph => {
    const current = graph.parse(raw), ids = new Set(current.nodes.map(node => node.id)), edgeIds = new Set(current.edges.map(edge => edge.id))
    return { ...current, nodes: [...current.nodes, ...nodes.filter(node => !ids.has(node.id))], edges: [...current.edges, ...edges.filter(edge => !edgeIds.has(edge.id))] }
  }
  if (scope.chapterId) { await mutateChapterCanvasGraph({ c, userId: owner, chapterId: scope.chapterId, mutate: merge, broadcastNodeIds: nodes.map(node => node.id) }); return }
  const current = await loadNovelGraph(c, owner, scope)
  const host = readFlowOwnerMeta(current.graph)
  await upsertUserFlow(c, owner, { id: current.row.id, name: current.row.name, projectId: scope.projectId, ...(host.ownerType ? { ownerType: host.ownerType, ownerId: host.ownerId } : {}), data: merge(current.graph), expectedRevision: current.row.canvas_revision ?? 0, source: 'agent' })
}
export function novelText(data: Record<string, unknown>): string {
  for (const key of ['content', 'text', 'chapterText', 'scriptText', 'scriptContent', 'prompt']) if (typeof data[key] === 'string' && data[key].trim()) return data[key] as string
  throw new AppError('所选正文没有可读取的文字', { status: 400, code: 'novel_text_missing' })
}
