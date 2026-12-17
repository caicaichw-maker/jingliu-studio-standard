import { API_BASE } from '../../api/server'
import { ProDraftSchema, type ProDraft, type ProScope } from '../../../../../packages/schemas/novel-pro'
import { persistCodexCanvasBeforeDispatch } from '../chat/codex/codexCanvasPersistence'
import { requireWorkbenchScope, assertWorkbenchScope } from '../../canvas/workbench/workbenchScope'
import { applyProductionImportResult, type Imported } from '../production/productionClient'
import { consumeSse } from '../../../../../packages/local-models/src/sse.mjs'

export async function proRequest<T>(route:string, body?:unknown, signal?:AbortSignal):Promise<T> {
  const response=await fetch(`${API_BASE}/novel-pro${route}`,{method:body===undefined?'GET':'POST',credentials:'include',signal,...(body===undefined?{}:{headers:{'Content-Type':'application/json'},body:JSON.stringify(body)})})
  const value:unknown=await response.json()
  if(!response.ok)throw new Error(value&&typeof value==='object'&&'message'in value?String(value.message):`制作请求失败（${response.status}）`)
  return value as T
}
export async function proDraftRequest(route:string,body?:unknown,signal?:AbortSignal):Promise<ProDraft>{
  const value=await proRequest<{draft:unknown}>(route,body,signal);return ProDraftSchema.parse(value.draft)
}
export async function watchProDraft(id: string, signal: AbortSignal, onDraft: (draft: ProDraft) => void): Promise<void> {
  const response = await fetch(`${API_BASE}/novel-pro/drafts/${id}/events`, { credentials: 'include', signal })
  if (!response.ok) throw new Error(`读取制作正文失败（${response.status}）`)
  let finished = false
  await consumeSse(response, frame => {
    if (frame.event !== 'draft' || signal.aborted) return
    const body = JSON.parse(frame.data) as { draft: unknown }
    const draft = ProDraftSchema.parse(body.draft)
    finished = draft.status !== 'running'; onDraft(draft)
  })
  if (!finished && !signal.aborted) throw new Error('正文连接中断，任务可能仍在执行；重新打开记录可接回原请求，请勿重复提交')
}
export async function importProToCanvas(draft:ProDraft):Promise<Imported>{
  const current=requireWorkbenchScope()
  if(current.projectId!==draft.scope.projectId||(current.chapterId||current.flowId)!==draft.scope.flowId)throw new Error('画布已切换，请回到本次制作所属画布')
  await persistCodexCanvasBeforeDispatch({flowId:current.flowId,chapterId:current.chapterId});assertWorkbenchScope(current)
  const result=await proRequest<Imported>(`/drafts/${draft.id}/import`,{expectedRevision:draft.revision})
  applyProductionImportResult(draft.scope,result);return result
}
export function proScopeQuery(scope:ProScope):string{return new URLSearchParams({projectId:scope.projectId,flowId:scope.flowId,...(scope.chapterId?{chapterId:scope.chapterId}:{})}).toString()}
