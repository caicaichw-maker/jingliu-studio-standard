import React from 'react'
import { Alert, Button, Select, Textarea } from '@mantine/core'
import { IconDownload, IconRefresh } from '@tabler/icons-react'
import type { CreativeGuideScope } from '../creative-guide/creativeGuideClient'
import { useRFStore } from '../../canvas/store'
import { loadSelectedChatModel, readStoredChatModelValue } from '../chat/chatModelSelection'
import { readStoredChatModelSettings } from '../chat/useChatModelSettings'
import { chatModelSettingsPayload } from '../chat/chatModelCapabilities'
import { AuthorVersionFields, selectedAuthorVersions } from '../creative-guide/AuthorVersionFields'
import { NovelAdaptationModeFields } from '../creative-guide/NovelAdaptationModeFields'
import { SourceInputKindFields } from '../creative-guide/SourceInputKindFields'
import { NovelTargetFields } from '../creative-guide/NovelTargetFields'
import { NovelVisualStylePicker } from '../creative-guide/NovelVisualStylePicker'
import { ReplicaUploadFields } from '../creative-guide/ReplicaUploadFields'
import { importReplicaPackage } from '../../canvas/workbench/replicaImport'
import { assertWorkbenchScope, requireWorkbenchScope } from '../../canvas/workbench/workbenchScope'
import { ProductionStyleSchema, ProductionTargetSchema, type ProductionStyle, type ProductionTarget } from '../../../../../packages/schemas/production-document'
import { CreativeStepActions } from '../creative-guide/CreativeStepActionHost'
import { createDraft, generateDraft, importProductionJSON, downloadProductionText, productionRequest } from './productionClient'
import { useProductionDraft } from './useProductionDraft'
import { ProductionDraftHistory } from './ProductionDraftHistory'
import {ProductionReply} from './ProductionReply'
import type { ProductionDraft } from './productionClient'
import './productionComposer.css'
import '../creative-guide/creativeGuide.css'

export function ProductionComposerPanel({ scope, replica, initialSourceId, brief, submitRef, onBusyChange, onAccepted }: { scope: CreativeGuideScope; replica: boolean; initialSourceId?: string; brief: string; submitRef: React.MutableRefObject<(() => Promise<void>) | null>; onBusyChange: (busy: boolean) => void; onAccepted: () => void }): JSX.Element {
  const state = useProductionDraft(scope, replica), nodes = useRFStore(s => s.nodes)
  const [kind, setKind] = React.useState<'novel' | 'script'>('novel'), [mode, setMode] = React.useState<'faithful' | 'reconstruct'>('faithful')
  const [sourceId, setSourceId] = React.useState<string | null>(initialSourceId ?? null), [materials, setMaterials] = React.useState<string[]>([])
  const [screenplay, setScreenplay] = React.useState(''), [raw, setRaw] = React.useState(''), [target, setTarget] = React.useState<ProductionTarget | null>(null), [style, setStyle] = React.useState<ProductionStyle | null>(null)
  const [working, setWorking] = React.useState(false), [notice, setNotice] = React.useState(''), lock = React.useRef(false)
  const draft = state.draft, busy = working || state.busy, hasScript = Boolean(screenplay.trim()), hasJSON = Boolean(raw.trim())
  React.useEffect(() => { setScreenplay(draft?.screenplay ?? ''); setRaw(draft?.rawJSON ?? '') }, [draft?.id, draft?.screenplay, draft?.rawJSON])
  React.useEffect(() => { if(draft?.origin === 'script' || draft?.origin === 'novel') setKind(draft.origin) },[draft?.id])
  React.useEffect(() => { setTarget(draft?.target ?? null); setStyle(draft?.visualStyle ?? null) }, [draft?.id])
  React.useEffect(() => { onBusyChange(busy || state.loading); return () => onBusyChange(false) }, [busy, state.loading, onBusyChange])
  const perform = async (action: () => Promise<void>) => {
    if (lock.current) return; lock.current = true; setWorking(true); state.setError(''); setNotice('')
    try { await action() } catch (cause: unknown) { state.setError(cause instanceof Error ? cause.message : String(cause)) } finally { lock.current = false; setWorking(false) }
  }
  const model = async () => { const current = requireWorkbenchScope(), selected = await loadSelectedChatModel(readStoredChatModelValue()); assertWorkbenchScope(current); if (selected.request.field !== 'modelKey') throw new Error('请选择已配置的文字模型'); const settings = chatModelSettingsPayload(selected.option.modelKey ?? selected.option.modelAlias ?? selected.request.model, readStoredChatModelSettings()); return { modelKey: selected.request.model, ...(settings.reasoningEffort ? { reasoningEffort: settings.reasoningEffort } : {}) } }
  const submitSource = async () => {
    if (hasScript) throw new Error('剧本已保留，请使用发送框内的“确认剧本，生成JSON”按钮；无需重新提交原文')
    await perform(async () => {
      const origin = replica ? 'replica' : kind
      const selected = origin === 'script' ? null : await model()
      const created = draft ?? await createDraft(scope, origin, brief, sourceId ? [sourceId, ...materials] : [])
      state.setDraft(created); onAccepted()
      if (origin === 'script') return
      const versions = await selectedAuthorVersions([replica ? 'replica_analysis' : 'novel_script'])
      state.setDraft(await generateDraft(created.id, { step: 'script', ...selected!, adaptationMode: mode, authorVersion: versions[replica ? 'replica_analysis' : 'novel_script'] }))
    })
  }
  const generateJSON = async () => perform(async () => {
    if (!draft || !screenplay.trim()) throw new Error('请先完成或提供剧本')
    const chosenTarget = ProductionTargetSchema.parse(target), chosenStyle = ProductionStyleSchema.parse(style)
    const selected = await model(), stage = replica ? 'video_replica' : 'production_document', versions = await selectedAuthorVersions([stage])
    state.setDraft(await generateDraft(draft.id, { step: 'json', ...selected, authorVersion: versions[stage], screenplay, target: chosenTarget, visualStyle: chosenStyle }))
  })
  const importJSON = async () => perform(async () => {
    const result = await importProductionJSON(scope, raw)
    setNotice(result.alreadyImported ? '这份制作文件已导入，没有重复建立节点。' : `已导入 ${result.createdNodeIds.length} 个节点，图片和视频等待你手动生成。`)
  })
  React.useEffect(() => { submitRef.current = submitSource; return () => { submitRef.current = null } }, [submitSource, submitRef])
  const upload = async (files: File[]) => perform(async () => {
    await importReplicaPackage(files, item => { if (item.kind === 'video') setSourceId(item.id); else setMaterials(old => [...new Set([...old, item.id])]) })
  })
  const sourceOptions = nodes.filter(n => n.data.kind === (replica ? 'video' : 'text') && (!replica || n.data.videoUrl)).map(n => ({ value: n.id, label: String(n.data.label || n.id) }))
  const imageOptions = nodes.filter(n => n.data.imageUrl).map(n => ({ value: n.id, label: String(n.data.label || n.id) }))
  const editorSnapshot = () => ({ screenplay, rawJSON:raw, ...(target ? {target} : {}), ...(style ? {visualStyle:style} : {}) })
  const archiveCurrent = async () => {
    if (draft) await productionRequest(`/drafts/${draft.id}/archive`, editorSnapshot())
  }
  const openPrevious = (id: string) => { void perform(async () => {
    if (draft?.id === id) return
    await archiveCurrent()
    const restored = await productionRequest<{draft:ProductionDraft}>(`/drafts/${id}/resume`, {scope})
    state.setDraft(restored.draft); await state.refreshHistory(); setNotice('已打开保存的制作内容，没有重新调用模型。')
  }) }
  return <div className="ming-production-composer" aria-label={replica ? '视频复刻两步制作' : '小说两步制作'}>
    <ProductionReply draft={draft}/>
    <ProductionDraftHistory records={state.history} currentId={draft?.id} disabled={busy || state.loading} onOpen={openPrevious} onRefresh={() => { void perform(state.refreshHistory) }}/>
    <ol className="ming-production-steps" aria-label="制作步骤"><li aria-current={!hasScript ? 'step' : undefined}>{replica ? '原片拆解' : '可阅读剧本'}</li><li aria-current={hasScript ? 'step' : undefined}>制作 JSON</li></ol>
    {state.loading ? <p role="status">正在读取本画布的制作记录…</p> : <>
      {!hasScript && !state.busy && <>
        {!replica && <><SourceInputKindFields value={kind} disabled={busy} onChange={setKind}/>{kind === 'novel' && <NovelAdaptationModeFields value={mode} disabled={busy} onChange={setMode}/>}</>}
        {replica ? <ReplicaUploadFields sourceId={sourceId} sourceOptions={sourceOptions} onSourceChange={setSourceId} materialIds={materials} materialOptions={imageOptions} onMaterialsChange={setMaterials} importing={busy} refresh={() => {}} onImport={upload} onError={state.setError}/> : <Select label={kind === 'script' ? '已有剧本节点（可选）' : '小说正文节点（可选）'} placeholder="也可直接在下方发送框粘贴全文" data={sourceOptions} value={sourceId} onChange={setSourceId} clearable searchable comboboxProps={{withinPortal:true,zIndex:10070}}/>}
        {kind !== 'script' && <AuthorVersionFields stages={[replica ? 'replica_analysis' : 'novel_script']} disabled={busy}/>}
        <p className="production-muted">{replica ? '选择真实原片与替换资料，在发送框补充要求后开始拆解。' : kind === 'script' ? '采用你提供的原稿，跳过小说改编。' : '在发送框粘贴小说，先生成可阅读剧本。原文保存在本次任务，不重复建立画布节点。'}</p>
      </>}
      {hasScript && <>
        <details className="ming-production-edit"><summary>编辑{replica?'原片拆解':'剧本'}（{screenplay.length} 字）</summary><Textarea aria-label={replica ? '原片拆解（可编辑）' : '剧本（可编辑）'} value={screenplay} onChange={e => setScreenplay(e.currentTarget.value)} minRows={3} maxRows={6} autosize disabled={busy}/></details>
        <div className="ming-production-document-actions"><Button size="xs" variant="subtle" leftSection={<IconDownload size={14}/>} onClick={() => downloadProductionText(`${draft?.id || 'screenplay'}.txt`, screenplay)}>下载{replica ? '拆解' : '剧本'}</Button></div>
        {!hasJSON && <><NovelTargetFields value={target} onChange={setTarget}/><NovelVisualStylePicker value={style} onChange={setStyle} disabled={busy}/><AuthorVersionFields stages={[replica ? 'video_replica' : 'production_document']} disabled={busy}/><p className="production-muted">请直接在上方正文中修改；确认后只发送这里的正文和制作配置，不携带前面的整段聊天。下方发送框文字不会用于第二步。</p></>}
      </>}
      {hasJSON && <>
        <details className="ming-production-edit"><summary>编辑制作 JSON</summary><Textarea aria-label="制作 JSON（可修改后直接导入）" value={raw} onChange={e => { setRaw(e.currentTarget.value); setNotice('') }} minRows={3} maxRows={6} autosize disabled={busy}/></details>
        <div className="ming-production-document-actions"><Button size="xs" variant="subtle" leftSection={<IconDownload size={14}/>} onClick={() => downloadProductionText(`${draft?.document?.title || '制作文件'}.json`, raw, true)}>下载 JSON</Button><Button size="xs" variant="subtle" leftSection={<IconRefresh size={14}/>} disabled={busy} onClick={() => { void generateJSON() }}>重新请求 JSON</Button></div>
        <p className="production-muted">导入和修改文件不会调用模型。“重新请求 JSON”会新增一次模型请求。</p>
      </>}
      {state.busy && <p className="ming-production-progress" role="status">{draft?.status === 'script_running' ? replica ? '模型正在拆解原片，等待本次响应。' : '模型正在编写剧本，等待本次响应。' : '模型正在生成制作 JSON，已完成正文保留。'}</p>}
      {state.error && <Alert color="red" role="alert">{state.error}</Alert>}
      {notice && <Alert color="blue" role="status">{notice}</Alert>}
      <CreativeStepActions><Button size="xs" color="mingPurple" loading={busy} disabled={busy || state.loading} onClick={() => { void (hasJSON ? importJSON() : hasScript ? generateJSON() : submitSource()) }}>{hasJSON ? '导入当前画布' : hasScript ? '确认正文，生成 JSON' : replica ? '开始原片拆解' : kind === 'script' ? '采用已有剧本' : '生成剧本'}</Button></CreativeStepActions>
      {draft && !busy && <Button size="xs" variant="subtle" color="gray" onClick={() => { void perform(async()=>{await archiveCurrent();state.setDraft(null);setScreenplay('');setRaw('');await state.refreshHistory();setNotice('当前制作已保存。点击顶部“返回上一份制作”即可继续。')}) }}>开始另一份制作（可从制作记录返回）</Button>}
    </>}
  </div>
}
