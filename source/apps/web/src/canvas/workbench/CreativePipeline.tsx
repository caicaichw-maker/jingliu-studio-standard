import { desktopCanvasId } from '../../../../../packages/schemas/video-generation'
import React, { useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Alert, Modal } from '@mantine/core'
import { IconLayoutSidebarLeftCollapse, IconLayoutSidebarLeftExpand, IconPlus, IconSearch, IconUpload, IconVideo } from '@tabler/icons-react'
import { useRFStore } from '../store'
import { useUIStore } from '../../ui/uiStore'
import { activateCreativeBatch, useCreativeGuide } from '../../ui/creative-guide/creativeGuideClient'
import { useCurrentGuideScope } from '../../ui/production/useProductionScope'
import { projectWorkbench, type WorkbenchItem } from './workbenchModel'
import { useWorkbenchExecution } from './useWorkbenchExecution'
import { ProductionEditor } from './ProductionEditor'
import { ProductionAssetCard } from './ProductionAssetCard'
import { ProductionShotList } from './ProductionShotList'
import { ProductionScrollArea } from './ProductionScrollArea'
import { openProductionImport } from '../../ui/chat/productionImportRequest'
import { doubaoState } from '../../ui/doubao/useDoubao'
import { assertNoActiveDoubaoTransfer } from '../../ui/doubao/doubaoPresentation'
import { PRODUCTION_PHASES, productionBatchItems, productionOutputs, readString, type ProductionPhase } from './productionModel'
import { importReplicaPackage } from './replicaImport'
import { requireWorkbenchScope } from './workbenchScope'
import { productionEntry, localMaterialNode, materialReferenceData, materialSourceCaption, type ProductionEntry } from './novelProductionModel'
import { useNovelProduction } from './useNovelProduction'
import { NovelProductionNavigation } from './NovelProductionNavigation'
import { NovelPreparation } from './NovelPreparation'
import { ProductionProjectAssetCard, ProductionProjectAssetEditor, projectAssetSource } from './ProductionProjectAsset'
import type { MaterialAssetDto } from '../../api/server'
import '../../ui/creative-guide/creativeGuide.css'
import './productionStudio.css'
import './productionShots.css'
import './novelProduction.css'

function itemStatus(item: WorkbenchItem, pending: ReadonlySet<string>): string {
  return item.busy || pending.has(item.id) ? item.status === 'queued' ? '排队中' : '生成中' : item.error ? '失败' : item.hasResult ? '已就绪' : '待制作'
}

/** One production shell over the live canvas graph; no parallel job or material database. */
export default function CreativePipeline({ active }: { active: boolean }): JSX.Element {
  const scope = useCurrentGuideScope()
  const { guide, error: guideError, loading } = useCreativeGuide(scope, active)
  const nodes = useRFStore(state => state.nodes), edges = useRFStore(state => state.edges)
  const readOnly = useUIStore(state => state.viewOnly)
  const chatOpen = useUIStore(state => state.aiChatOpen)
  const { run, pendingIds, error, notice, setError } = useWorkbenchExecution()
  const items = useMemo(() => projectWorkbench(nodes, edges), [nodes, edges])
  const [batchId, setBatchId] = useState<string | null>(null)
  const [phaseChoice, setPhase] = useState<ProductionPhase | null>(null)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [entryChoice, setEntryChoice] = useState<ProductionEntry | null | undefined>(undefined)
  const [projectAsset, setProjectAsset] = useState<MaterialAssetDto | null>(null)
  const [libraryScope, setLibraryScope] = useState<'current' | 'project'>('current')
  const chapter = useUIStore(state => state.currentChapter)
  // This marker records the author's explicit "send to production" action.
  const importedEntry = nodes.some(node => node.data.workbenchSource === true && node.data.workbenchEntry === 'novel') ? 'novel' : null
  const entry = productionEntry(guide, scope?.chapterId, entryChoice === undefined ? importedEntry : entryChoice)
  useEffect(() => { setEntryChoice(undefined) }, [scope?.projectId, scope?.flowId, scope?.chapterId])
  const replica = entry === 'replica'
  const novel = useNovelProduction(scope?.projectId, active && entry === 'novel')
  const [deleting, setDeleting] = useState<WorkbenchItem | null>(null)
  const [navigationTarget, setNavigationTarget] = useState<HTMLElement | null>(null)
  const [collapsed, setCollapsed] = useState<boolean | null>(null), [query, setQuery] = useState(''), [category, setCategory] = useState('all')
  const [libraryWidth, setLibraryWidth] = useState(320)
  const [availableWidth, setAvailableWidth] = useState(1920)
  const [uploading, setUploading] = useState(false)
  const upload = useRef<HTMLInputElement>(null), root = useRef<HTMLElement>(null)
  const batches = replica ? guide?.batches ?? [] : []
  const batch = batches.find(entry => entry.id === (batchId ?? guide?.activeBatchId)) ?? batches[batches.length - 1] ?? null
  const owned = useMemo(() => productionBatchItems(items, nodes, guide, batch?.id ?? null), [items, nodes, guide, batch?.id])
  const sourceId = batch?.sourceNodeId ?? guide?.sourceNodeIds.find(id => items.find(item => item.id === id)?.kind === (replica ? 'video' : 'text')) ?? nodes.find(node => node.data.workbenchSource === true && node.data.kind === (replica ? 'video' : 'text'))?.id ?? (!replica && scope?.chapterId ? nodes.find(node => node.id === `chapter-seed-${scope.chapterId}`)?.id : undefined)
  const source = items.find(item => item.id === sourceId) ?? null
  const sourceIds = useMemo(() => new Set([...nodes.filter(node => node.data.workbenchSource === true).map(node => node.id), ...(guide?.batches ?? []).flatMap(entry => entry.sourceNodeId ? [entry.sourceNodeId] : []), ...(!replica ? guide?.sourceNodeIds ?? [] : []), ...(sourceId ? [sourceId] : [])]), [guide, sourceId, nodes, replica])
  const shots = productionOutputs(owned, 'shots', sourceIds)
  const scriptStage = guide?.stages.find(stage => stage.id === 'script')
  const scriptId = scriptStage?.nodeIds[0]
  const novelReady = Boolean(scriptStage && guide?.activeStageId === null && guide.stages.some(stage => stage.id === 'production' && stage.nodeIds.length))
  const phase = phaseChoice ?? (scriptStage?.status === 'review' ? 'prepare' : shots.length ? 'shots' : 'prepare')
  const outputs = productionOutputs(owned, phase, sourceIds)
  const selected = items.find(item => item.id === selectedId) ?? (phase === 'prepare' && scriptId ? items.find(item => item.id === scriptId) : phase === 'assets' || phase === 'prepare' && !replica ? outputs[0] : shots[0] ?? outputs[0]) ?? null
  const library = items.filter(item => Boolean(item.imageUrl) || ['image', 'imageEdit'].includes(item.kind) || replica && sourceIds.has(item.id))
  const visibleLibrary = library.filter(item => {
    const role = nodes.find(node => node.id === item.id)?.data.replicaAssetRole
    return (!query || item.label.toLowerCase().includes(query.toLowerCase())) && (category === 'all' || category === 'source' && sourceIds.has(item.id) || role === category || item.category === category)
  })
  const editable = selected && !(sourceIds.has(selected.id) && selected.kind === 'video') && (phase !== 'delivery' || ['image', 'imageEdit'].includes(selected.kind))
  const selectItem = (id: string) => { setProjectAsset(null); setSelectedId(id) }
  const availableMaterials = !active || entry !== 'novel' ? [] : novel.materials.filter(asset => !localMaterialNode(asset, nodes, scope?.chapterId || scope?.projectId || ''))
  const visibleMaterials = availableMaterials.filter(asset => (!query || asset.name.toLowerCase().includes(query.toLowerCase())) && (category === 'all' || asset.kind === category || category === 'character' && asset.kind === 'ensemble'))
  const stages = guide?.stages.filter(stage => !batch || stage.batchId === batch.id) ?? []
  useEffect(() => {
    if (scriptId && !novelReady) { setSelectedId(scriptId); setPhase('prepare'); setProjectAsset(null) }
    else if (novelReady) { setSelectedId(null); setPhase(null); setProjectAsset(null) }
  }, [scriptId, novelReady])
  useEffect(() => { setNavigationTarget(active ? document.getElementById('production-stage-navigation') : null) }, [active])
  useEffect(() => {
    const element = root.current
    if (!element) return
    const measure = () => setAvailableWidth(element.clientWidth)
    measure(); const observer = new ResizeObserver(measure); observer.observe(element)
    return () => observer.disconnect()
  }, [])
  useEffect(() => {
    if (!active || !selected) return
    const state = useRFStore.getState()
    if (!state.nodes.some(node => node.id === selected.id) || (state.nodes.find(node => node.id === selected.id)?.selected && state.nodes.filter(node => node.selected).length === 1)) return
    useRFStore.setState({ nodes: state.nodes.map(node => ({ ...node, selected: node.id === selected.id })) })
  }, [active, selected?.id])
  useEffect(() => { if (!active) return; document.documentElement.dataset.productionStudio = 'true'; return () => { delete document.documentElement.dataset.productionStudio } }, [active])
  const toggleLibrary = () => setCollapsed((root.current?.querySelector('.production-library')?.clientWidth ?? 0) > 100)
  const resizeLibrary = (event: React.PointerEvent<HTMLDivElement>) => {
    const start = event.clientX, width = libraryWidth
    event.currentTarget.setPointerCapture(event.pointerId)
    const separator = event.currentTarget
    const move = (next: PointerEvent) => setLibraryWidth(Math.min(480, Math.max(200, width + next.clientX - start)))
    const end = () => { separator.removeEventListener('pointermove', move); separator.removeEventListener('pointerup', end); separator.removeEventListener('pointercancel', end) }
    separator.addEventListener('pointermove', move); separator.addEventListener('pointerup', end); separator.addEventListener('pointercancel', end)
  }
  const create = (kind: 'image' | 'video') => {
    try {
      requireWorkbenchScope()
      const id = `production-${crypto.randomUUID()}`
      const sourceData = nodes.find(node => node.id === sourceId)?.data
      const aspect = readString(sourceData?.aspect) || readString(sourceData?.videoSize)
      useRFStore.getState().addNode('taskNode', kind === 'image' ? '新图片资产' : '新分镜', { nodeId: id, kind, prompt: '', referenceImageMode: 'optional', workbenchBatchId: batch?.id ?? null, ...(aspect ? { aspect, ...(kind === 'video' ? { videoSize: aspect } : {}) } : {}) })
      setPhase(kind === 'image' ? 'assets' : 'shots'); setSelectedId(id)
    } catch (failure) { setError(failure instanceof Error ? failure.message : String(failure)) }
  }
  const startBatch = async () => {
    if (!scope || !guide || !batch) return
    try { await activateCreativeBatch(scope, guide, batch.id) } catch (failure) { setError(failure instanceof Error ? failure.message : String(failure)) }
  }
  const choosePhase = (value: ProductionPhase) => { setPhase(value); setSelectedId(null); setProjectAsset(null) }
  const openImport = () => { if (!entry) { setError('请先选择小说改编或视频复刻'); return }; if (scope) openProductionImport({ replica, scope, ...(guide ? { guide } : {}), ...(source?.id ? { sourceNodeId: source.id } : {}) }); else setError('请等待当前项目画布就绪后添加资料') }
  const referenceProjectAsset = () => {
    if (!projectAsset) return
    try {
      const current = requireWorkbenchScope()
      if (current.projectId !== scope?.projectId || current.chapterId !== (scope?.chapterId || null) || (current.chapterId || current.flowId) !== (scope?.chapterId || scope?.flowId)) throw new Error('画布已切换，请重新选择项目素材')
      const existing = localMaterialNode(projectAsset, useRFStore.getState().nodes, current.chapterId || current.projectId)
      if (existing) { selectItem(existing.id); return }
      const data = materialReferenceData(projectAsset, current.projectId)
      const id = `production-asset-${crypto.randomUUID()}`
      useRFStore.getState().addNode('taskNode', String(data.label), { ...data, nodeId: id })
      useUIStore.getState().setDirty(true); selectItem(id)
    } catch (failure: unknown) { setError(failure instanceof Error ? failure.message : String(failure)) }
  }
  const removeShot = (item: WorkbenchItem) => {
    if (useUIStore.getState().viewOnly) { setError('当前画布为只读，不能删除分镜'); return }
    try {
      const currentScope = requireWorkbenchScope()
      assertNoActiveDoubaoTransfer({ projectId: currentScope.projectId, episodeId: desktopCanvasId({ kind: currentScope.chapterId ? 'chapter' : 'flow', canvasId: currentScope.chapterId || currentScope.flowId || '' }), shotId: item.id }, doubaoState.store.getState().status?.transfers ?? [])
    } catch (failure) { setError(failure instanceof Error ? failure.message : String(failure)); return }
    const current = projectWorkbench(useRFStore.getState().nodes, useRFStore.getState().edges).find(entry => entry.id === item.id)
    if (!current) { setDeleting(null); return }
    if (current.busy || pendingIds.has(item.id)) { setError('请先结束这个分镜的生成任务，再删除分镜'); return }
    useRFStore.getState().deleteNode(item.id)
    if (useRFStore.getState().nodes.some(node => node.id === item.id)) { setError('该分镜已锁定，无法删除'); return }
    useUIStore.getState().setDirty(true); setSelectedId(null); setDeleting(null)
  }
  useEffect(() => { setDeleting(null) }, [scope?.projectId, scope?.flowId])
  return <section ref={root} className="production-studio" hidden={!active} aria-label="通用制作工作台" data-chat-open={chatOpen} data-library-collapsed={collapsed === null ? 'auto' : String(collapsed)} style={{ '--production-library-width': `${libraryWidth}px` } as React.CSSProperties}>
    {active && (navigationTarget ? createPortal(<nav className="production-phase-nav" aria-label="制作阶段">{PRODUCTION_PHASES.map(entry => <button type="button" key={entry.id} aria-current={phase === entry.id ? 'page' : undefined} onClick={() => choosePhase(entry.id)}>{entry.label}</button>)}</nav>, navigationTarget) : <header className="production-topbar"><nav className="production-phase-nav" aria-label="制作阶段">{PRODUCTION_PHASES.map(entry => <button type="button" key={entry.id} aria-current={phase === entry.id ? 'page' : undefined} onClick={() => choosePhase(entry.id)}>{entry.label}</button>)}</nav></header>)}
    <div className="production-contextbar">{!entry ? <div className="production-entry-choice" aria-label="选择制作类型"><button className="production-choose-novel" type="button" onClick={() => setEntryChoice('novel')}>小说改编</button><button className="production-choose-replica" type="button" onClick={() => setEntryChoice('replica')}>视频复刻</button></div> : replica ? <div className="production-batches" aria-label="复刻批次">{batches.map((entry, index) => {
      const ownedIds = new Set(guide?.stages.filter(stage => stage.batchId === entry.id).flatMap(stage => stage.nodeIds))
      const count = items.filter(item => ownedIds.has(item.id) && (item.busy || pendingIds.has(item.id))).length
      return <button type="button" key={entry.id} title={entry.title} aria-current={batch?.id === entry.id ? 'true' : undefined} onClick={() => { setBatchId(entry.id); setSelectedId(null) }}><span className="production-batch-index">{String(index + 1).padStart(2, '0')}</span><span className="production-batch-title">{entry.title}</span>{count > 0 && <small>{count} 个任务生成中</small>}</button>
    })}</div> : <NovelProductionNavigation entries={novel.entries} chapterId={scope?.chapterId} flowId={scope?.flowId} loading={novel.loading} switching={novel.switching} onSelect={id => { void novel.openChapter(id) }} onRefresh={novel.refresh} onCreate={novel.createEpisode} error={novel.error} canContinue={Boolean(scriptStage?.status === 'confirmed')} readOnly={readOnly}/>}{!readOnly && entry && <button type="button" className="production-add-batch" onClick={openImport}><IconPlus size={15}/>{replica ? guide ? '添加下一批' : '导入原片与资料' : '正文与资料'}</button>}{entry && !guide && !scope?.chapterId && <button type="button" className="production-change-entry" onClick={() => { setEntryChoice(null); setSelectedId(null); setProjectAsset(null) }}>切换类型</button>}</div>
    {(guideError || error || novel.error) && <Alert color="red" role="alert" withCloseButton onClose={() => setError('')}>{guideError || error || novel.error}</Alert>}
    {notice && <div className="production-notice" role="status">{notice}</div>}
    <div className="production-body">
      <aside className="production-library" aria-label="项目素材库">
        <header><h2>项目素材 <small>{library.length + (entry === 'novel' && libraryScope === 'project' ? availableMaterials.length : 0)}</small></h2><button type="button" aria-label={collapsed === true || (collapsed === null && availableWidth <= 1100) ? '展开素材库' : '收起素材库'} onClick={toggleLibrary}>{collapsed === true || (collapsed === null && availableWidth <= 1100) ? <IconLayoutSidebarLeftExpand size={17}/> : <IconLayoutSidebarLeftCollapse size={17}/>}</button></header>
        <div className="production-library-content"><label className="production-search"><IconSearch size={15}/><input placeholder="搜索素材…" aria-label="搜索项目素材" value={query} onChange={event => setQuery(event.target.value)}/></label>
          {entry === 'novel' && <div className="production-library-scope"><button className="production-library-current" type="button" aria-pressed={libraryScope === 'current'} onClick={() => setLibraryScope('current')}>{scope?.chapterId ? '本章使用' : '当前画布'}</button><button className="production-library-project" type="button" aria-pressed={libraryScope === 'project'} onClick={() => setLibraryScope('project')}>项目全部</button></div>}
          <div className="production-library-filters">{[{ id: 'all', label: '全部' }, ...(replica ? [{ id: 'source', label: '原片' }, { id: 'pet', label: '宠物' }] : []), { id: 'character', label: '人物' }, { id: 'scene', label: '场景' }, { id: 'prop', label: '道具' }].map(entry => <button type="button" key={entry.id} aria-pressed={category === entry.id} onClick={() => setCategory(entry.id)}>{entry.label}</button>)}</div>
          <ProductionScrollArea className="production-library-grid">{visibleLibrary.map(item => <ProductionAssetCard key={item.id} item={item} selected={!projectAsset && selected?.id === item.id} status={itemStatus(item, pendingIds)} caption={active && entry === 'novel' ? materialSourceCaption(nodes.find(node => node.id === item.id), novel.chapters, chapter?.chapterTitle) : undefined} onSelect={() => { if (sourceIds.has(item.id) && item.videoUrl) useUIStore.getState().openPreview({ kind: 'video', url: item.videoUrl, name: item.label }); else selectItem(item.id) }}/>) }{entry === 'novel' && libraryScope === 'project' && visibleMaterials.map(asset => <ProductionProjectAssetCard key={asset.id} asset={asset} source={projectAssetSource(asset, novel.chapters)} selected={projectAsset?.id === asset.id} onSelect={() => setProjectAsset(asset)}/>)}{!visibleLibrary.length && !(libraryScope === 'project' && visibleMaterials.length) && <p className="production-muted">{query ? '没有匹配的素材' : novel.loading ? '正在读取项目素材…' : replica ? '上传图片或拆解原片后，资产会出现在这里。' : '上传图片、引用项目资产，或通过miim准备人物、场景与道具。'}</p>}</ProductionScrollArea>
          <footer><button type="button" disabled={readOnly || uploading} onClick={() => upload.current?.click()}><IconUpload size={15}/>{uploading ? '上传中…' : '上传素材'}</button><button type="button" disabled={readOnly} onClick={() => create('image')}><IconPlus size={15}/>新建资产</button><small>与画布共用同一份素材</small></footer>
        </div>
      </aside>
      <div className="production-divider" role="separator" aria-label="调整素材库宽度" aria-orientation="vertical" tabIndex={0} onPointerDown={resizeLibrary} onKeyDown={event => { if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') { event.preventDefault(); setLibraryWidth(width => Math.min(480, Math.max(200, width + (event.key === 'ArrowLeft' ? -16 : 16)))) } }}/>
      <main className="production-main" aria-label="当前步骤作品区">
        {phase === 'prepare' && !guide && replica && <div className="production-intake-hint"><h2>把原片或正文交给miim</h2><p>原视频、产品图和资料可以一起添加，发送后在对话中查看。</p><button type="button" disabled={readOnly} onClick={openImport}>在miim中添加资料</button></div>}
        {phase === 'prepare' && guide && <div className="production-prepare-actions">{stages.map(stage => <details key={stage.id}><summary>{stage.title}</summary><p>{stage.summary || stage.purpose}</p></details>)}</div>}
        <div className="production-workspace">
          {phase === 'prepare' && entry === 'novel' ? <NovelPreparation items={outputs} selectedId={selected?.id ?? null} guide={guide} chapterTitle={chapter?.chapterTitle} readOnly={readOnly} onSelect={selectItem} onImport={openImport}/> : <ProductionShotList items={phase === 'delivery' ? outputs : shots} selectedId={selected?.id ?? null} pendingIds={pendingIds} readOnly={readOnly} loading={loading} onSelect={selectItem} onCreate={() => create('video')} onDelete={item => { if (item.hasResult || item.text.trim()) setDeleting(item); else removeShot(item) }}/>}
          <section className="production-inspector" aria-label="提示词与操作">
            {projectAsset ? <ProductionProjectAssetEditor asset={projectAsset} source={projectAssetSource(projectAsset, novel.chapters)} readOnly={readOnly} onReference={referenceProjectAsset}/> : editable && selected ? <ProductionEditor key={selected.id} item={selected} nodes={nodes} edges={edges} pending={pendingIds.has(selected.id)} run={run} onError={setError}/> : <div className="production-inspector-empty"><IconVideo size={32} stroke={1.2}/><h2>{entry ? '选择分镜或资产' : '选择制作类型'}</h2><p>{entry ? '在这里编辑参考图、提示词和生成参数。' : '从上方进入小说改编或视频复刻，继续使用当前画布。'}</p></div>}
          </section>
        </div>
      </main>
    </div>
    <input ref={upload} type="file" accept="image/*" multiple hidden onChange={event => { const files = Array.from(event.currentTarget.files ?? []); event.currentTarget.value = ''; if (!files.length) return; setUploading(true); void importReplicaPackage(files, imported => { useRFStore.getState().updateNodeData(imported.id, { workbenchBatchId: batch?.id ?? null }); setPhase('assets'); setSelectedId(imported.id) }).catch(failure => setError(failure instanceof Error ? failure.message : String(failure))).finally(() => setUploading(false)) }}/>
    <Modal opened={Boolean(deleting)} onClose={() => setDeleting(null)} title="删除这个分镜？" centered size="sm"><p>将从工作台和画布移除「{deleting?.label}」及它的连线。已保存的媒体文件仍保留在素材库。</p><div className="production-delete-actions"><button type="button" onClick={() => setDeleting(null)}>保留分镜</button><button type="button" className="production-delete-confirm" onClick={() => { if (deleting) removeShot(deleting) }}>删除分镜</button></div></Modal>
  </section>
}
