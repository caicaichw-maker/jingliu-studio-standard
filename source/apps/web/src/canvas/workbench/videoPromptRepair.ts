import { create } from 'zustand'
import { runPublicTaskWithAuth } from '../../api/server'
import { useRFStore } from '../store'
import { useUIStore } from '../../ui/uiStore'
import { loadSelectedChatModel, readStoredChatModelValue, toAgentsChatModelPayload } from '../../ui/chat/chatModelSelection'
import { requireWorkbenchScope, assertWorkbenchScope, type WorkbenchScope } from './workbenchScope'
import { productionReferences, readString } from './productionModel'
import { collectUpstreamVideoTextContext } from '../nodes/taskNode/videoPromptGeneration'
import { extractTextFromTaskResult } from '../nodes/taskNodeHelpers'
import { readVideoClipRunId } from '../videoClipCanvasFacts'
import { readVideoDurationSeconds, parseVideoDurationFromSpecKey } from '../../utils/videoDuration'
import { useVideoPromptRepairPreferences } from '../../ui/local-models/videoPromptRepairPreferences'
import { parseVideoPromptRepairResult, type VideoPromptRepairReview } from './videoPromptRepairResult'
import {readVideoPromptVersions,type VideoPromptVersion} from './videoPromptVersions'

export type VideoPromptRepairCandidate = {
  prompt: string; sourcePrompt: string; instruction: string; inputKey: string
  modelLabel: string; model: string; createdAt: string; scope: WorkbenchScope
  review?: VideoPromptRepairReview
}
type Entry = { busy: boolean; error: string; candidate?: VideoPromptRepairCandidate; notice?: string }
export const useVideoPromptRepair = create<{entries: Record<string, Entry>}>(() => ({entries: {}}))
const pending = new Set<string>()
const setEntry = (key: string, patch: Partial<Entry>): void => {
  useVideoPromptRepair.setState(state => ({entries:{...state.entries,[key]:{...(state.entries[key] ?? {busy:false,error:''}),...patch}}}))
}

function editableNode(nodeId: string) {
  const node = useRFStore.getState().nodes.find(entry => entry.id === nodeId)
  if (!node || node.data.kind !== 'video') throw new Error('当前视频节点不存在')
  if (node.data.readOnly === true || readVideoClipRunId(node.data)) throw new Error('该节点提示词受保护，请通过原任务修订入口修改')
  if (node.data.status === 'running' || node.data.status === 'queued') throw new Error('请等待本节点当前任务结束后再优化或采用提示词')
  return node
}
function snapshot(nodeId: string) {
  const state = useRFStore.getState(), node = editableNode(nodeId)
  const hasDuration = [node.data.videoDurationSeconds,node.data.durationSeconds].some(value=>Number.isFinite(Number(value))&&Number(value)>0)
    || parseVideoDurationFromSpecKey(node.data.videoSpecKey)!==null || parseVideoDurationFromSpecKey(node.data.specKey)!==null
  return {
    nodeId, title: readString(node.data.label), sourcePrompt: readString(node.data.prompt),
    targetModel: readString(node.data.videoModel), duration: hasDuration ? readVideoDurationSeconds(node.data, 5) : null,
    aspect: readString(node.data.videoSize || node.data.aspect),
    resolution: readString(node.data.videoResolution || node.data.resolution),
    failureFeedback: {lastError:readString(node.data.lastError),platformMessage:readString(node.data.doubaoMessage)},
    references: productionReferences(state.nodes, state.edges, nodeId),
    upstream: collectUpstreamVideoTextContext(state.nodes, state.edges, nodeId).combinedText,
  }
}

/** Explicit text-only request: the selected LLM owns semantic revision, never local keyword rules. */
export async function requestVideoPromptRepair(nodeId: string, instruction: string, draftPrompt: string, displayedSettings?: {targetModelLabel?:string;duration?:number;aspect?:string}): Promise<VideoPromptRepairCandidate | null> {
  const scope = requireWorkbenchScope(), key = scope.provenance + ':' + nodeId
  if (pending.has(key)) return null
  if (instruction.length > 4000) throw new Error('修改要求请控制在4000字以内')
  editableNode(nodeId)
  pending.add(key); setEntry(key,{busy:true,error:'',notice:'',candidate:undefined})
  try {
    // Flush only the user's already edited draft; no AI result is applied here.
    if (readString(editableNode(nodeId).data.prompt) !== draftPrompt) {
      useRFStore.getState().updateNodeData(nodeId,{prompt:draftPrompt}); useUIStore.getState().setDirty(true)
    }
    const input = snapshot(nodeId), inputKey = JSON.stringify(input)
    if (!input.sourcePrompt.trim()) throw new Error('请先填写本节点的提示词，再交给miim优化')
    const {option,request} = await loadSelectedChatModel(readStoredChatModelValue())
    assertWorkbenchScope(scope)
    if (JSON.stringify(snapshot(nodeId)) !== inputKey) throw new Error('原稿、参考或视频参数已变化，请重新发起优化')
    const response = await runPublicTaskWithAuth({vendor:'auto',request:{
      kind:'prompt_refine',
      prompt:[
        '用户点击当前视频节点的miim优化，要求修复优化该节点提示词。请依据以下真实上下文和用户修改要求自主完成修订。',
        '本次权限仅为返回候选提示词正文，不调用工具，不修改画布、引用、参数、任务或媒体，不生成视频。保留用户未要求改变的剧情事实、台词、人物身份与引用。',
        '只改有依据的内容。输出协议：仅返回合法JSON对象，不用Markdown围栏。成功格式为{"status":"ready","prompt":"完整优化稿","review":{"diagnosis":["原句/层级/风险程度/依据"],"changes":["原句→改后→戏剧功能→降低的风险"],"remainingRisks":["具体剩余风险"]}}。需要补充信息或剧情修改授权时返回{"status":"needs_input","message":"需要补充的事项"}。诊断、改动说明和问题绝不能写入prompt字段。',
        '用户修改要求：' + (instruction.trim() || '在原意不变的前提下修复并优化现有提示词。'),
        '当前真实上下文：' + JSON.stringify({scope:{projectId:scope.projectId,flowId:scope.flowId,chapterId:scope.chapterId},...input,...(displayedSettings ? {displayedSettings} : {})}),
      ].join('\n\n'),
      extras:{...toAgentsChatModelPayload(request),persistAssets:false,canvasProjectId:scope.projectId,
        canvasFlowId:scope.chapterId || scope.flowId,canvasNodeId:nodeId,
        executionToolPolicy:{mode:'restricted',allowedTools:[]}},
    }})
    const text = extractTextFromTaskResult(response.result).trim()
    if (!text) throw new Error('miim未返回优化提示词，原稿保留')
    const result = parseVideoPromptRepairResult(text)
    if (result.status === 'needs_input') throw new Error(result.message)
    const candidate = {prompt:result.prompt,...(result.review ? {review:result.review} : {}),sourcePrompt:input.sourcePrompt,instruction:instruction.trim(),inputKey,
      modelLabel:option.label,model:request.model,createdAt:new Date().toISOString(),scope}
    setEntry(key,{candidate,error:''})
    return candidate
  } catch (cause: unknown) {
    setEntry(key,{error:cause instanceof Error ? cause.message : String(cause)})
    return null
  } finally {pending.delete(key); setEntry(key,{busy:false})}
}

export function applyVideoPromptRepair(nodeId: string, candidate: VideoPromptRepairCandidate): string {
  assertWorkbenchScope(candidate.scope)
  const node = editableNode(nodeId)
  if (JSON.stringify(snapshot(nodeId)) !== candidate.inputKey) throw new Error('原稿、参考图或视频参数已变化，未替换。请重新优化；候选稿仍保留。')
  const history = Array.isArray(node.data.videoPromptRepairHistory) ? node.data.videoPromptRepairHistory : []
  const {scope: _scope,inputKey: _inputKey,...record} = candidate
  useRFStore.getState().updateNodeData(nodeId,{prompt:candidate.prompt,
    videoPromptRepairHistory:[...history,record],
    ...(node.data.h3PromptAppliedId ? {h3PromptAppliedId:null,h3PromptCandidateId:null} : {}),
  })
  useUIStore.getState().setDirty(true)
  setEntry(candidate.scope.provenance + ':' + nodeId,{candidate:undefined,error:'',notice:'已采用候选稿，原稿保存在本节点优化记录中。'})
  return candidate.prompt
}
export function undoVideoPromptRepair(nodeId: string, candidate: VideoPromptRepairCandidate): string {
  assertWorkbenchScope(candidate.scope)
  const node = editableNode(nodeId), current = snapshot(nodeId)
  if (current.sourcePrompt !== candidate.prompt || JSON.stringify({...current,sourcePrompt:candidate.sourcePrompt}) !== candidate.inputKey) {
    throw new Error('节点内容或引用已变化，未撤销；原稿仍保存在优化记录中。')
  }
  const history = Array.isArray(node.data.videoPromptRepairHistory) ? node.data.videoPromptRepairHistory : []
  useRFStore.getState().updateNodeData(nodeId,{prompt:candidate.sourcePrompt,videoPromptRepairHistory:[...history,
    {kind:'undo',sourcePrompt:candidate.prompt,prompt:candidate.sourcePrompt,createdAt:new Date().toISOString()}]})
  useUIStore.getState().setDirty(true)
  return candidate.sourcePrompt
}

/** Explicit selection from a saved comparison; no model request and no media submission. */
export function selectVideoPromptVersion(nodeId:string,version:VideoPromptVersion,side:'original'|'optimized',expectedPrompt:string):string {
  const scope=requireWorkbenchScope(),node=editableNode(nodeId)
  if(pending.has(scope.provenance+':'+nodeId))throw Error('请等待本次优化结束后再切换稿件')
  if(node.data.prompt!==expectedPrompt)throw Error('当前提示词已变化，请重新打开对比后选择；已有文字保留。')
  const saved=readVideoPromptVersions(node.data).find(item=>item.key===version.key)
  if(!saved||saved.prompt!==version.prompt||saved.sourcePrompt!==version.sourcePrompt)throw Error('原优化记录已变化，请重新打开对比')
  const prompt=side==='original'?saved.sourcePrompt:saved.prompt
  if(prompt===node.data.prompt)return prompt
  const history=Array.isArray(node.data.videoPromptRepairHistory)?node.data.videoPromptRepairHistory:[]
  useRFStore.getState().updateNodeData(nodeId,{prompt,videoPromptRepairHistory:[...history,{kind:'version-selection',versionKey:version.key,side,sourcePrompt:node.data.prompt,prompt,createdAt:new Date().toISOString()}],...(node.data.h3PromptAppliedId?{h3PromptAppliedId:null,h3PromptCandidateId:null}:{})})
  useUIStore.getState().setDirty(true)
  return prompt
}
/** User explicitly chose one-click execution: settings supply instructions, guarded adoption is automatic. */
export async function optimizeVideoNodePrompt(nodeId: string, draftPrompt: string, displayedSettings?: {targetModelLabel?:string;duration?:number;aspect?:string}): Promise<{prompt:string;undo:()=>string} | null> {
  const scope = requireWorkbenchScope()
  const candidate = await requestVideoPromptRepair(nodeId,useVideoPromptRepairPreferences.getState().instruction,draftPrompt,displayedSettings)
  if (!candidate) {
    const error = useVideoPromptRepair.getState().entries[scope.provenance + ':' + nodeId]?.error
    if (error) throw new Error(error)
    return null
  }
  return {prompt:applyVideoPromptRepair(nodeId,candidate),undo:()=>undoVideoPromptRepair(nodeId,candidate)}
}
