import {createHash,randomUUID} from 'node:crypto';
import {readFile,mkdir,writeFile} from 'node:fs/promises';
import path from 'node:path';
import type {AppContext} from '../../types';
import {AppError} from '../../middleware/error';
import {localModelRegistry} from '../local-models/local-models.service';
import {chatWithConnection} from '../../../../../packages/local-models/src/connection.mjs';
import {findLocalAssetFile,resolveLocalAssetStorageConfig} from '../asset/local-asset-storage';
import {resolveProjectDataRepoRoot} from '../asset/project-data-root';
import {prepareCreativeVideoEvidence,type CreativeMediaPart} from './creative-video-evidence';

export function requireCreativeAnalysisModel(value:string|undefined):string {
 if(!value?.startsWith('local:'))throw new AppError('请先选择自己的对话模型；素材理解使用本轮明确选择的同一模型',{status:400,code:'creative_analysis_model_required'});return value;
}
/** Only already authorized canvas/asset references reach this reader. Never resolve arbitrary local paths. */
export async function readLocalCreativeMedia(url:string,kind:'image'|'video',publicBaseUrl:string|undefined=process.env.LOCAL_ASSET_PUBLIC_BASE_URL):Promise<{dataUrl:string;contentHash:string}> {
 if(!publicBaseUrl)throw new AppError('本机素材公开地址尚未配置，请检查桌面服务配置',{status:503,code:'creative_analysis_storage_unconfigured'});
 const u=new URL(url),base=new URL(publicBaseUrl),prefix=base.pathname.replace(/\/+$/,'')+'/',storage=resolveLocalAssetStorageConfig();
 const loopback=(hostname:string):boolean=>['localhost','127.0.0.1'].includes(hostname);
 const sameOrigin=u.protocol===base.protocol&&u.port===base.port&&loopback(u.hostname)&&loopback(base.hostname);
 if(!storage||!['http:','https:'].includes(base.protocol)||base.username||base.password||base.search||base.hash||base.pathname.replace(/\/+$/,'')!=='/assets/local')throw new AppError('本机素材公开地址配置无效，请检查桌面服务配置',{status:503,code:'creative_analysis_storage_unconfigured'});
 if(!sameOrigin||u.username||u.password||!u.pathname.startsWith(prefix))throw new AppError('请先将原片或资料图导入当前miimTV本机素材库',{status:400,code:'creative_analysis_import_required'});
 const file=await findLocalAssetFile(storage,decodeURIComponent(u.pathname.slice(prefix.length))),bytes=await readFile(file);
 if(!bytes.length||bytes.length>30*1024*1024)throw new AppError('素材必须为1字节至30MB',{status:400,code:'creative_analysis_media_size_invalid'});
 const ext=path.extname(file).toLowerCase(),types:Record<string,string>={'.mp4':'video/mp4','.webm':'video/webm','.mov':'video/quicktime','.png':'image/png','.jpg':'image/jpeg','.jpeg':'image/jpeg','.webp':'image/webp'};
 const mime=types[ext];if(!mime?.startsWith(kind+'/'))throw new AppError('素材格式与理解类型不匹配',{status:400,code:'creative_analysis_media_type_invalid'});
 return {dataUrl:`data:${mime};base64,${bytes.toString('base64')}`,contentHash:createHash('sha256').update(bytes).digest('hex')};
}
export type CreativeAnalysisReceipt={text:string;taskId:string;model:string;modelKey:string;analyzedAt:string;usage:unknown};
type CreativeAnalysisIdentity={ownerId:string;modelKey:string;kind:'image'|'video';contentHash:string;prompt:string};
function analysisCache(input:CreativeAnalysisIdentity):{dir:string;file:string;key:string} {
 const key=createHash('sha256').update(JSON.stringify(['timed-frames-cuts-audio-v2',input.ownerId,input.modelKey,input.kind,input.contentHash,input.prompt])).digest('hex');
 const dir=path.join(resolveProjectDataRepoRoot(),'.data','creative-media-evidence');return {key,dir,file:path.join(dir,key+'.json')};
}
/** Records a real provider receipt; used by the normal request path and explicit diagnostic replay. */
export async function cacheCreativeAnalysisResponse(input:CreativeAnalysisIdentity&{requestedModel:string;body:unknown}):Promise<CreativeAnalysisReceipt> {
 const parsed=input.body as {id?:string;model?:string;choices?:{finish_reason?:unknown;message?:{content?:unknown;reasoning_content?:unknown}}[];usage?:unknown}|null;
 const choice=Array.isArray(parsed?.choices)?parsed.choices[0]:undefined,text=choice?.message?.content;
 const {key,dir,file}=analysisCache(input);
 if(typeof text!=='string'||!text.trim()){
  const diagnostic={modelKey:input.modelKey,contentHash:input.contentHash,kind:input.kind,providerRequestId:parsed?.id??null,providerModel:parsed?.model??null,
   finishReason:choice?.finish_reason??null,responseKeys:input.body&&typeof input.body==='object'?Object.keys(input.body):[],
   messageKeys:choice?.message?Object.keys(choice.message):[],contentType:typeof text,contentLength:typeof text==='string'?text.length:0,
   reasoningLength:typeof choice?.message?.reasoning_content==='string'?choice.message.reasoning_content.length:0,usage:parsed?.usage??null,at:new Date().toISOString()};
  await mkdir(dir,{recursive:true});await writeFile(path.join(dir,key+'.failure.'+randomUUID()+'.json'),JSON.stringify(diagnostic),{flag:'wx',mode:0o600});
  console.error('[creative-media-analysis] empty provider receipt',diagnostic);
  throw new AppError(choice?.finish_reason==='length'?'素材理解输出达到上限但没有返回正文，本次未产生有效拆解':'素材理解接口返回空正文，本次未产生有效拆解；可稍后明确重试',{status:502,code:'creative_analysis_empty',details:diagnostic});
 }
 const receipt={text,taskId:parsed?.id||randomUUID(),model:parsed?.model||input.requestedModel,modelKey:input.modelKey,analyzedAt:new Date().toISOString(),usage:parsed?.usage??null};
 await mkdir(dir,{recursive:true});await writeFile(file,JSON.stringify(receipt),{flag:'wx',mode:0o600});return receipt;
}
const pending=new Map<string,Promise<CreativeAnalysisReceipt>>();
export async function analyzeCreativeMedia(input:{c:AppContext;ownerId:string;modelKey:string;kind:'image'|'video';dataUrl:string;contentHash:string;prompt:string}):Promise<CreativeAnalysisReceipt> {
 const modelKey=requireCreativeAnalysisModel(input.modelKey),profile=await localModelRegistry(input.c).resolve(input.ownerId,modelKey);
 if(profile.protocol!=='chat'||profile.kind!=='text')throw new AppError('当前素材理解需要支持多模态的Chat连接，请明确选择对应对话模型',{status:400,code:'creative_analysis_protocol_unsupported'});
 const {key,file}=analysisCache(input);
 try{return JSON.parse(await readFile(file,'utf8')) as CreativeAnalysisReceipt;}catch(e){if(!e||typeof e!=='object'||!('code'in e)||e.code!=='ENOENT')throw e;}
 const existing=pending.get(key);if(existing)return existing;
 const work=(async()=>{
  const parts:CreativeMediaPart[]=input.kind==='video'?await prepareCreativeVideoEvidence(input.dataUrl):[{type:'image_url',image_url:{url:input.dataUrl}}];
  const r=await chatWithConnection(profile,{stream:false,max_tokens:8192,messages:[{role:'system',content:'依据实际提供的多模态素材客观分析。区分直接可见、真实音轨可听、推断和未知，不编造。不能从文件名推断内容。若无法读取所附媒体，明确说明无法读取，不代写想象内容。'},{role:'user',content:[{type:'text',text:input.prompt},...parts]}]});
  return cacheCreativeAnalysisResponse({...input,requestedModel:profile.model,body:await r.json()});
 })();pending.set(key,work);try{return await work;}finally{if(pending.get(key)===work)pending.delete(key);}
}
