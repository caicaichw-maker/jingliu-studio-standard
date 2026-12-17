import { useEffect, useMemo } from 'react'
import { useRFStore } from '../../canvas/store'
import { productionManifestGuide } from '../../../../../packages/schemas/production-guide'
import { create } from 'zustand'
import { z } from 'zod'
import { API_BASE } from '../../api/server'
import type { CreativeGuide, CreativeGuideScope } from '../../../../../packages/schemas/creative-guide'
export type { CreativeGuide, CreativeGuideScope }
const schema=z.object({version:z.literal(1),id:z.string(),revision:z.number().int(),title:z.string(),brief:z.string().optional(),mode:z.enum(['stepwise','build_all']),sourceNodeIds:z.array(z.string()),sourceHash:z.string(),skillIds:z.array(z.string()),skillKey:z.string().optional(),chapterRange:z.object({from:z.string(),to:z.string(),fromTitle:z.string(),toTitle:z.string()}).optional(),stages:z.array(z.object({id:z.string(),title:z.string(),purpose:z.string(),completion:z.enum(['review','media']),status:z.enum(['pending','review','confirmed']),summary:z.string(),nodeIds:z.array(z.string()),contentHash:z.string().nullable(),batchId:z.string().optional()})),batches:z.array(z.object({id:z.string(),title:z.string(),sourceNodeId:z.string().nullable(),materialNodeIds:z.array(z.string()).optional(),brief:z.string().optional(),status:z.enum(['queued','active','done'])})).optional(),activeBatchId:z.string().nullable().optional(),activeStageId:z.string().nullable(),updatedAt:z.string()})
type Entry={guide:CreativeGuide|null;error:string;loading:boolean}
const EMPTY:Entry={guide:null,error:'',loading:true}
const useStore=create<{entries:Record<string,Entry>}>()(()=>({entries:{}}))
export function setCreativeGuideCache(scope:CreativeGuideScope,guide:CreativeGuide):void{useStore.setState(s=>({entries:{...s.entries,[guideScopeKey(scope)]:{guide,error:'',loading:false}}}))}
export const getCreativeGuideCache=(scope:CreativeGuideScope):CreativeGuide|null=>useStore.getState().entries[guideScopeKey(scope)]?.guide??null
const listeners=new Map<string,{count:number;timer:ReturnType<typeof setInterval>;inflight:boolean}>()
export const guideScopeKey=(s:CreativeGuideScope)=>JSON.stringify(s)
async function response(r:Response):Promise<CreativeGuide|null>{const body:unknown=await r.json();if(!r.ok){const b=body as {message?:string;error?:string};throw new Error(b.message||b.error||'创作步骤读取失败')};return z.object({guide:schema.nullable()}).parse(body).guide}
async function refresh(scope:CreativeGuideScope):Promise<void>{
 const key=guideScopeKey(scope),listener=listeners.get(key);if(!listener||listener.inflight)return;listener.inflight=true
 try{const query=new URLSearchParams({projectId:scope.projectId,flowId:scope.flowId,...(scope.chapterId?{chapterId:scope.chapterId}:{})});const guide=await response(await fetch(`${API_BASE}/creative-guides?${query}`,{credentials:'include'}));if(listeners.get(key)===listener)useStore.setState(s=>({entries:{...s.entries,[key]:{guide,error:'',loading:false}}}))}
 catch(e){if(listeners.get(key)===listener)useStore.setState(s=>({entries:{...s.entries,[key]:{guide:s.entries[key]?.guide??null,error:e instanceof Error?e.message:String(e),loading:false}}}))}
 finally{listener.inflight=false}
}
export function useCreativeGuide(scope:CreativeGuideScope|null,active=true):Entry {
 const nodes=useRFStore(state=>state.nodes)
 const imported=useMemo(()=>productionManifestGuide(nodes),[nodes])
 const key=scope?guideScopeKey(scope):''
 const entry=useStore(s=>s.entries[key]??EMPTY)
 useEffect(()=>{if(!scope||!active||imported)return;let listener=listeners.get(key);if(listener)listener.count++
  else{listener={count:1,inflight:false,timer:setInterval(()=>{void refresh(scope)},2500)};listeners.set(key,listener);void refresh(scope)}
  return()=>{const current=listeners.get(key);if(current&&!--current.count){clearInterval(current.timer);listeners.delete(key)}}
 },[key,active,Boolean(imported)])
 return imported?{guide:imported,error:'',loading:false}:scope?entry:{guide:null,error:'',loading:false}
}
export async function confirmCreativeStage(scope:CreativeGuideScope,guide:CreativeGuide,stageId:string):Promise<CreativeGuide>{
 const stage=guide.stages.find(s=>s.id===stageId);if(!stage?.contentHash)throw new Error('本步尚未准备好，不能确认')
 const next=await response(await fetch(`${API_BASE}/creative-guides/confirm`,{method:'POST',credentials:'include',headers:{'Content-Type':'application/json'},body:JSON.stringify({scope,confirmation:{guideId:guide.id,expectedRevision:guide.revision,stageId,contentHash:stage.contentHash}})}));if(!next)throw new Error('确认回执缺失')
 const key=guideScopeKey(scope);useStore.setState(s=>({entries:{...s.entries,[key]:{guide:next,error:'',loading:false}}}));return next
}

export async function activateCreativeBatch(scope:CreativeGuideScope,guide:CreativeGuide,batchId:string):Promise<CreativeGuide>{
 const next=await response(await fetch(`${API_BASE}/creative-guides/batch/activate`,{method:'POST',credentials:'include',headers:{'Content-Type':'application/json'},body:JSON.stringify({scope,batch:{batchId,expectedRevision:guide.revision}})}))
 if(!next)throw new Error('批次回执缺失')
 const key=guideScopeKey(scope);useStore.setState(s=>({entries:{...s.entries,[key]:{guide:next,error:'',loading:false}}}));return next
}
/** Queue another package by explicitly copying a saved Agent-authored batch plan. No model call. */
export async function addCreativeBatch(scope:CreativeGuideScope,guide:CreativeGuide,input:{title:string;sourceNodeIds:string[];brief:string}):Promise<CreativeGuide>{
 const templateBatchId=guide.activeBatchId??guide.batches?.[guide.batches.length-1]?.id
 if(!templateBatchId)throw new Error('当前流程没有可复用的复刻批次，请先建立第一批步骤')
 const next=await response(await fetch(`${API_BASE}/creative-guides/batch`,{method:'POST',credentials:'include',headers:{'Content-Type':'application/json'},body:JSON.stringify({scope,batch:{expectedRevision:guide.revision,templateBatchId,...input}})}))
 if(!next)throw new Error('新增批次没有返回保存回执')
 const key=guideScopeKey(scope);useStore.setState(s=>({entries:{...s.entries,[key]:{guide:next,error:'',loading:false}}}));return next
}
