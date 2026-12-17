import { createHash } from 'node:crypto'
import type { AppContext } from '../../types'
import type { CreativeGuideScope } from '../../../../../packages/schemas/creative-guide'
import type { ProductionStyle } from '../../../../../packages/schemas/production-document'
import { parseProductionImportDocument, applyCreationStyle } from '../../../../../packages/schemas/creation-document'
import { loadProProjectAssets, proAssetSources } from '../novel-pro/pro-project-assets'
import { projectProductionDocument, type ProductionAssetSource } from '../../../../../packages/schemas/production-import'
import { productionManifestGuide } from '../../../../../packages/schemas/production-guide'
import { loadNovelGraph } from '../creative-guide/novel-authoring.graph'
import { readFlowOwnerMeta } from '../flow/flow.storage-envelope'
import { upsertUserFlow } from '../flow/flow.service'
import { mutateChapterCanvasGraph } from '../task/agents-tool-bridge.chapter-canvas-write'
import { formatMsxAssetImagePrompt, parseMsxCreation, type MsxRequest } from '../../../../../packages/schemas/msx-storyboard'

export async function importProductionFile(c: AppContext, owner: string, scope: CreativeGuideScope, raw: string, assetSources: Record<string,ProductionAssetSource> = {}, creationStyle?: ProductionStyle, reuseSnapshot?: Record<string,string>, videoAspect?: string, msx?: Extract<MsxRequest, { step: 'creation' }>) {
  if (msx) parseMsxCreation(raw, msx)
  const current = await loadNovelGraph(c, owner, scope)
  const images = current.graph.nodes.filter(n => ['image', 'imageEdit'].includes(String(n.data.kind)) && (n.data.imageUrl || Array.isArray(n.data.imageResults) && n.data.imageResults.length)).map(n => n.id)
  const parsed = parseProductionImportDocument(raw, images)
  const creation = parsed.document.version === 2 ? parsed.document : null
  if (creation?.origin === 'replica' && !videoAspect) throw new Error('请选择本次复刻画幅，避免原片比例丢失')
  const style = creation && creation.origin !== 'replica' ? creationStyle : undefined
  if (creation && creation.origin !== 'replica' && !style) throw new Error('请选择本集画风')
  const document = creation && style ? applyCreationStyle(creation, style) : parsed.document
  if (creation) {
    assetSources = proAssetSources({ status:'complete', content:'', issues:[], title:creation.title, assets:creation.assets }, await loadProProjectAssets(c, owner, scope))
    for (const source of Object.values(assetSources)) {
      if (reuseSnapshot?.[source.sourceId] !== source.imageUrl) throw new Error('复用图片未预览或来源已变化，请刷新资产预览后再导入')
    }
  }
  const packageId = createHash('sha256').update(JSON.stringify(document)+(Object.keys(assetSources).length?JSON.stringify(assetSources):'')+(videoAspect?JSON.stringify({videoAspect}):'')+(msx ? ':msx' : '')).digest('hex')
  const existing = current.graph.nodes.filter(n => n.data.productionPackageId === packageId)
  if (existing.length) return { packageId, graph: current.graph, guide: productionManifestGuide(current.graph.nodes), nodeIds: existing.map(n => n.id), createdNodeIds: [], createdEdgeIds: [], alreadyImported: true, normalization: parsed.changes }
  const right = current.graph.nodes.reduce((x, n) => { const p = n.position; return p && typeof p === 'object' && 'x' in p && typeof p.x === 'number' ? Math.max(x, p.x + (typeof n.data.nodeWidth === 'number' ? n.data.nodeWidth : 622)) : x }, -740) + 740
  const projected = projectProductionDocument(document, packageId, new Date().toISOString(), { x: right, y: 0 }, assetSources, videoAspect)
  if (creation) {
    const media = projected.nodes.filter(node => node.data.kind !== 'text')
    for (const node of media) {
      const assetIndex = projected.manifest.assetNodeIds.indexOf(node.id)
      const original = assetIndex >= 0 ? creation.assets[assetIndex] : creation.shots[projected.manifest.shotNodeIds.indexOf(node.id)]
      node.data.productionOriginalPrompt = original.prompt
      if ('visualStyle' in document) node.data.productionStyleSnapshot = document.visualStyle
      if (msx) {
        node.data.productionSettingsManual = true
        if (assetIndex >= 0) {
          const asset = document.assets[assetIndex]
          node.data.prompt = formatMsxAssetImagePrompt(asset.prompt, asset.aspect)
        }
      }
    }
  }
  const merge = (value: unknown) => {
    if (!value || typeof value !== 'object' || !('nodes' in value) || !Array.isArray(value.nodes) || !('edges' in value) || !Array.isArray(value.edges)) throw new Error('当前画布图结构无效')
    if (value.nodes.some((n: unknown) => n && typeof n === 'object' && 'data' in n && n.data && typeof n.data === 'object' && 'productionPackageId' in n.data && n.data.productionPackageId === packageId)) return value
    return { ...value, nodes: [...value.nodes, ...projected.nodes], edges: [...value.edges, ...projected.edges] }
  }
  if (scope.chapterId) await mutateChapterCanvasGraph({ c, userId: owner, chapterId: scope.chapterId, mutate: merge, broadcastNodeIds: projected.nodes.map(n => n.id) })
  else {
    const host = readFlowOwnerMeta(current.graph)
    await upsertUserFlow(c, owner, { id: current.row.id, name: current.row.name, projectId: scope.projectId, ...(host.ownerType ? { ownerType: host.ownerType, ownerId: host.ownerId } : {}), data: merge(current.graph), expectedRevision: current.row.canvas_revision ?? 0, source: 'agent' })
  }
  const latest = await loadNovelGraph(c, owner, scope)
  return { packageId, graph: latest.graph, guide: productionManifestGuide(latest.graph.nodes), nodeIds: projected.nodes.map(n => n.id), createdNodeIds: projected.nodes.map(n => n.id), createdEdgeIds: projected.edges.map(e => e.id), alreadyImported: false, normalization: parsed.changes, canvasRevision: latest.row.canvas_revision }
}
