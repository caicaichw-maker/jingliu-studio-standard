import { randomUUID } from 'node:crypto'
import type { AppContext } from '../../types'
import type { CreativeGuideScope } from '../../../../../packages/schemas/creative-guide'
import { parseProductionDocument, productionGenerationSchema, type ProductionDocument, type ProductionStyle, type ProductionTarget } from '../../../../../packages/schemas/production-document'
import { AppError } from '../../middleware/error'
import { authorCompactCanvas } from '../creative-guide/compact-author.client'
import { getAuthorVersions, selectAuthorVersion } from '../creative-guide/author-versions.service'
import { loadNovelGraph, novelText } from '../creative-guide/novel-authoring.graph'
import { readLocalCreativeMedia } from '../creative-guide/creative-media-analysis'
import { prepareCreativeVideoPackage, type CreativeMediaPart } from '../creative-guide/creative-video-evidence'
import { readDraft, writeDraft, latestDraft, listDrafts, type ProductionDraft, type ProductionAttempt } from './draft-store'
import type { ProductionDraftSummary, ProductionDraftEdits } from '../../../../../packages/schemas/production-draft'
import {replicaSourceAspect} from '../../../../../packages/schemas/compact-canvas-plan'
import {activeProductionDraft,publishProductionDraft} from './draft-events'

const jobs = new Map<string, Promise<void>>()
const message = (error: unknown) => error instanceof Error ? error.message : String(error)
export async function checkedDraft(c: AppContext, owner: string, id: string): Promise<ProductionDraft> {
  const draft = activeProductionDraft(owner,id) ?? await readDraft(owner, id); await loadNovelGraph(c, owner, draft.scope)
  if (['script_running', 'json_running'].includes(draft.status) && !jobs.has(id)) {
    draft.status = 'failed'; draft.error = '软件服务在等待模型时中断，未自动重发。原稿和已完成剧本仍保留；重新请求前请核对接口用量。'; await writeDraft(draft)
  }
  return draft
}
export async function latestProductionDraft(c: AppContext, owner: string, scope: CreativeGuideScope, replica: boolean) {
  await loadNovelGraph(c, owner, scope); const draft = await latestDraft(owner, scope, replica)
  return draft ? checkedDraft(c, owner, draft.id) : null
}
export async function listProductionDrafts(c: AppContext, owner: string, scope: CreativeGuideScope, replica: boolean): Promise<ProductionDraftSummary[]> {
  await loadNovelGraph(c, owner, scope)
  return (await listDrafts(owner, scope, replica)).map(draft => ({ id: draft.id, scope: draft.scope, origin: draft.origin, status: draft.status, archived: draft.archived, updatedAt: draft.updatedAt, title: draft.document?.title || draft.sourceText.split('\n').find(line => line.trim())?.trim().slice(0, 64) || '未命名制作', hasScreenplay: Boolean(draft.screenplay), hasJSON: Boolean(draft.rawJSON) }))
}
export async function resumeProductionDraft(c: AppContext, owner: string, id: string, scope: CreativeGuideScope): Promise<ProductionDraft> {
  const draft = await checkedDraft(c, owner, id)
  if (draft.scope.projectId !== scope.projectId || draft.scope.flowId !== scope.flowId || draft.scope.chapterId !== scope.chapterId) throw new AppError('制作记录不属于当前画布', { status: 409 })
  if (jobs.has(id)) throw new AppError('模型请求仍在执行，请等待完成后打开记录', { status: 409 })
  draft.archived = false; await writeDraft(draft); return draft
}
export async function archiveProductionDraft(c: AppContext, owner: string, id: string, edits?: Partial<ProductionDraftEdits>): Promise<void> {
  const draft = await checkedDraft(c, owner, id)
  if (jobs.has(id)) throw new AppError('模型请求仍在执行，不能切换任务', { status: 409 })
  Object.assign(draft, edits); draft.archived = true; await writeDraft(draft)
}
export async function createProductionDraft(c: AppContext, owner: string, input: { scope: CreativeGuideScope; origin: ProductionDocument['origin']; sourceText: string; sourceNodeIds: string[] }): Promise<ProductionDraft> {
  const { graph } = await loadNovelGraph(c, owner, input.scope)
  let sourceText = input.sourceText
  if (input.origin !== 'replica' && !sourceText.trim() && input.sourceNodeIds.length) sourceText = input.sourceNodeIds.map(id => { const node = graph.nodes.find(n => n.id === id); if (!node || node.data.kind !== 'text') throw new Error('来源文字节点不存在'); return novelText(node.data) }).join('\n\n')
  if (input.origin !== 'replica' && !sourceText.trim()) throw new Error('请粘贴小说或已有剧本，或选择已有文字节点')
  if (sourceText.length > 48000) throw new Error('单次来源最多48000字，请按集拆分；原文未截断')
  if (input.origin === 'replica' && !input.sourceNodeIds.some(id => graph.nodes.some(n => n.id === id && n.data.kind === 'video' && n.data.videoUrl))) throw new Error('请先选择带真实视频的原片节点')
  const draft: ProductionDraft = { id: randomUUID(), owner, scope: input.scope, origin: input.origin, sourceText, sourceNodeIds: input.sourceNodeIds, screenplay: input.origin === 'script' ? sourceText : '', rawJSON: '', error: '', status: input.origin === 'script' ? 'script_ready' : 'source', attempts: [], updatedAt: new Date().toISOString() }
  await writeDraft(draft); return draft
}

async function firstStepEvidence(c: AppContext, draft: ProductionDraft): Promise<{ parts: CreativeMediaPart[]; facts: Record<string, unknown> }> {
  if (draft.origin !== 'replica') return { parts: [], facts: {} }
  const { graph } = await loadNovelGraph(c, draft.owner, draft.scope)
  const video = draft.sourceNodeIds.map(id => graph.nodes.find(n => n.id === id)).find(n => n?.data.kind === 'video')
  if (typeof video?.data.videoUrl !== 'string') throw new Error('原视频来源发生变化')
  const media = await readLocalCreativeMedia(video.data.videoUrl, 'video'), prepared = await prepareCreativeVideoPackage(media.dataUrl)
  const parts = [...prepared.parts], references: { id: string; name: string }[] = []
  for (const id of draft.sourceNodeIds.filter(id => id !== video.id)) {
    const node = graph.nodes.find(n => n.id === id)
    if (typeof node?.data.imageUrl !== 'string') throw new Error('替换资料必须是带真实图片的节点')
    const image = await readLocalCreativeMedia(node.data.imageUrl, 'image')
    references.push({ id, name: String(node.data.label || id) }); parts.push({ type: 'text', text: `用户提供的替换资料 ${id}` }, { type: 'image_url', image_url: { url: image.dataUrl } })
  }
  draft.sourceMedia={duration:prepared.duration,width:prepared.width,height:prepared.height,aspect:replicaSourceAspect(prepared.width,prepared.height),frameDuration:prepared.frameDuration}
  await writeDraft(draft)
  return { parts, facts: { duration: prepared.duration, sourceWidth:prepared.width, sourceHeight:prepared.height, sourceAspect:draft.sourceMedia.aspect, frameDuration:prepared.frameDuration, references, sourceVideoId: video.id } }
}

export async function beginProductionStep(c: AppContext, owner: string, id: string, input: { step: 'script' | 'json'; modelKey: string; reasoningEffort?: string; authorVersion?: string; adaptationMode?: 'faithful' | 'reconstruct'; screenplay?: string; target?: ProductionTarget; visualStyle?: ProductionStyle }): Promise<ProductionDraft> {
  if (jobs.has(id)) return checkedDraft(c, owner, id)
  const draft = await checkedDraft(c, owner, id)
  if (draft.archived) throw new AppError('这份制作任务已收起，请开始新的制作任务', { status: 409 })
  if (jobs.has(id)) return draft
  if (input.step === 'script' && draft.origin === 'script') throw new Error('已有剧本直接进入制作JSON，不调用改编模型')
  if (input.step === 'json') {
    if (!input.screenplay?.trim() || !input.target || !input.visualStyle) throw new Error('请确认剧本或原片拆解，并填写视频目标与画风')
    if (input.screenplay.length > 50000) throw new Error('第二步单次最多50000字，请按集拆分；已完成剧本保留')
    draft.screenplay = input.screenplay; draft.target = input.target; draft.visualStyle = input.visualStyle
  }
  const versions = await getAuthorVersions(c)
  const stage = input.step === 'script' ? draft.origin === 'replica' ? 'replica_analysis' : 'novel_script' : draft.origin === 'replica' ? 'video_replica' : 'production_document'
  const author = selectAuthorVersion(versions, stage, input.authorVersion)
  if (jobs.has(id)) return readDraft(owner, id)
  const attempt: ProductionAttempt = { id: randomUUID(), step: input.step, modelKey: input.modelKey, startedAt: new Date().toISOString() }
  draft.attempts.push(attempt); draft.error = ''; draft.status = input.step === 'script' ? 'script_running' : 'json_running'
  draft.liveOutput={attemptId:attempt.id,step:input.step,text:''};publishProductionDraft(draft)
  let lastCheckpoint=Date.now()
  const persisted = writeDraft(draft)
  const job = persisted.then(async () => {
    try {
      const evidence = input.step === 'script' ? await firstStepEvidence(c, draft) : { parts: [], facts: {} }
      const graph = input.step === 'json' ? (await loadNovelGraph(c, owner, draft.scope)).graph : null
      const references = graph ? draft.sourceNodeIds.flatMap(id => { const node = graph.nodes.find(n => n.id === id); return typeof node?.data.imageUrl === 'string' ? [{id,name:String(node.data.label || id)}] : [] }) : []
      const result = await authorCompactCanvas(c, { ownerId: owner, skillKey: author.skillKey, modelKey: input.modelKey, ...(input.reasoningEffort ? {reasoningEffort:input.reasoningEffort} : {}), maxCalls: 1,
        onText:async delta=>{draft.liveOutput!.text+=delta;publishProductionDraft(draft);if(Date.now()-lastCheckpoint>=1000){lastCheckpoint=Date.now();await writeDraft(draft)}},
        facts: input.step === 'script' ? { source: draft.sourceText, origin: draft.origin, adaptationMode: input.adaptationMode ?? 'faithful', ...evidence.facts } : { screenplay: draft.screenplay, origin: draft.origin, target: draft.target, visualStyle: draft.visualStyle, references, ...(draft.sourceMedia?{sourceMedia:draft.sourceMedia}:{}), ...(draft.origin==='replica'?{sourceRequirements:draft.sourceText}:{}) },
        media: evidence.parts, outputSchema: input.step === 'script' ? { type: 'string' } : productionGenerationSchema(draft.target!) })
      if (!result.artifact || typeof result.artifact !== 'object' || !('text' in result.artifact) || typeof result.artifact.text !== 'string') throw new Error('作者没有返回原始文档正文')
      attempt.diagnostics = result.diagnostics
      if (input.step === 'script') { draft.screenplay = result.artifact.text; draft.status = 'script_ready' }
      else {
        draft.rawJSON = result.artifact.text; await writeDraft(draft)
        const { graph } = await loadNovelGraph(c, owner, draft.scope), available = graph.nodes.filter(n => n.data.imageUrl).map(n => n.id)
        const parsed = parseProductionDocument(draft.rawJSON, available)
        if (parsed.document.origin !== draft.origin || JSON.stringify(parsed.document.target) !== JSON.stringify(draft.target) || JSON.stringify(parsed.document.visualStyle) !== JSON.stringify(draft.visualStyle)) throw new Error('JSON中的内容类型、视频规格或画风与已确认配置不同；候选已保存，请修改JSON后导入，或手动重新生成')
        draft.document = { ...parsed.document, scriptText: draft.screenplay }; draft.rawJSON = JSON.stringify(draft.document, null, 2); draft.status = 'json_ready'
      }
    } catch (error: unknown) { draft.status = 'failed'; draft.error = message(error) }
    finally { attempt.finishedAt = new Date().toISOString(); if (draft.error) attempt.error = draft.error; await writeDraft(draft);publishProductionDraft(draft,true) }
  }).finally(() => { jobs.delete(id) })
  jobs.set(id, job); await persisted
  void job.catch(error => console.error('[production-draft] persistence failed', { id, attemptId: attempt.id, error: message(error) }))
  return draft
}
