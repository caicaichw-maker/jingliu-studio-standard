import type { Node, Edge } from '@xyflow/react'
import { API_BASE } from '../../api/server'
import type { CreativeGuide, CreativeGuideScope } from '../creative-guide/creativeGuideClient'
import type { ProductionDraft } from '../../../../../packages/schemas/production-draft'
import type { ProductionDocument, ProductionStyle, ProductionTarget } from '../../../../../packages/schemas/production-document'
import { persistCodexCanvasBeforeDispatch } from '../chat/codex/codexCanvasPersistence'
import { assertWorkbenchScope, requireWorkbenchScope, isWorkbenchScopeCurrent } from '../../canvas/workbench/workbenchScope'
import { useRFStore } from '../../canvas/store'
import { setCreativeGuideCache } from '../creative-guide/creativeGuideClient'
import { setProductionImportActive } from './productionActivity'
import { guideScopeKey } from '../creative-guide/creativeGuideClient'
import { showProductionImportSummary } from './ProductionImportSummary'
import { useAuth } from '../../auth/store'
import { projectDefaultNodePatch, projectDefaultsKey, type ProjectGenerationDefaults } from '../../canvas/nodes/taskNode/projectGenerationDefaults'

export type { ProductionDraft }
export async function productionRequest<T>(route: string, body?: unknown): Promise<T> {
  const response = await fetch(`${API_BASE}/production${route}`, { method: body === undefined ? 'GET' : 'POST', credentials: 'include', ...(body === undefined ? {} : { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }) })
  const data: unknown = await response.json()
  if (!response.ok) throw new Error(data && typeof data === 'object' && 'message' in data ? String(data.message) : data && typeof data === 'object' && 'error' in data ? String(data.error) : `制作请求失败（${response.status}）`)
  return data as T
}
export async function createDraft(scope: CreativeGuideScope, origin: ProductionDocument['origin'], sourceText: string, sourceNodeIds: string[]): Promise<ProductionDraft> {
  const current = requireWorkbenchScope()
  await persistCodexCanvasBeforeDispatch({ flowId: current.flowId, chapterId: current.chapterId }); assertWorkbenchScope(current)
  return (await productionRequest<{ draft: ProductionDraft }>('/drafts', { scope, origin, sourceText, sourceNodeIds })).draft
}
export async function generateDraft(id: string, input: { step: 'script' | 'json'; modelKey: string; reasoningEffort?: string; authorVersion?: string; adaptationMode?: 'faithful' | 'reconstruct'; screenplay?: string; target?: ProductionTarget; visualStyle?: ProductionStyle }): Promise<ProductionDraft> {
  return (await productionRequest<{ draft: ProductionDraft }>(`/drafts/${id}/generate`, input)).draft
}
export type Imported = { graph: { nodes: Node[]; edges: Edge[] }; guide: CreativeGuide | null; nodeIds: string[]; createdNodeIds: string[]; createdEdgeIds: string[]; alreadyImported: boolean; normalization: string[]; canvasRevision?: number }
export async function importProductionJSON(scope: CreativeGuideScope, rawJSON: string, creationStyle?: ProductionStyle, reuseSnapshot?: Record<string,string>, videoAspect?: string, msxSource?: { turnId: string; sessionKey: string }): Promise<Imported> {
  const current = requireWorkbenchScope()
  if (scope.projectId !== current.projectId || scope.flowId !== (current.chapterId || current.flowId)) throw new Error('导入画布已切换，请在目标画布重新打开导入窗口')
  const owner = useAuth.getState().user?.sub
  const defaults: ProjectGenerationDefaults = (creationStyle || videoAspect) && owner ? JSON.parse(localStorage.getItem(projectDefaultsKey(String(owner),scope.projectId)) || '{}') : {}
  await persistCodexCanvasBeforeDispatch({ flowId: current.flowId, chapterId: current.chapterId }); assertWorkbenchScope(current)
  const activityKey = guideScopeKey(scope); setProductionImportActive(activityKey, true)
  try {
  const result = await productionRequest<Imported>('/import', { scope, rawJSON, creationStyle, reuseSnapshot, videoAspect, msxSource })
  const created = new Set(result.createdNodeIds)
  result.graph.nodes = result.graph.nodes.map(node => {
    if (!created.has(node.id)) return node
    const patch = projectDefaultNodePatch(node.data,defaults)
    return patch ? {...node,data:{...node.data,...patch}} : node
  })
  applyProductionImportResult(scope,result)
  return result
  } finally { setProductionImportActive(activityKey, false) }
}
export function applyProductionImportResult(scope: CreativeGuideScope, result: Imported): void {
  const current = requireWorkbenchScope()
  if (scope.projectId === current.projectId && scope.flowId === (current.chapterId || current.flowId) && isWorkbenchScopeCurrent(current)) {
    const included = new Set(result.nodeIds), edges = new Set(result.createdEdgeIds)
    useRFStore.setState(state => {
      const present = new Set(state.nodes.map(n => n.id)), removed = new Set(state.locallyDeletedNodeIds), presentEdges = new Set(state.edges.map(e => e.id))
      return { nodes: [...state.nodes, ...result.graph.nodes.filter(n => included.has(n.id) && !present.has(n.id) && !removed.has(n.id))], edges: [...state.edges, ...result.graph.edges.filter(e => edges.has(e.id) && !presentEdges.has(e.id))] }
    })
    if (result.guide) setCreativeGuideCache(scope, result.guide)
    if (!scope.chapterId && typeof result.canvasRevision === 'number' && typeof window !== 'undefined') {
      const host = window as unknown as Record<string, unknown>, previous = host.__TAPCANVAS_FLOW_REVISION__
      host.__TAPCANVAS_FLOW_REVISION__ = Math.max(typeof previous === 'number' ? previous : 0, result.canvasRevision)
    }
    showProductionImportSummary(result)
  }
}
export function downloadProductionText(name: string, content: string, json = false): void {
  const url = URL.createObjectURL(new Blob([content], { type: json ? 'application/json;charset=utf-8' : 'text/plain;charset=utf-8' }))
  const link = document.createElement('a'); link.href = url; link.download = name; link.click(); setTimeout(() => URL.revokeObjectURL(url), 1000)
}
