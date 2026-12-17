import type {AppContext} from '../../types';
import {buildInternalApiKey} from '../apiKey/internal-api-key';
import {AppError} from '../../middleware/error';
import {localModelRegistry} from '../local-models/local-models.service';
import type {CreativeMediaPart} from './creative-video-evidence';
import {consumeSse} from '../../../../../packages/local-models/src/sse.mjs';
export async function authorCompactCanvas(c:AppContext,input:{ownerId:string;skillKey:string;modelKey:string;facts:Record<string,unknown>;media:CreativeMediaPart[];outputSchema:Record<string,unknown>;reasoningEffort?:string;maxCalls?:number;onText?:(delta:string)=>Promise<void>}):Promise<{artifact:unknown;diagnostics:Record<string,unknown>}>{
 const preference=await c.env.DB.agent_capability_preferences.findFirst({where:{user_id:input.ownerId,capability_kind:'skill',capability_id:input.skillKey,enabled:0},select:{capability_id:true}});
 if(preference)throw new AppError('该制作技能已停用，请先在 Agent 配置中启用',{status:409,code:'creative_skill_disabled'});
 const profile=await localModelRegistry(c).resolve(input.ownerId,input.modelKey);
 if(!['chat','responses'].includes(profile.protocol)||profile.kind!=='text')throw new AppError('制作需要支持 Chat 或 Responses 协议的文字模型',{status:400,code:'compact_model_unsupported'});
 const apiKey=buildInternalApiKey({internalWorkerToken:String(c.env.INTERNAL_WORKER_TOKEN||''),userId:input.ownerId});
 const bridge=String(c.env.AGENTS_BRIDGE_BASE_URL||'').replace(/\/+$/,''),token=String(c.env.AGENTS_BRIDGE_TOKEN||''),base=String(c.env.TAPCANVAS_API_INTERNAL_BASE||'').replace(/\/+$/,'');
 if(!apiKey||!bridge||!token||!base)throw new AppError('本机Agent连接配置不完整',{status:503,code:'compact_bridge_config_missing'});
 let response:Response;
 const options=profile.meta&&typeof profile.meta==='object'&&'textOptions'in profile.meta&&profile.meta.textOptions&&typeof profile.meta.textOptions==='object'?profile.meta.textOptions as Record<string,unknown>:{};
 try{response=await fetch(bridge+'/skills/author',{method:'POST',headers:{Authorization:`Bearer ${token}`,'Content-Type':'application/json',...(input.onText?{Accept:'text/event-stream'}:{})},signal:AbortSignal.timeout(Math.min(profile.timeoutMs+10000,3610000)),body:JSON.stringify({ownerId:input.ownerId,skillKey:input.skillKey,model:input.modelKey,apiStyle:profile.protocol,apiBaseUrl:base+'/agents/llm/v1',apiKey,facts:input.facts,media:input.media,outputSchema:input.outputSchema,...(options.structuredOutput?{structuredOutput:options.structuredOutput}:{}),...(typeof options.maxOutputTokens==='number'?{maxOutputTokens:options.maxOutputTokens}:{}),...(input.maxCalls?{maxCalls:input.maxCalls}:{}),...(input.reasoningEffort?{reasoningEffort:input.reasoningEffort}:{})})});}
 catch(error){const timedOut=error instanceof Error&&['TimeoutError','AbortError'].includes(error.name);throw new AppError(timedOut?'模型接口等待超过所选连接时限，已停止等待，未自动重复调用':'模型接口连接失败，未自动重复调用',{status:timedOut?504:502,code:timedOut?'compact_author_timeout':'compact_author_transport_failed'});}
 let body:unknown;
 if(input.onText&&response.headers.get('content-type')?.includes('text/event-stream')){
  let completed=false;
  await consumeSse(response,async frame=>{const value:unknown=JSON.parse(frame.data);if(!value||typeof value!=='object')throw new AppError('作者流式响应格式错误',{status:502});
   if(frame.event==='author_delta'&&'delta'in value&&typeof value.delta==='string')await input.onText!(value.delta);
   else if(frame.event==='author_result'){body=value;completed=true;}
   else if(frame.event==='author_error')throw new AppError('message'in value?String(value.message):'创作作者请求失败',{status:'status'in value&&value.status===504?504:502,code:'code'in value?String(value.code):'compact_author_failed'});
  });
  if(!completed)throw new AppError('作者流式连接提前结束，已收到的正文已保留；没有重新提交请求',{status:502,code:'compact_author_stream_incomplete'});
 }else body=await response.json();
 if(!response.ok||!body||typeof body!=='object'||!('artifact'in body))throw new AppError(body&&typeof body==='object'&&'message'in body?String(body.message):'创作作者未返回有效方案',{status:response.status===504?504:502,code:body&&typeof body==='object'&&'code'in body?String(body.code):'compact_author_failed'});
 return {artifact:body.artifact,diagnostics:'diagnostics'in body&&body.diagnostics&&typeof body.diagnostics==='object'?body.diagnostics as Record<string,unknown>:{}};
}
