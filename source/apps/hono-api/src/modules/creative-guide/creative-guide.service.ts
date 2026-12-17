import { createHash, randomUUID } from 'node:crypto';
import { mkdir, readFile, rename, writeFile, unlink } from 'node:fs/promises';
import path from 'node:path';
import { z } from 'zod';
import type { CreativeGuide, CreativeGuideScope } from '../../../../../packages/schemas/creative-guide';
import type { AppContext } from '../../types';
import { AppError } from '../../middleware/error';
import { getFlowForOwner } from '../flow/flow.repo';
import { loadChapterCanvasAsFlowRow } from '../task/agents-tool-bridge.chapter-canvas-write';
import { resolveProjectDataRepoRoot } from '../asset/project-data-root';
import { parseGuideAgentArgs, GuideConfirmSchema, activateGuideBatch, addGuideBatch, changeGuide, confirmGuide, startGuide, type GuideNode } from './creative-guide.domain';

const locks=new Map<string,Promise<unknown>>();
function guidePath(ownerId:string,scope:CreativeGuideScope):string {
  const key=createHash('sha256').update(JSON.stringify([ownerId,scope.projectId,scope.chapterId??scope.flowId])).digest('hex');
  return path.join(resolveProjectDataRepoRoot(),'.data','creative-guides',key+'.json');
}
async function graph(c:AppContext,ownerId:string,scope:CreativeGuideScope):Promise<GuideNode[]> {
  const row=scope.chapterId?await loadChapterCanvasAsFlowRow(c,ownerId,scope.chapterId,scope.projectId):await getFlowForOwner(c.env.DB,scope.flowId,ownerId);
  if(!row||row.project_id!==scope.projectId)throw new AppError('当前画布不可访问',{status:404,code:'creative_guide_scope_not_found'});
  const data:unknown=JSON.parse(row.data);if(!data||typeof data!=='object'||!('nodes'in data)||!Array.isArray(data.nodes))throw new Error('Invalid persisted canvas graph');
  return data.nodes.map((n:unknown)=>{if(!n||typeof n!=='object'||!('id'in n)||typeof n.id!=='string'||!('data'in n)||!n.data||typeof n.data!=='object'||Array.isArray(n.data))throw new Error('Invalid canvas node');return{id:n.id,data:n.data as Record<string,unknown>};});
}
async function read(file:string):Promise<CreativeGuide|null> {
  try{const g:unknown=JSON.parse(await readFile(file,'utf8'));if(!g||typeof g!=='object'||!('version'in g)||g.version!==1||!('stages'in g)||!Array.isArray(g.stages))throw new Error('Invalid creative guide record');return g as CreativeGuide;}
  catch(error){if(error&&typeof error==='object'&&'code'in error&&error.code==='ENOENT')return null;throw error;}
}
async function write(file:string,value:CreativeGuide):Promise<void>{
  await mkdir(path.dirname(file),{recursive:true});const temp=file+'.'+randomUUID()+'.tmp';
  try{await writeFile(temp,JSON.stringify(value),{flag:'wx',mode:0o600});await rename(temp,file);}finally{await unlink(temp).catch(error=>{if(error.code!=='ENOENT')throw error;});}
}
async function serialized<T>(key:string,action:()=>Promise<T>):Promise<T>{
  const prior=locks.get(key)??Promise.resolve(),next=prior.catch(()=>{}).then(action);locks.set(key,next);
  try{return await next;}finally{if(locks.get(key)===next)locks.delete(key);}
}
export async function getCreativeGuide(c:AppContext,ownerId:string,scope:CreativeGuideScope):Promise<CreativeGuide|null>{await graph(c,ownerId,scope);return read(guidePath(ownerId,scope));}
export async function updateCreativeGuide(c:AppContext,ownerId:string,scope:CreativeGuideScope,input:unknown):Promise<CreativeGuide|null>{
  const args=parseGuideAgentArgs(input);if(args.operation==='get')return getCreativeGuide(c,ownerId,scope);
  const file=guidePath(ownerId,scope);return serialized(file,async()=>{
    const nodes=await graph(c,ownerId,scope),current=await read(file);
    if(args.operation==='start'&&current)throw new AppError('已有创作步骤，请读取后继续或修改，不要另建流程',{status:409,code:'creative_guide_exists'});
    if(args.operation!=='start'&&!current)throw new AppError('尚未建立创作步骤',{status:409,code:'creative_guide_missing'});
    const next=args.operation==='start'?startGuide(args,nodes):args.operation==='add_batch'?addGuideBatch(current!,args,nodes):args.operation==='activate_batch'?activateGuideBatch(current!,args):changeGuide(current!,args,nodes);await write(file,next);return next;
  });
}
export async function confirmCreativeGuide(c:AppContext,ownerId:string,scope:CreativeGuideScope,input:unknown):Promise<CreativeGuide>{
  const args=GuideConfirmSchema.parse(input),file=guidePath(ownerId,scope);return serialized(file,async()=>{
    const nodes=await graph(c,ownerId,scope),current=await read(file);if(!current)throw new AppError('创作流程不存在',{status:404,code:'creative_guide_missing'});
    const next=confirmGuide(current,args,nodes);await write(file,next);return next;
  });
}

export async function activateCreativeGuideBatch(c:AppContext,ownerId:string,scope:CreativeGuideScope,input:unknown):Promise<CreativeGuide>{
  const args=z.object({batchId:z.string().trim().min(1).max(160),expectedRevision:z.number().int().nonnegative()}).strict().parse(input);
  const file=guidePath(ownerId,scope);return serialized(file,async()=>{
    const current=await read(file);if(!current)throw new AppError('创作流程不存在',{status:404,code:'creative_guide_missing'});
    const next=activateGuideBatch(current,{operation:'activate_batch',expectedRevision:args.expectedRevision,batchId:args.batchId});await write(file,next);return next;
  });
}
/** Scope-checked local commit shared by compact authors; no model or human confirmation. */
export async function commitAuthoredGuide(c:AppContext,ownerId:string,scope:CreativeGuideScope,update:(current:CreativeGuide|null,nodes:GuideNode[])=>CreativeGuide):Promise<CreativeGuide>{
 const file=guidePath(ownerId,scope);return serialized(file,async()=>{const nodes=await graph(c,ownerId,scope),next=update(await read(file),nodes);await write(file,next);return next;});
}
