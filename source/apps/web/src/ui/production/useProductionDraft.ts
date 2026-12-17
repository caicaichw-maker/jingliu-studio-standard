import React from 'react'
import type { CreativeGuideScope } from '../creative-guide/creativeGuideClient'
import { productionRequest, type ProductionDraft } from './productionClient'
import type { ProductionDraftSummary } from '../../../../../packages/schemas/production-draft'
import {API_BASE} from '../../api/server'
import {consumeSse} from '../../../../../packages/local-models/src/sse.mjs'

export function useProductionDraft(scope: CreativeGuideScope, replica: boolean) {
  const [draft, setDraft] = React.useState<ProductionDraft | null>(null), [loading, setLoading] = React.useState(true), [error, setError] = React.useState('')
  const [history, setHistory] = React.useState<ProductionDraftSummary[]>([])
  const isPlaceholderScope = !scope.projectId || !scope.flowId || scope.projectId === '__pending__' || scope.flowId === '__pending__'
  const key = JSON.stringify([scope,replica])
  const query = new URLSearchParams({ projectId: scope.projectId, flowId: scope.flowId, replica:String(replica), ...(scope.chapterId ? { chapterId: scope.chapterId } : {}) }).toString()
  const refreshHistory = async () => { if (isPlaceholderScope) return; const body = await productionRequest<{ drafts: ProductionDraftSummary[] }>(`/drafts?${query}`); setHistory(body.drafts) }
  React.useEffect(() => {
    if (isPlaceholderScope) { setLoading(false); setDraft(null); setHistory([]); setError(''); return }
    let active = true; setLoading(true); setDraft(null); setHistory([]); setError('')
    void Promise.all([productionRequest<{ draft: ProductionDraft | null }>(`/drafts/latest?${query}`), productionRequest<{ drafts: ProductionDraftSummary[] }>(`/drafts?${query}`)]).then(([body, records]) => { if (active) { setDraft(body.draft); setHistory(records.drafts) } }).catch(cause => { if (active) setError(cause instanceof Error ? cause.message : String(cause)) }).finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [key, isPlaceholderScope])
  const busy = draft?.status === 'script_running' || draft?.status === 'json_running'
  React.useEffect(() => {
    if (!busy || !draft) return
    let active=true;const controller=new AbortController()
    void (async()=>{
      const response=await fetch(`${API_BASE}/production/drafts/${draft.id}/events`,{credentials:'include',signal:controller.signal})
      if(!response.ok)throw new Error(`读取制作进度失败（${response.status}）`)
      let finished=false
      await consumeSse(response,frame=>{if(frame.event!=='draft')return;const body=JSON.parse(frame.data) as {draft:ProductionDraft};finished=!['script_running','json_running'].includes(body.draft.status);if(active){setDraft(body.draft);setError('')}})
      if(!finished&&!controller.signal.aborted)throw new Error('制作进度连接中断，任务可能仍在执行；可重新打开制作记录查看，勿重复提交')
    })().catch(cause=>{if(active&&!controller.signal.aborted)setError(`${cause instanceof Error?cause.message:String(cause)}。没有重新提交模型请求。`)})
    return()=>{active=false;controller.abort()}
  }, [draft?.id, busy])
  return { draft, setDraft, history, refreshHistory, loading, error, setError, busy }
}
