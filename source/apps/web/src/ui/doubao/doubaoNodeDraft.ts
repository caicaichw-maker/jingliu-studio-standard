import type { Edge, Node } from '@xyflow/react'
import { collectNodeReferenceImageUrls, readNodeFirstFrameUrl } from '../../runner/nodeReferenceInputs'
import { collectOrderedUpstreamMediaSources, collectOrderedUpstreamVideoSources, pickPrimaryImageFromNode, selectReferenceImageNodes } from '../../canvas/nodes/taskNode/upstreamReferences'
import type { DoubaoReference, DoubaoVideoReference } from './doubaoApi'
import { DOUBAO_RATIOS, DOUBAO_DURATIONS, DOUBAO_CANVAS_VIDEO_MODEL } from './doubaoVideoModel'
import { readVideoDurationSeconds } from '../../utils/videoDuration'
import { resolveDoubaoReferenceNames } from './doubaoReferenceNames'
import { readReferenceImageDescriptions } from '../../canvas/nodes/taskNode/referenceImageDescriptions'
import { buildDoubaoSubmissionText, sanitizeDoubaoReferenceCaption } from '../../../../../packages/schemas/doubao-submission-text'
import type {DoubaoReferenceMention} from '../../../../../packages/schemas/doubao-submission-text'
import {doubaoReferenceMentions} from './doubaoReferenceMentions'
import {doubaoInlinePrompt} from './doubaoInlinePrompt'
import { appendDoubaoOutputHints, defaultDoubaoOutputHints } from '../../../../../packages/schemas/doubao-quality-hint'
import { isDoubaoDesktopModel } from './doubaoVideoModel'
import { readHintDefault } from './doubaoHintDefaults'
import { replaceProductionReferenceNames } from '../../../../../packages/schemas/production-reference-names'

export const doubaoWorkbenchModel = { videoModel: DOUBAO_CANVAS_VIDEO_MODEL } as const

export type DoubaoReferenceCaption = { key: string; url: string; label: string; name: string; usage: string }

export type DoubaoGenerationDraft = {
  prompt: string; duration: number; ratio: string; references: DoubaoReference[]; title: string; referenceMentions?:DoubaoReferenceMention[];editorPrompt?:string;submissionPrompt?:string
  editorReferences?: {token:string;name:string;url:string}[]
  referenceCaptions?: DoubaoReferenceCaption[]
  videos?:DoubaoVideoReference[]
  outputHints?: { resolution: 'auto' | '720p'; text: string; customized: boolean; hasSavedDefault: boolean }
}

export function readDoubaoOutputHintOverrides(value: unknown): Partial<Record<'auto' | '720p', string>> {
  if (typeof value !== 'object' || !value) return {}
  const overrides = value as Record<string, unknown>
  return {
    ...(typeof overrides.auto === 'string' ? { auto: overrides.auto } : {}),
    ...(typeof overrides['720p'] === 'string' ? { '720p': overrides['720p'] } : {}),
  }
}

export function buildDoubaoNodeDraft(nodeId: string, nodes: Node[], edges: Edge[], options?: {videoModel: string}): DoubaoGenerationDraft {
  const node = nodes.find(item => item.id === nodeId)
  if (!node || node.data.kind !== 'video') throw new Error('目标视频节点已移除或类型已变化，请重新打开豆包工作台')
  const data = node.data
  const videoModel=options?.videoModel??data.videoModel
  const videos=videoModel===DOUBAO_CANVAS_VIDEO_MODEL?collectOrderedUpstreamVideoSources(nodes,edges,nodeId).map(source=>({name:String(source.node.data.label||source.node.id),url:source.videoUrl})):[]
  const firstFrameSource = nodes.find(item => item.id === data.firstFrameFromNodeId)
  const { imageSources } = collectOrderedUpstreamMediaSources(nodes, edges, nodeId)
  const explicitReferences = Array.isArray(data.referenceImageNodeIds) ? data.referenceImageNodeIds : []
  const selection = selectReferenceImageNodes(nodes, nodeId, [...imageSources.map(source => source.node.id), ...explicitReferences.filter((id): id is string => typeof id === 'string')])
  const explicitSources = explicitReferences.flatMap(id => {
    const source = nodes.find(item => item.id === id)
    return source ? [source] : []
  })
  const names = resolveDoubaoReferenceNames(nodes, [
    ...(firstFrameSource ? [firstFrameSource] : []), ...explicitSources, ...imageSources.map(source => source.node),
  ],data.referenceImageDescriptions)
  // Uploaded inputs may carry a name even when they are not separate canvas nodes.
  const assetInputs: unknown[] = Array.isArray(data.assetInputs) ? data.assetInputs : []
  for (const input of assetInputs) {
    if (!input || typeof input !== 'object' || !('url' in input) || !('name' in input)) continue
    if (typeof input.url === 'string' && typeof input.name === 'string' && input.name.trim() && !names.has(input.url)) names.set(input.url, input.name.trim())
  }
  const references: DoubaoReference[] = []
  const referenceCaptions: DoubaoReferenceCaption[] = []
  const descriptions=readReferenceImageDescriptions(data.referenceImageDescriptions)
  const excluded=new Set((Array.isArray(data.excludedReferenceImageNodeIds)?data.excludedReferenceImageNodeIds:[]).flatMap(id=>{const source=nodes.find(n=>n.id===id);return source?[pickPrimaryImageFromNode(source)]:[]}))
  const add = (url: string, name: string, source?: Node): void => {
    if (!url || excluded.has(url) || selection.suppressedUrls.has(url) || references.some(item => item.url === url)) return
    const direct = descriptions[url]
    const key = direct ? url : source?.id ?? url
    const description = descriptions[key]
    const label = String(source?.data.label || source?.data.assetName || '').trim() || names.get(url)?.split('；用途：', 1)[0] || name
    const manual = description?.inheritUsage === false
    const format = (title: string, usage: string) => [title, usage && `用途：${usage}`].filter(Boolean).join('；')
    const caption = sanitizeDoubaoReferenceCaption(manual
      ? format(description.name.trim() || label, description.usage.trim())
      : direct && (direct.name.trim() || direct.usage.trim())
        ? format(direct.name.trim() || names.get(url) || name, direct.usage.trim())
        : names.get(url) || name)
    references.push({ name: caption, type: 'reference', url })
    const separator = '；用途：'
    const separatorIndex = caption.indexOf(separator)
    const fields = manual ? description : {
      name: separatorIndex < 0 ? caption : caption.slice(0, separatorIndex),
      usage: separatorIndex < 0 ? '' : caption.slice(separatorIndex + separator.length),
    }
    referenceCaptions.push({ key, url, label, name: fields.name, usage: fields.usage })
  }
  const firstFrameUrl = readNodeFirstFrameUrl(data) || pickPrimaryImageFromNode(firstFrameSource)
  add(firstFrameUrl, '首帧参考图', firstFrameUrl === pickPrimaryImageFromNode(firstFrameSource) ? firstFrameSource : undefined)
  // Use the same ordered links as the editor's numbered image strip.
  for (const source of imageSources) {
    add(pickPrimaryImageFromNode(source.node), String(source.node.data.label || '关联参考图'), source.node)
  }
  for (const sourceId of selection.nodeIds) {
    const source = nodes.find(item => item.id === sourceId)
    add(pickPrimaryImageFromNode(source), String(source?.data.label || '关联参考图'), source)
  }
  // Do not silently truncate the draft: the submission form reports the actual limit.
  collectNodeReferenceImageUrls(data, Number.MAX_SAFE_INTEGER).forEach((url, index) => add(url, `参考图 ${index + 1}`))
  const referenceMentions=doubaoReferenceMentions(nodes,data.assetInputs,references.map(ref=>ref.url))
  const editorReferences: {token:string;name:string;url:string}[]=[]
  for (const sourceId of selection.nodeIds) {
    const source=nodes.find(item=>item.id===sourceId)
    if (!source || source.data.kind!=='image' && source.data.kind!=='imageEdit') continue
    const url=pickPrimaryImageFromNode(source)
    // Optional candidates match the visible reference strip and DAG: empty assets are not required attachments.
    if (!url && data.referenceImageMode==='optional' && sourceId!==data.firstFrameFromNodeId && sourceId!==data.lastFrameFromNodeId) continue
    if (url && !references.some(ref=>ref.url===url) || editorReferences.some(ref=>ref.url && ref.url===url)) continue
    const caption=descriptions[source.id]
    const name=references.find(ref=>ref.url===url)?.name ?? (caption?[caption.name.trim()||String(source.data.label||source.id),caption.usage.trim()?`用途：${caption.usage.trim()}`:''].filter(Boolean).join('；'):String(source.data.label||source.id))
    editorReferences.push({token:source.id,name,url})
  }
  // The editor follows the upload order for ready images; unresolved node IDs stay editable placeholders.
  editorReferences.sort((a,b)=>(a.url?references.findIndex(ref=>ref.url===a.url):references.length)-(b.url?references.findIndex(ref=>ref.url===b.url):references.length))
  for (const ref of references) if (!editorReferences.some(item=>item.url===ref.url)) editorReferences.push({token:referenceMentions.find(item=>item.url===ref.url)!.token,name:ref.name,url:ref.url})
  const originalPrompt=typeof data.prompt==='string'?data.prompt:''
  const prompt=replaceProductionReferenceNames(originalPrompt,nodes.filter(source=>source.data.productionPackageId===data.productionPackageId&&typeof source.data.productionAssetId==='string').map(source=>({id:String(source.data.productionAssetId),name:String(source.data.label||source.data.assetName||'')})))
  const ratio=typeof data.videoSize === 'string' && data.videoSize ? data.videoSize
    : typeof data.aspect === 'string' && data.aspect ? data.aspect : '16:9'
  const editorPrompt=doubaoInlinePrompt(prompt,editorReferences,referenceMentions,data.doubaoReferenceLegendMode==='inline')
  const resolution = data.videoResolution === '720p' ? '720p' : 'auto'
  const override = readDoubaoOutputHintOverrides(data.doubaoOutputHintOverrides)[resolution]
  const doubaoModel = isDoubaoDesktopModel(videoModel)
  const saved = doubaoModel ? readHintDefault(resolution, ratio) : undefined
  const effectiveOverride = override ?? saved
  const outputHints: DoubaoGenerationDraft['outputHints'] = doubaoModel ? {
    resolution,
    text: effectiveOverride ?? defaultDoubaoOutputHints(resolution, ratio),
    customized: override !== undefined,
    hasSavedDefault: saved !== undefined,
  } : undefined
  return {
    editorPrompt,
    submissionPrompt: outputHints ? appendDoubaoOutputHints(editorPrompt, resolution, ratio, effectiveOverride) : editorPrompt,
    editorReferences, referenceCaptions,
    ...(outputHints ? { outputHints } : {}),
    prompt: originalPrompt,
    duration: readVideoDurationSeconds(data, 15),
    ratio,
    references, ...(videos.length?{videos}:{}), referenceMentions, title: typeof data.label === 'string' && data.label ? data.label : '豆包视频',
  }
}

export function validateDoubaoDraft(draft: DoubaoGenerationDraft): void {
  if((draft.videos?.length??0)>3)throw Error('最多连接3段豆包参考视频')
  for(const video of draft.videos??[]){
    if(!video.url)throw Error(`参考视频「${video.name}」尚未准备好，请先导入或生成原视频`)
    try{if(!['http:','https:'].includes(new URL(video.url).protocol))throw Error('temporary')}catch{throw Error(`参考视频「${video.name}」尚未保存到素材库，请重新上传后再发送`)}
  }
  const pending=draft.editorReferences?.filter(ref=>!ref.url)??[]
  if(pending.length)throw new Error(`参考图尚未生成：${pending.map(ref=>ref.name).join('、')}。请生成或复用这些资产，或在参考栏取消引用后再发送。`)
  if (!draft.prompt.trim()) throw new Error('请填写视频提示词')
  if(buildDoubaoSubmissionText(draft.submissionPrompt??draft.editorPrompt??draft.prompt,draft.references,draft.referenceMentions,draft.editorPrompt!==undefined).length>30000)throw Error('附带参考图说明后提示词超过 30000 字，请精简正文后重试')
  if (!DOUBAO_DURATIONS.includes(draft.duration)) throw new Error('豆包桌面通道支持 4–15 秒的整数时长，请重新选择时长')
  if (!DOUBAO_RATIOS.some(value => value === draft.ratio)) throw new Error('请重新选择豆包支持的画幅')
  if (draft.references.length > 10) throw new Error('最多提供 10 张参考图')
  const longCaption = draft.references.findIndex(item => item.name.length > 1000)
  if (longCaption >= 0) throw new Error(`图片${longCaption + 1}的参考说明超过 1000 字，请精简后再发送`)
  if (draft.references.some(item => {
    try { return !['http:', 'https:'].includes(new URL(item.url).protocol) }
    catch { return true }
  })) throw new Error('参考图尚未上传，请等待素材上传完成后重新打开工作台')
}
