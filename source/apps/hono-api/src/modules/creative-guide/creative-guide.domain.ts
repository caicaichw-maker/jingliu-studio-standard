import { createHash, randomUUID } from 'node:crypto';
import { z } from 'zod';
import type { CreativeGuide, CreativeGuideStage } from '../../../../../packages/schemas/creative-guide';
import { AppError } from '../../middleware/error';
import { RETIRED_CREATIVE_SKILLS } from '../../../../../packages/schemas/creative-guide';

const id = z.string().trim().min(1).max(160);
const ids = z.array(id).max(200).refine(v => new Set(v).size === v.length, 'IDs must be unique');
const plannedStage = z.object({id,title:z.string().trim().min(1).max(100),purpose:z.string().trim().min(1).max(1500),completion:z.enum(['review','media'])}).strict();
const chapterRange = z.object({from:id,to:id,fromTitle:z.string().trim().min(1).max(200),toTitle:z.string().trim().min(1).max(200)}).strict();
export const GuideAgentArgsSchema = z.discriminatedUnion('operation', [
  z.object({operation:z.literal('get')}).strict(),
  z.object({operation:z.literal('start'),title:z.string().trim().min(1).max(200),mode:z.enum(['stepwise','build_all']),sourceNodeIds:ids,skillIds:ids,
    brief:z.string().max(8000).optional(),
    chapterRange:chapterRange.optional(),
    stages:z.array(plannedStage).min(1).max(20)}).strict(),
  z.object({operation:z.literal('publish'),expectedRevision:z.number().int().nonnegative(),stageId:id,summary:z.string().trim().min(1).max(16000),nodeIds:ids}).strict(),
  z.object({operation:z.literal('revise'),expectedRevision:z.number().int().nonnegative(),stageId:id}).strict(),
  // 视频复刻串行批次：追加一个排队批次，或把队首批次激活。
  z.object({operation:z.literal('add_batch'),expectedRevision:z.number().int().nonnegative(),title:z.string().trim().min(1).max(200),
    sourceNodeIds:z.array(id).min(1).max(100),brief:z.string().max(8000).optional(),stages:z.array(plannedStage).min(1).max(20)}).strict(),
  z.object({operation:z.literal('activate_batch'),expectedRevision:z.number().int().nonnegative(),batchId:id}).strict(),
]);
export const GuideConfirmSchema=z.object({guideId:id,expectedRevision:z.number().int().nonnegative(),stageId:id,contentHash:z.string().length(64)}).strict();
export type GuideAgentArgs=z.infer<typeof GuideAgentArgsSchema>;
export function parseGuideAgentArgs(input:unknown):GuideAgentArgs {
 const parsed=GuideAgentArgsSchema.safeParse(input);
 if(!parsed.success)throw new AppError('创作步骤参数不符合接口合同，请按 issues 修正后重试',{status:400,code:'creative_guide_args_invalid',details:{issues:parsed.error.issues}});
 return parsed.data;
}
export type GuideNode={id:string;data:Record<string,unknown>};
function fail(message:string,code='creative_guide_conflict'):never {throw new AppError(message,{status:409,code});}
function stageAt(g:CreativeGuide,id:string):number {const i=g.stages.findIndex(s=>s.id===id);if(i<0)fail('创作步骤不存在');return i;}
function revision(g:CreativeGuide,expected:number):void {if(g.revision!==expected)fail('步骤已更新，请查看最新版本后再操作','creative_guide_stale');}
function canonical(v:unknown):unknown {if(Array.isArray(v))return v.map(canonical);if(v&&typeof v==='object')return Object.fromEntries(Object.entries(v).sort(([a],[b])=>a.localeCompare(b)).map(([k,x])=>[k,canonical(x)]));return v;}
export function guideContentHash(stage:Pick<CreativeGuideStage,'summary'|'nodeIds'>,nodes:readonly GuideNode[]):string {
  const byId=new Map(nodes.map(n=>[n.id,n]));
  const snapshots=stage.nodeIds.map(nodeId=>{const n=byId.get(nodeId);if(!n)fail('本步引用的节点已删除，请先修改本步','creative_guide_node_missing');
    // Media results may arrive through manual generation without changing the reviewed instructions.
    const {kind,label,prompt,content,negativePrompt,referenceImageNodeIds,referenceAssetIds,referenceAssetBindings,aspect,ratio,duration,videoSize,replicaAssetRole,replicaAssetSubject,replicaReferenceDescription,referenceImageMode,excludedReferenceImageNodeIds}=n.data;
    return {id:n.id,kind,label,prompt,content,negativePrompt,referenceImageNodeIds,referenceAssetIds,referenceAssetBindings,aspect,ratio,duration,videoSize,replicaAssetRole,replicaAssetSubject,replicaReferenceDescription,referenceImageMode,excludedReferenceImageNodeIds,novelScriptArtifact:n.data.novelScriptArtifact,novelTarget:n.data.novelTarget,novelAdaptationMode:n.data.novelAdaptationMode};});
  return createHash('sha256').update(JSON.stringify(canonical({summary:stage.summary,nodes:snapshots}))).digest('hex');
}
export function guideSourceHash(nodeIds:readonly string[],nodes:readonly GuideNode[]):string {
 const authored=guideContentHash({summary:'',nodeIds:[...nodeIds]},nodes);
 const media=nodeIds.map(id=>{const d=nodes.find(n=>n.id===id)!.data;return {id,assetId:d.assetId,imageUrl:d.imageUrl,videoUrl:d.videoUrl,audioUrl:d.audioUrl,imageResults:d.imageResults,videoResults:d.videoResults,audioResults:d.audioResults,imagePrimaryIndex:d.imagePrimaryIndex,videoPrimaryIndex:d.videoPrimaryIndex};});
 if(media.every(d=>Object.entries(d).every(([key,value])=>key==='id'||value===undefined)))return authored;
 return createHash('sha256').update(JSON.stringify(canonical({authored,media}))).digest('hex');
}
export function startGuide(args:Extract<GuideAgentArgs,{operation:'start'}>,nodes:readonly GuideNode[]):CreativeGuide {
  if(args.skillIds.some(key=>RETIRED_CREATIVE_SKILLS.includes(key)))fail('旧版三套创作Skill已移除，请选择新的小说Skill','creative_guide_skill_retired');
  const stages=args.stages;
  if(!stages?.length)fail('请提供创作步骤或选择创作主链','creative_guide_stages_required');
  if(new Set(stages.map(s=>s.id)).size!==stages.length)fail('步骤ID重复');
  if(args.sourceNodeIds.some(id=>!nodes.some(n=>n.id===id)))fail('来源节点不存在');
  // 视频复刻走串行批次；其他主链保持原样（无 batches 字段）。
  const replica=args.skillIds.includes('mingstudio-video-replica');
  const batchId=replica?`b1-${randomUUID().slice(0,6)}`:null;
  return {version:1,id:randomUUID(),revision:0,title:args.title,mode:args.mode,sourceNodeIds:args.sourceNodeIds,sourceHash:guideSourceHash(args.sourceNodeIds,nodes),
    skillIds:[...new Set(args.skillIds)],
    ...(args.brief!==undefined?{brief:args.brief}:{}),
    ...(args.chapterRange?{chapterRange:args.chapterRange}:{}),
    stages:stages.map(s=>({...s,status:'pending',summary:'',nodeIds:[],contentHash:null,...(batchId?{batchId}:{})})),
    ...(batchId?{batches:[{id:batchId,title:args.title,sourceNodeId:args.sourceNodeIds[0]??null,materialNodeIds:args.sourceNodeIds.slice(1),status:'active' as const}],activeBatchId:batchId}:{}),
    activeStageId:stages[0]!.id,updatedAt:new Date().toISOString()};
}
export function changeGuide(current:CreativeGuide,args:Extract<GuideAgentArgs,{operation:'publish'|'revise'}>,nodes:readonly GuideNode[]):CreativeGuide {
  revision(current,args.expectedRevision);const g=structuredClone(current),index=stageAt(g,args.stageId),stage=g.stages[index];
  const batch=stageBatch(g,stage);
  if(batch&&batch.status!=='active')fail(batch.status==='done'?'已完成批次只读':'该批次尚未开始','creative_guide_batch_inactive');
  if(args.operation==='revise'){
    if(stage.status==='pending'&&!stage.nodeIds.length&&g.activeStageId!==stage.id)fail('该步骤尚未创作，请先完成当前步骤');
    // Keep all authored nodes/assets. Reopen confirmations instead of deleting downstream work.
    const ordered=batch?batchStages(g,batch.id):g.stages;
    const from=ordered.findIndex(s=>s.id===stage.id);
    for(const s of ordered.slice(from)){s.status='pending';s.contentHash=null;}
    if(batch){g.activeBatchId=batch.id;}
    g.activeStageId=stage.id;
    g.sourceHash=guideSourceHash(g.sourceNodeIds,nodes);
  }else{
    if(batch&&batch.status!=='active')fail('该批次尚未开始','creative_guide_batch_inactive');
    assertUnchanged(g,index,nodes);
    if(g.activeStageId!==stage.id)fail('请先完成并确认当前步骤，不能提前发布后续步骤','creative_guide_confirmation_required');
    const predecessors=batch?batchStages(g,batch.id).filter(s=>g.stages.indexOf(s)<index):g.stages.slice(0,index);
    if(g.mode==='stepwise'&&predecessors.some(s=>s.status!=='confirmed'))fail('前一步尚未确认');
    stage.summary=args.summary;stage.nodeIds=args.nodeIds;stage.contentHash=guideContentHash(stage,nodes);stage.status='review';
    if(g.mode==='build_all'){
      const ordered=batch?batchStages(g,batch.id):g.stages;
      g.activeStageId=ordered[ordered.findIndex(s=>s.id===stage.id)+1]?.id??null;
    }else g.activeStageId=stage.id;
  }
  g.revision++;g.updatedAt=new Date().toISOString();return g;
}
function assertUnchanged(g:CreativeGuide,index:number,nodes:readonly GuideNode[]):void {
  if(guideSourceHash(g.sourceNodeIds,nodes)!==g.sourceHash)fail('创作来源已改变，请先修改并重新确认步骤','creative_guide_source_changed');
  const currentBatch=stageBatch(g,g.stages[index]);
  for(const s of g.stages.slice(0,index).filter(s=>!currentBatch||s.batchId===currentBatch.id))if(s.status==='confirmed'&&guideContentHash(s,nodes)!==s.contentHash)fail('已确认的上游内容被修改，请先重开对应步骤','creative_guide_upstream_changed');
}
function stageBatch(g:CreativeGuide,stage:CreativeGuideStage){
  if(!g.batches?.length)return null;
  return g.batches.find(b=>b.id===stage.batchId)??g.batches[0]??null;
}
function batchStages(g:CreativeGuide,batchId:string){return g.stages.filter(s=>s.batchId===batchId);}
export function addGuideBatch(current:CreativeGuide,args:Extract<GuideAgentArgs,{operation:'add_batch'}>,nodes:readonly GuideNode[]):CreativeGuide {
  revision(current,args.expectedRevision);
  if(current.skillKey!=='mingstudio-video-replica'&&!current.skillIds.includes('mingstudio-video-replica'))fail('只有视频复刻支持追加批次','creative_guide_batch_unsupported');
  if(args.sourceNodeIds.some(id=>!nodes.some(n=>n.id===id)))fail('来源节点不存在');
  if(new Set(args.stages.map(s=>s.id)).size!==args.stages.length)fail('步骤ID重复');
  const g=structuredClone(current);const batches=g.batches??[];
  const seq=batches.length+1,batchId=`b${seq}-${randomUUID().slice(0,6)}`;
  const hasActive=batches.some(b=>b.status==='active');
  batches.push({id:batchId,title:args.title,sourceNodeId:args.sourceNodeIds[0]??null,materialNodeIds:args.sourceNodeIds.slice(1),brief:args.brief??'',status:hasActive?'queued':'active'});
  g.stages.push(...args.stages.map(s=>({...s,id:`${batchId}-${s.id}`,status:'pending' as const,summary:'',nodeIds:[],contentHash:null,batchId})));
  g.batches=batches;
  g.sourceNodeIds=[...new Set([...g.sourceNodeIds,...args.sourceNodeIds])];
  g.sourceHash=guideSourceHash(g.sourceNodeIds,nodes);
  if(!hasActive){g.activeBatchId=batchId;g.activeStageId=g.stages.find(s=>s.batchId===batchId)?.id??null;}
  g.revision++;g.updatedAt=new Date().toISOString();return g;
}
export function activateGuideBatch(current:CreativeGuide,args:Extract<GuideAgentArgs,{operation:'activate_batch'}>):CreativeGuide {
  revision(current,args.expectedRevision);
  const g=structuredClone(current),batch=g.batches?.find(b=>b.id===args.batchId);
  if(!batch)fail('批次不存在','creative_guide_batch_missing');
  if(batch.status==='done')fail('该批次已完成','creative_guide_batch_done');
  if(batch.status==='active')return g;
  if(g.batches?.some(b=>b.status==='active'))fail('请先完成当前批次','creative_guide_batch_active');
  const firstQueued=g.batches?.find(b=>b.status==='queued');
  if(firstQueued?.id!==batch.id)fail('请按排队顺序开始批次');
  batch.status='active';g.activeBatchId=batch.id;
  g.activeStageId=g.stages.find(s=>s.batchId===batch.id)?.id??null;
  g.revision++;g.updatedAt=new Date().toISOString();return g;
}
function hasMedia(n:GuideNode):boolean {
  const d=n.data;const urls=[d.imageUrl,d.videoUrl,d.audioUrl];
  for(const key of ['imageResults','videoResults','audioResults'])if(Array.isArray(d[key]))for(const r of d[key])if(r&&typeof r==='object'&&'url'in r)urls.push(r.url);
  return urls.some(u=>typeof u==='string'&&/^https?:\/\//.test(u));
}
/** Only the authenticated human-facing route calls this transition. No Agent operation can confirm. */
export function confirmGuide(current:CreativeGuide,args:z.infer<typeof GuideConfirmSchema>,nodes:readonly GuideNode[]):CreativeGuide {
  revision(current,args.expectedRevision);if(current.id!==args.guideId)fail('创作流程已变化');
  const g=structuredClone(current),index=stageAt(g,args.stageId),stage=g.stages[index];
  const batch=stageBatch(g,stage);
  if(batch&&batch.status!=='active')fail('该批次尚未开始或已完成','creative_guide_batch_inactive');
  assertUnchanged(g,index,nodes);
  if(stage.status!=='review'||stage.contentHash!==args.contentHash||guideContentHash(stage,nodes)!==args.contentHash)fail('本步内容已变化，请让Agent更新本步后重新确认','creative_guide_content_changed');
  const predecessors=batch?batchStages(g,batch.id).filter(s=>s.id!==stage.id&&g.stages.indexOf(s)<index):g.stages.slice(0,index);
  if(predecessors.some(s=>s.status!=='confirmed'))fail('请按顺序确认前一步');
  if(stage.completion==='media'&&(!stage.nodeIds.length||stage.nodeIds.some(id=>!hasMedia(nodes.find(n=>n.id===id)!))))fail('本步还有素材尚未手动生成，请完成后再继续','creative_guide_media_required');
  stage.status='confirmed';
  if(batch){
    const ordered=batchStages(g,batch.id),pos=ordered.findIndex(s=>s.id===stage.id);
    if(pos===ordered.length-1){batch.status='done';g.activeBatchId=null;g.activeStageId=null;}
    else if(g.mode==='stepwise')g.activeStageId=ordered[pos+1]?.id??null;
  }else if(g.mode==='stepwise')g.activeStageId=g.stages[index+1]?.id??null;
  g.revision++;g.updatedAt=new Date().toISOString();return g;
}
