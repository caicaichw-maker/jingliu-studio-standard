import { randomUUID } from 'node:crypto'
import type { AppContext } from '../../types'
import { AppError } from '../../middleware/error'
import { authorCompactCanvas } from '../creative-guide/compact-author.client'
import { loadNovelGraph } from '../creative-guide/novel-authoring.graph'
import { importProductionFile } from '../production/import.service'
import { NOVEL_PRO_KEY, ProAssetsSchema, ProScriptSchema, ProStoryboardSchema, proOutputSchema, proProductionDocument, proSkillKeys, textOnlyProStyle, type ProDraft, type ProGenerate, type ProScope } from '../../../../../packages/schemas/novel-pro'
import { readProDraft, saveProDraft, listProDrafts } from './pro-store'
import { activeProDraft, publishProDraft } from './pro-events'
import { loadProProjectAssets, proAssetSources } from './pro-project-assets'
import { loadProContinuity } from './pro-continuity'

const jobs = new Map<string, Promise<void>>()
const reason = (error: unknown) => error instanceof Error ? error.message : String(error)
function applyDeliveryState(draft: ProDraft, output: {status:'complete'|'needs_input';issues:string[]}): void {
  draft.status = output.status === 'complete' ? 'ready' : 'needs_input'
  draft.error = output.status === 'needs_input' ? output.issues.join('\n') : ''
}
async function assertProEnabled(c:AppContext,owner:string):Promise<void>{
  const disabled=await c.env.DB.agent_capability_preferences.findFirst({where:{user_id:owner,capability_kind:'skill',capability_id:NOVEL_PRO_KEY,enabled:0},select:{capability_id:true}})
  if(disabled)throw new AppError('小说转短剧 pro版已停用，请先在技能配置中启用',{status:409})
}
export async function checkedProDraft(c: AppContext, owner: string, id: string): Promise<ProDraft> {
  const draft = activeProDraft(owner, id) ?? await readProDraft(owner, id); await loadNovelGraph(c, owner, draft.scope)
  if (draft.status === 'running' && !jobs.has(id)) {
    draft.status = 'failed'; draft.error = '服务在等待模型时中断，已有内容保留，未自动重发。请先核对模型用量。'; draft.revision++; await saveProDraft(draft)
  }
  return draft
}
export async function listCheckedProDrafts(c: AppContext, owner: string, scope: ProScope) {
  await loadNovelGraph(c, owner, scope)
  const drafts = await listProDrafts(owner, scope)
  return drafts.map(({ id, source, stage, status, updatedAt }) => ({ id, title: source.slice(0,64), stage, status, updatedAt }))
}
export async function createProDraft(c: AppContext, owner: string, input: { scope: ProScope; origin:'novel'|'script'; source:string; requirements:string; adaptationMode:'faithful'|'reconstruct' }) {
  await loadNovelGraph(c, owner, input.scope)
  const draft: ProDraft = { ...input, id:randomUUID(), owner, revision:0, stage:'script', status: input.origin === 'script' ? 'ready':'source', screenplay:input.origin === 'script' ? input.source:'', error:'', attempts:[], updatedAt:new Date().toISOString() }
  await saveProDraft(draft); return draft
}
export function proStageFacts(draft: ProDraft, input: ProGenerate): Record<string, unknown> {
  if (input.stage === 'script') {
    if (draft.origin === 'script') throw new Error('已有剧本跳过小说改编')
    return { source:draft.source, requirements:draft.requirements, adaptationMode:draft.adaptationMode, origin:draft.origin }
  }
  if (!input.screenplay?.trim()) throw new Error('请确认当前剧本正文')
  const visualStyle = textOnlyProStyle(input.visualStyle)
  if (input.stage === 'assets') return { screenplay:input.screenplay, requirements:draft.requirements, visualStyle }
  if (!input.assets || input.assets.status !== 'complete') throw new Error('请先完成并确认资产规划')
  if (!input.target) throw new Error('请选择视频提示词目标与实际规格')
  if (!draft.assets || draft.screenplay !== input.screenplay || JSON.stringify(draft.visualStyle) !== JSON.stringify(visualStyle)) throw new Error('剧本或画风已变化，请先重新确认资产；旧资产和分镜记录保留')
  return { screenplay:input.screenplay, requirements:draft.requirements, assets:input.assets, visualStyle, target:input.target, pacing:{ preferredDurationRange:[12,15], playback:'natural', fixedFrameHold:false } }
}
export async function beginProStage(c: AppContext, owner: string, id: string, input: ProGenerate): Promise<ProDraft> {
  await assertProEnabled(c,owner)
  const draft = await checkedProDraft(c, owner, id)
  if (jobs.has(id)) throw new AppError('当前请求仍在执行，请等待原请求完成', {status:409})
  if (draft.revision !== input.expectedRevision) throw new AppError('制作记录已有更新，请重新打开后继续', {status:409})
  const facts = proStageFacts(draft, input)
  if (input.stage==='script'||input.stage==='assets') facts.continuity=await loadProContinuity(c,owner,draft.scope)
  if (input.stage === 'assets') {
    const catalog = await loadProProjectAssets(c,owner,draft.scope)
    draft.projectAssets = catalog
    facts.projectAssets = catalog.map(({imageUrl: _imageUrl,...asset})=>asset)
  }
  if (input.stage === 'storyboard' && input.assets) proAssetSources(input.assets,draft.projectAssets??[])
  if (JSON.stringify(facts).length > 64000) throw new AppError('本次正文与资产上下文超过单次容量，请按集缩小范围；没有截断或调用模型', {status:413})
  const attempt: ProDraft['attempts'][number] = { id:randomUUID(), stage:input.stage, modelKey:input.modelKey, startedAt:new Date().toISOString(), input:facts, candidate:'' }
  draft.attempts.push(attempt); draft.stage = input.stage; draft.status = 'running'; draft.error = ''; draft.revision++
  publishProDraft(draft)
  let lastCheckpoint = Date.now()
  const persisted = saveProDraft(draft)
  const job = persisted.then(async () => {
    try {
      const result = await authorCompactCanvas(c, {ownerId:owner, skillKey:proSkillKeys[input.stage], modelKey:input.modelKey, ...(input.reasoningEffort ? {reasoningEffort:input.reasoningEffort}:{}), facts, media:[], outputSchema:proOutputSchema(input.stage), maxCalls:1,
        onText: async delta => {
          attempt.candidate += delta; publishProDraft(draft)
          if (Date.now() - lastCheckpoint >= 1000) { lastCheckpoint = Date.now(); await saveProDraft(draft) }
        },
      })
      attempt.diagnostics = result.diagnostics
      if (!result.artifact || typeof result.artifact !== 'object' || !('text' in result.artifact) || typeof result.artifact.text !== 'string') throw new Error('作者未返回完整文档')
      attempt.candidate = result.artifact.text
      let parsed:unknown
      try { parsed=JSON.parse(attempt.candidate) }
      catch (error:unknown) { throw new Error(`模型返回的制作数据有JSON语法错误：${reason(error)}。原始候选已保留，未自动补写或付费重试。`) }
      if (input.stage === 'script') {
        const output = ProScriptSchema.parse(parsed); attempt.result = output
        if (output.status === 'complete') draft.screenplay = output.content
        applyDeliveryState(draft, output)
      } else if (input.stage === 'assets') {
        const output = ProAssetsSchema.parse(parsed); attempt.result = output
        if (output.assets.some(asset => asset.referenceIds.length)) throw new Error('本次未选择输入图片，资产不能自动绑定参考图；候选已保留')
        if (new Set(output.assets.map(asset=>asset.id)).size !== output.assets.length) throw new Error('资产编号重复；候选已保留')
        proAssetSources(output,draft.projectAssets??[])
        if (output.status === 'complete') { draft.screenplay = input.screenplay!; draft.assets = output; draft.visualStyle = textOnlyProStyle(input.visualStyle) }
        applyDeliveryState(draft, output)
      } else {
        const output = ProStoryboardSchema.parse(parsed); attempt.result = output
        if (output.status === 'complete') {
          const proposed = {...draft, assets:input.assets, storyboard:output, target:input.target}
          proProductionDocument(proposed)
          draft.assets = input.assets; draft.storyboard = output; draft.target = input.target
        }
        applyDeliveryState(draft, output)
      }
    } catch (error:unknown) { draft.status = 'failed'; draft.error = reason(error); attempt.error = draft.error }
    finally { attempt.finishedAt = new Date().toISOString(); draft.revision++; await saveProDraft(draft); publishProDraft(draft, true) }
  }).finally(()=>{jobs.delete(id)})
  jobs.set(id,job); await persisted
  void job.catch(error=>console.error('[novel-pro] save failed',{id,attemptId:attempt.id,error:reason(error)}))
  return readProDraft(owner,id)
}
export async function importProDraft(c: AppContext, owner: string, id: string, revision: number) {
  const draft = await checkedProDraft(c,owner,id)
  if (draft.status !== 'ready' || draft.stage !== 'storyboard' || draft.revision !== revision) throw new AppError('请先完成当前分镜并重新核对制作记录', {status:409})
  const sources = proAssetSources(draft.assets!,draft.projectAssets??[])
  if (Object.keys(sources).length) {
    const current = proAssetSources(draft.assets!,await loadProProjectAssets(c,owner,draft.scope))
    for (const [id,source] of Object.entries(sources)) if (current[id].imageUrl!==source.imageUrl) throw new AppError('复用来源已更换选中图片，请重新核对资产版本后导入；未自动替换图片',{status:409})
  }
  return importProductionFile(c,owner,draft.scope,JSON.stringify(proProductionDocument(draft)),sources)
}
