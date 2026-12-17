import type { Edge, Node } from '@xyflow/react'
import { assertManualNodePrerequisites, collectDagRunPlan } from '../runner/dag'
import { getTaskNodeCoreType } from './nodes/taskNodeSchema'
import { selectionTaskIds } from './selectionScope'

type Graph = { nodes: Node[]; edges: Edge[]; scope: string | null }
export type SelectionGenerationServices = {
  read: () => Graph
  run: (node: Node) => Promise<void>
  fail: (nodeId: string, message: string) => void
}
export type SelectionGenerationResult = {
  completed: string[]; submitted: string[]; existing: string[]; active: string[]
  failed: { nodeId: string; message: string }[]
}

const ACTIVE_STATUSES = new Set(['queued', 'running', 'pending', 'submitted', 'generating'])
export function isGenerationActive(node: Node): boolean {
  return ACTIVE_STATUSES.has(String(node.data.status ?? ''))
}

/** Existing results remain reusable even when a later attempt failed. */
export function hasPreservedMedia(node: Node): boolean {
  const isUrl = (value: unknown): boolean => {
    if (typeof value !== 'string') return false
    try { const url = new URL(value); return url.protocol === 'http:' || url.protocol === 'https:' }
    catch { return false }
  }
  const data = node.data
  if ([data.imageUrl, data.videoUrl, data.audioUrl].some(isUrl)) return true
  return [data.imageResults, data.videoResults, data.audioResults, data.storyboardEditorCells].some(value =>
    Array.isArray(value) && value.some(item => item && typeof item === 'object' && (
      isUrl((item as Record<string, unknown>).url) || isUrl((item as Record<string, unknown>).imageUrl)
    )))
}

export function selectedGenerationIds(nodes: readonly Node[], selectedIds: readonly string[]): string[] {
  const ids = new Set(selectionTaskIds(nodes, selectedIds))
  return nodes.filter(node => ids.has(node.id) && node.data.readOnly !== true && node.data.skipDagRun !== true
    && ['image', 'video', 'audio', 'storyboard'].includes(getTaskNodeCoreType(String(node.data.kind ?? '')))).map(node => node.id)
}

/** One explicit batch, no retries. Missing unselected prerequisites are reported, never generated. */
export async function runSelectionGeneration(selectedIds: readonly string[], services: SelectionGenerationServices, force = false): Promise<SelectionGenerationResult> {
  const initial = services.read()
  if (!initial.scope) throw new Error('请先创建并保存当前画布，再生成所选节点')
  const scope = initial.scope
  const ids = selectedGenerationIds(initial.nodes, selectedIds)
  const result: SelectionGenerationResult = { completed: [], submitted: [], existing: [], active: [], failed: [] }
  const pending = new Set(ids)
  const dependencies = new Map(ids.map(id => [id, collectDagRunPlan(id, initial.nodes, initial.edges, { force: true }).requiredNodeIds]))
  while (pending.size > 0) {
    if (services.read().scope !== scope) throw new Error('画布已切换，剩余所选节点未提交；已提交任务保留')
    const id = [...pending].find(candidate => ![...(dependencies.get(candidate) ?? [])].some(dependency => dependency !== candidate && pending.has(dependency)))
    if (!id) throw new Error('所选节点存在循环依赖，剩余节点未提交')
    pending.delete(id)
    const graph = services.read()
    const node = graph.nodes.find(item => item.id === id)
    if (!node) { result.failed.push({ nodeId: id, message: '节点已被移除，未提交' }); continue }
    if (isGenerationActive(node)) { result.active.push(id); continue }
    if (!force && hasPreservedMedia(node)) { result.existing.push(id); continue }
    try {
      assertManualNodePrerequisites(id, graph.nodes, graph.edges)
      await services.run(node)
      if (services.read().scope !== scope) throw new Error('画布已切换，已提交任务保留')
      const current = services.read().nodes.find(item => item.id === id)
      if (current && isGenerationActive(current)) result.submitted.push(id)
      else if (current?.data.status === 'success') result.completed.push(id)
      else throw new Error(String(current?.data.lastError || '任务未返回成功结果或受理状态'))
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : String(error)
      if (services.read().scope !== scope) throw new Error('画布已切换，剩余所选节点未提交；已提交任务保留')
      result.failed.push({ nodeId: id, message })
      services.fail(id, message)
    }
  }
  return result
}
