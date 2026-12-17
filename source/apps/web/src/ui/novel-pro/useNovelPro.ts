import React from 'react'
import type { ProDraft, ProScope, ProStage } from '../../../../../packages/schemas/novel-pro'
import { proDraftRequest, proRequest, proScopeQuery } from './proClient'
import { observeProDraft } from './observeProDraft'

export type ProSummary={id:string;title:string;stage:ProStage;status:ProDraft['status'];updatedAt:string}
export function useNovelPro(scope:ProScope){
  const [draft,setDraft]=React.useState<ProDraft|null>(null),[history,setHistory]=React.useState<ProSummary[]>([]),[loading,setLoading]=React.useState(true),[error,setError]=React.useState('')
  const [connectionNotice,setConnectionNotice]=React.useState('')
  const query=proScopeQuery(scope)
  const refresh=async()=>{const value=await proRequest<{drafts:ProSummary[]}>(`/drafts?${query}`);setHistory(value.drafts);return value.drafts}
  React.useEffect(()=>{
    const controller=new AbortController();setLoading(true);setDraft(null);setError('');setConnectionNotice('')
    void proRequest<{drafts:ProSummary[]}>(`/drafts?${query}`,undefined,controller.signal).then(async value=>{
      if(controller.signal.aborted)return;setHistory(value.drafts)
      if(value.drafts[0]){const current=await proDraftRequest(`/drafts/${value.drafts[0].id}`,undefined,controller.signal);if(!controller.signal.aborted)setDraft(current)}
    }).catch(cause=>{if(!controller.signal.aborted)setError(cause instanceof Error?cause.message:String(cause))}).finally(()=>{if(!controller.signal.aborted)setLoading(false)})
    return()=>controller.abort()
  },[query])
  React.useEffect(()=>{
    if(draft?.status!=='running')return
    const controller=new AbortController()
    void observeProDraft(draft.id,controller.signal,current=>{
      if(controller.signal.aborted)return
      setDraft(current);setError('')
      if(current.status!=='running')void refresh().catch(cause=>setError(cause instanceof Error?cause.message:String(cause)))
    },setConnectionNotice).catch(cause=>{if(!controller.signal.aborted){setConnectionNotice('');setError(`读取原任务状态失败：${cause instanceof Error?cause.message:String(cause)}；请重新打开记录核对，没有重新提交模型请求。`)}})
    return()=>controller.abort()
  },[draft?.id,draft?.status])
  return{draft,setDraft,history,refresh,loading,error,setError,connectionNotice}
}
