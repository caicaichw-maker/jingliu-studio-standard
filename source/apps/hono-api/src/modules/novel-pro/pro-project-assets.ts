import type { AppContext } from '../../types'
import type { ProAssets, ProProjectAsset, ProScope } from '../../../../../packages/schemas/novel-pro'
import { listFlowsByOwner } from '../flow/flow.repo'
import { listChaptersByProjectForOwner } from '../chapter/chapter.repo'
import { loadNovelGraph } from '../creative-guide/novel-authoring.graph'
import type { ProductionAssetSource } from '../../../../../packages/schemas/production-import'

const text = (value: unknown) => typeof value === 'string' ? value : ''
/** Only authenticated project canvases and real selected images; titles never decide identity. */
export async function loadProProjectAssets(c: AppContext, owner: string, scope: ProScope): Promise<ProProjectAsset[]> {
  await loadNovelGraph(c, owner, scope)
  const [flows, chapters] = await Promise.all([
    listFlowsByOwner(c.env.DB, owner, scope.projectId),
    listChaptersByProjectForOwner({ db:c.env.DB, ownerId:owner, projectId:scope.projectId }),
  ])
  const canvases: {scope:ProScope;name:string}[] = [...flows.map(row=>({scope:{projectId:scope.projectId,flowId:row.id},name:row.name})), ...chapters.map(row=>({scope:{projectId:scope.projectId,flowId:row.id,chapterId:row.id},name:row.title}))]
  const graphs = await Promise.all(canvases.map(async canvas=>({...canvas,...await loadNovelGraph(c,owner,canvas.scope)})))
  return graphs.flatMap(source => source.graph.nodes.flatMap(node => {
    const data=node.data, role=data.novelAssetRole ?? data.replicaAssetRole ?? data.referenceType
    if (data.kind!=='image' && data.kind!=='imageEdit' || role!=='character' && role!=='pet' && role!=='scene' && role!=='prop') return []
    const results=Array.isArray(data.imageResults)?data.imageResults:[], index=typeof data.imagePrimaryIndex==='number' && Number.isInteger(data.imagePrimaryIndex) && data.imagePrimaryIndex>=0 && data.imagePrimaryIndex<results.length?data.imagePrimaryIndex:0
    const selected=results[index], imageUrl=text(selected && typeof selected==='object' && 'url' in selected?selected.url:undefined)||text(data.imageUrl)
    if (!imageUrl) return []
    return [{sourceId:JSON.stringify([source.scope.chapterId?'chapter':'flow',source.scope.flowId,node.id]),scope:source.scope,nodeId:node.id,canvasName:source.name,name:text(data.label),role,aspect:text(data.aspect),prompt:text(data.prompt),voice:text(data.voice),stateVersion:text(data.stateVersion),imageUrl}]
  }))
}

export function proAssetSources(plan: ProAssets, catalog: readonly ProProjectAsset[]): Record<string,ProductionAssetSource> {
  const result: Record<string,ProductionAssetSource>={}
  for (const asset of plan.assets) {
    if (!asset.reuse) continue
    const source=catalog.find(item=>item.sourceId===asset.reuse!.sourceId)
    if (!source) throw new Error(`资产“${asset.name}”的项目复用来源已不可用，请重新检查资产`)
    if (source.role!==asset.role) throw new Error(`资产“${asset.name}”与复用来源的类别不一致`)
    result[asset.id]={...source,mode:asset.reuse.mode}
  }
  return result
}
