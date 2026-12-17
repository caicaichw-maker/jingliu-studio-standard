import type { ProductionDocument } from './production-document'
import type { CreationDocument } from './creation-document'
import { productionColumnPositions, productionMediaSize, type ProductionLayoutItem } from './production-layout'
import { replaceProductionReferenceNames } from './production-reference-names'

export type ImportedNode = { id: string; type: 'taskNode'; position: { x: number; y: number }; data: Record<string, unknown> }
export type ImportedEdge = { id: string; source: string; target: string; sourceHandle: string; targetHandle: string; type: 'default'; data: { executionRole: 'reference_only'; relationKind: 'optional_image_reference' } }
export type ProductionManifest = { version: 1; packageId: string; title: string; origin: ProductionDocument['origin']; sourceNodeIds: string[]; assetNodeIds: string[]; shotNodeIds: string[]; importedAt: string }
export type ProductionAssetSource = { sourceId: string; scope: {projectId:string;flowId:string;chapterId?:string}; nodeId:string; imageUrl:string; mode:'reuse'|'reference' }

/** Pure projection: declared reference IDs become readable names; no generation or layout measurement. */
export function projectProductionDocument(doc: ProductionDocument | (CreationDocument & { visualStyle?: ProductionDocument['visualStyle']; target?: never }), packageId: string, importedAt: string, anchor = { x: 0, y: 0 }, assetSources: Record<string,ProductionAssetSource> = {}, videoAspect?: string): { nodes: ImportedNode[]; edges: ImportedEdge[]; manifest: ProductionManifest } {
  const prefix = `production-${packageId.slice(0, 24)}`, mapped = new Map(doc.assets.map((a, i) => [a.id, `${prefix}-asset-${i}`]))
  const nodes: ImportedNode[] = [], edges: ImportedEdge[] = []
  const map = (ref: string) => mapped.get(ref) ?? ref
  const referenceDescriptions = (ids: string[]) => Object.fromEntries(ids.flatMap(id => {
    const asset=doc.assets.find(item=>item.id===id)
    return asset ? [[map(id),{name:asset.name,usage:''}]] : []
  }))
  const layoutItems: ProductionLayoutItem[] = []
  if (doc.scriptText?.trim()) nodes.push({ id: `${prefix}-script`, type: 'taskNode', position: anchor, data: { kind: 'text', label: `剧本 · ${doc.title}`, content: doc.scriptText, workbenchSource: true, workbenchEntry: doc.origin === 'replica' ? 'replica' : 'novel', productionPackageId: packageId, status: 'success' } })
  if (doc.scriptText?.trim()) layoutItems.push({ id: `${prefix}-script`, column: 'source', width: 350, height: 350 })
  doc.assets.forEach((a, index) => {
    const source = assetSources[a.id]
    const size = productionMediaSize(a.aspect)
    layoutItems.push({ id: map(a.id), column: a.role === 'pet' ? 'character' : a.role, ...size })
    nodes.push({ id: map(a.id), type: 'taskNode', position: anchor, data: {
    kind: 'image', label: a.name, prompt: a.prompt, productionAssetId: a.id, referenceType: a.role === 'pet' ? undefined : a.role, novelAssetRole: a.role, replicaAssetRole: a.role, voice: a.voice, stateVersion: a.stateVersion,
    aspect: a.aspect, referenceImageMode: 'optional', referenceImageNodeIds: a.referenceIds.map(map), novelVisualStyle: doc.visualStyle, styleImages: doc.visualStyle?.referenceImageUrl ? [doc.visualStyle.referenceImageUrl] : [],
    nodeWidth: size.width, nodeHeight: size.height, novelLayoutOrder:index+1, novelScriptNodeId:doc.scriptText?.trim()?`${prefix}-script`:undefined, productionPackageId: packageId, status: source?.mode==='reuse'?'success':'idle',
    ...(source ? {productionAssetSource:source,...(source.mode==='reuse'?{imageUrl:source.imageUrl}:{assetInputs:[{url:source.imageUrl,name:a.name,role:'reference'}]})} : {}),
  } }) })
  const videoSize = productionMediaSize(doc.target?.aspect ?? videoAspect ?? '16:9')
  doc.shots.forEach((s, i) => {
    layoutItems.push({ id: `${prefix}-shot-${i}`, column: 'video', ...videoSize })
    nodes.push({ id: `${prefix}-shot-${i}`, type: 'taskNode', position: anchor, data: {
    kind: 'video', label: s.label, prompt: replaceProductionReferenceNames(s.prompt, doc.assets), ...(doc.target ? {videoModel: doc.target.model, videoSize: doc.target.aspect, aspect: doc.target.aspect} : videoAspect ? {videoSize:videoAspect,aspect:videoAspect} : {}), videoDurationSeconds: s.duration, durationSeconds: s.duration, duration: s.duration,
    ...(doc.target?.resolution ? { videoResolution: doc.target.resolution } : {}), ...(doc.target?.promptFormat ? { videoPromptFormat: doc.target.promptFormat } : {}),
    novelEpisodeId: `${prefix}:${s.episodeId}`, novelEpisodeKey: s.episodeId, novelLayoutOrder:i+1, novelSceneIds: s.sceneIds, novelTarget: doc.target, novelVisualStyle: doc.visualStyle,
    referenceImageNodeIds: s.referenceIds.map(map), upstreamReferenceOrder: s.referenceIds.map(map), referenceImageDescriptions:referenceDescriptions(s.referenceIds), referenceImageMode: 'optional', novelScriptNodeId:doc.scriptText?.trim()?`${prefix}-script`:undefined, productionPackageId: packageId, nodeWidth: videoSize.width, nodeHeight: videoSize.height, status: 'idle',
  } }) })
  if (doc.version === 2) for (const node of nodes) {
    if (node.data.kind === 'text') continue
    node.data.productionSettingsDeferred = true
    node.data.productionDocumentVersion = 2
  }
  const positions = productionColumnPositions(layoutItems, anchor)
  for (const node of nodes) node.position = positions.get(node.id)!
  const sourceNodeIds = nodes.filter(n => n.data.kind === 'text').map(n => n.id), assetNodeIds = doc.assets.map(a => map(a.id)), shotNodeIds = doc.shots.map((_, i) => `${prefix}-shot-${i}`)
  const manifest: ProductionManifest = { version: 1, packageId, title: doc.title, origin: doc.origin, sourceNodeIds, assetNodeIds, shotNodeIds, importedAt }
  for (const kind of ['text','image','video']) { const first=nodes.find(n=>n.data.kind===kind);if(first)first.data.productionManifest=manifest }
  for (const node of nodes) for (const ref of Array.isArray(node.data.referenceImageNodeIds) ? node.data.referenceImageNodeIds as string[] : []) edges.push({ id: `${node.id}-ref-${ref}`, source: ref, target: node.id, sourceHandle: 'out-image', targetHandle: node.data.kind === 'video' ? 'in-any' : 'in-image', type: 'default', data: { executionRole: 'reference_only', relationKind: 'optional_image_reference' } })
  return { nodes, edges, manifest }
}
