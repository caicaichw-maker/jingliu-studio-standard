import type { AppContext } from '../../types'
import type { ProScope } from '../../../../../packages/schemas/novel-pro'
import { NovelEpisodeContextSchema } from '../../../../../packages/schemas/novel-episode'
import { listChaptersByProjectForOwner } from '../chapter/chapter.repo'
import { listFlowsByOwner } from '../flow/flow.repo'
import { loadNovelGraph } from '../creative-guide/novel-authoring.graph'

/** Prior confirmed text remains usable even when its planned reference images do not exist yet. */
export async function loadProContinuity(c: AppContext, owner: string, scope: ProScope) {
  const current=await loadNovelGraph(c,owner,scope)
  const settings=current.graph.nodes.filter(node=>node.data.novelEpisodeContext!==undefined)
  if(settings.length>1)throw new Error('本集有多个承接设置，请保留一个明确来源')
  let previous: ProScope[]=[],handoffNote=''
  if(settings.length){
    const setting=NovelEpisodeContextSchema.parse(settings[0].data.novelEpisodeContext)
    handoffNote=setting.handoffNote
    if(setting.previousCanvas){
      const ref=setting.previousCanvas
      if(ref.projectId!==scope.projectId)throw new Error('跨集承接来源不属于当前项目')
      if(ref.canvasId===(scope.chapterId||scope.flowId))throw new Error('本集不能以自身作为前集来源')
      previous=[{projectId:scope.projectId,flowId:ref.canvasId,...(ref.kind==='chapter'?{chapterId:ref.canvasId}:{})}]
    }
  }else if(scope.chapterId){
    const chapters=await listChaptersByProjectForOwner({db:c.env.DB,ownerId:owner,projectId:scope.projectId})
    const index=chapters.findIndex(row=>row.id===scope.chapterId)
    if(index<0)throw new Error('当前章节不在项目列表中')
    if(index>0)previous=[{projectId:scope.projectId,flowId:chapters[index-1].id,chapterId:chapters[index-1].id}]
    else previous=(await listFlowsByOwner(c.env.DB,owner,scope.projectId)).map(row=>({projectId:scope.projectId,flowId:row.id}))
  }else previous=[scope]
  const previousCanvases=await Promise.all(previous.map(async sourceScope=>{
    const {row,graph}=await loadNovelGraph(c,owner,sourceScope)
    const scripts=graph.nodes.filter(node=>node.data.kind==='text'&&node.data.workbenchSource===true&&node.data.status==='success'&&typeof node.data.productionPackageId==='string'&&typeof node.data.content==='string')
    const packages=new Set(scripts.map(node=>node.data.productionPackageId))
    return {scope:sourceScope,name:row.name,confirmedScripts:scripts.map(node=>({nodeId:node.id,text:node.data.content})),
      assetPlans:graph.nodes.filter(node=>(node.data.kind==='image'||node.data.kind==='imageEdit')&&packages.has(node.data.productionPackageId)).map(node=>({
        nodeId:node.id,name:node.data.label,role:node.data.novelAssetRole??node.data.replicaAssetRole??node.data.referenceType,
        prompt:node.data.prompt,voice:node.data.voice,stateVersion:node.data.stateVersion,
        hasImage:!!node.data.imageUrl||Array.isArray(node.data.imageResults)&&node.data.imageResults.some(result=>result&&typeof result==='object'&&'url'in result&&typeof result.url==='string'&&!!result.url),
      })),
    }
  }))
  return {handoffNote,previousCanvases:previousCanvases.filter(canvas=>canvas.confirmedScripts.length)}
}
