import { useModelOptionsState, findModelOptionByIdentifier } from '../../config/useModelOptions'
import { H3PromptPanel } from './H3PromptPanel'
import React, { useRef, useState } from 'react'
import { IconArrowUp, IconPlayerStop } from '@tabler/icons-react'
import type { Node, Edge } from '@xyflow/react'
import { useRFStore } from '../store'
import { useUIStore } from '../../ui/uiStore'
import { ProductionSettings } from './ProductionSettings'
import { ProductionImagePicker, ProductionReferenceEditor } from './ProductionReferenceEditor'
import { productionDocument, productionReferences, readString, resultVersions } from './productionModel'
import { DOUBAO_VIDEO_MODEL, isDoubaoDesktopModel, requestDoubaoVideoCancellation, requestDoubaoVideoGeneration } from '../../ui/doubao/doubaoVideoModel'
import { validateDoubaoDraft, buildDoubaoNodeDraft } from '../../ui/doubao/doubaoNodeDraft'
import { pickPrimaryImageFromNode } from '../nodes/taskNode/upstreamReferences'
import type { WorkbenchItem } from './workbenchModel'
import { requireWorkbenchScope } from './workbenchScope'
import { useWorkbenchViewStore } from './workbenchViewStore'
import { readVideoDurationSeconds } from '../../utils/videoDuration'
import { ProductionScrollArea } from './ProductionScrollArea'
import { DoubaoNodeTaskActions } from '../../ui/doubao/DoubaoTaskRecovery'
import { completedVideoUrl } from '../../../../../packages/schemas/jianying-selection'
import { importSelectedVideosToJianying } from '../../ui/desktop-media/exportJianying'
import {ProductionDoubaoPrompt} from './ProductionDoubaoPrompt'

export function focusProductionNode(id: string): void {
  const focus = (window as Window & { __tcFocusNode?: (id: string) => void }).__tcFocusNode
  if (!focus) throw new Error('画布尚未就绪，请稍后再定位')
  useWorkbenchViewStore.getState().setView('canvas')
  focus(id)
}

export function ProductionEditor({ item, nodes, edges, pending, run, onError }: { item: WorkbenchItem; nodes: Node[]; edges: Edge[]; pending: boolean; run: (ids: string[]) => Promise<void>; onError: (error: string) => void }): JSX.Element | null {
  const node = nodes.find(entry => entry.id === item.id)
  const videoCatalog = useModelOptionsState('video')
  const selectedModel = findModelOptionByIdentifier(videoCatalog.options, readString(node?.data.videoModel))
  const metadata = selectedModel?.meta
  const h3 = metadata !== null && typeof metadata === 'object' && 'provider' in metadata && metadata.provider === 'autodl'
  const h3Scope = useUIStore(state => state.currentChapter?.chapterId ? `chapter:${state.currentChapter.chapterId}` : `flow:${state.currentFlow.id || ''}`)
  const cancellationSupported = !(metadata && typeof metadata === 'object' && 'cancelSupported' in metadata && metadata.cancelSupported === false)
  const viewOnly = useUIStore(state => state.viewOnly)
  const readOnly = viewOnly || node?.data.readOnly === true
  const [reuse, setReuse] = useState(false)
  const lock = useRef(false)
  if (!node) return null
  const video = item.category === 'video' || item.category === 'final'
  const image = ['image', 'imageEdit', 'storyboard'].includes(item.kind) || ['character', 'scene', 'prop'].includes(item.category)
  const busy = item.busy || pending
  const patch = (value: Record<string, unknown>) => {
    if (readOnly) return
    useRFStore.getState().updateNodeData(node.id, value)
  }
  const execute = async () => {
    if (lock.current || busy || readOnly) return
    lock.current = true
    try {
      requireWorkbenchScope()
      const current = useRFStore.getState().nodes.find(entry => entry.id === item.id)
      if (!current || !readString(current.data.prompt).trim()) throw new Error('请先填写生成提示词')
      if (video && isDoubaoDesktopModel(current.data.videoModel)) {
        validateDoubaoDraft(buildDoubaoNodeDraft(item.id, useRFStore.getState().nodes, useRFStore.getState().edges))
        requestDoubaoVideoGeneration(item.id)
      } else {
        if (!readString(current.data[video ? 'videoModel' : 'imageModel'])) throw new Error('请先选择生成模型')
        patch({ count: 1, runCount: 1 })
        await run([item.id])
      }
    } catch (error) { onError(error instanceof Error ? error.message : String(error)) }
    finally { lock.current = false }
  }
  const cancel = () => {
    if (!cancellationSupported) { onError('AutoDL 未提供取消接口，原任务继续查询并保存结果'); return }
    if (video && isDoubaoDesktopModel(node.data.videoModel)) requestDoubaoVideoCancellation(node.id)
    else { useRFStore.getState().cancelNode(node.id); useRFStore.getState().setNodeStatus(node.id, 'error', { lastError: '任务已取消' }) }
  }
  const useExisting = (source: Node) => {
    const url = pickPrimaryImageFromNode(source)
    const current = useRFStore.getState().nodes.find(entry => entry.id === item.id)
    if (!url || !current) return
    const versions: unknown[] = Array.isArray(current.data.imageResults) ? [...current.data.imageResults] : []
    let index = versions.findIndex(entry => entry && typeof entry === 'object' && (entry as Record<string, unknown>).url === url)
    if (index < 0) { index = versions.length; versions.push({ url, sourceNodeId: source.id, name: readString(source.data.label) }) }
    patch({ imageUrl: url, imageResults: versions, imagePrimaryIndex: index, status: 'success', lastError: null })
    setReuse(false)
  }
  const versions = resultVersions(node, video ? 'video' : 'image')
  const document = productionDocument(node.data, item.text)
  const editingMedia = image || video
  const editorValue = editingMedia ? readString(node.data.prompt) : document.value
  const references = image || video ? productionReferences(nodes, edges, item.id) : []
  const generateFooter = (image || video) ? <footer className="production-generate">{item.error ? <p className="production-error production-run-status" role="alert">{item.error}</p> : busy && node.data.doubaoMessage ? <p className="production-run-status" role="status">{readString(node.data.doubaoMessage)}</p> : null}<small>{references.length} 张参考图 · {video ? `${readVideoDurationSeconds(node.data, 15)} 秒 · ` : ''}{readString(video ? node.data.videoSize || node.data.aspect : node.data.aspect) || '未选择画幅'}</small>{<button type="button" className={busy ? 'production-stop' : 'production-primary'} disabled={readOnly || busy && !cancellationSupported} title={busy && !cancellationSupported ? "AutoDL 未提供取消接口，任务结果会继续接收保存" : undefined} onClick={busy ? cancel : () => { void execute() }}>{busy ? <IconPlayerStop size={17}/> : <IconArrowUp size={17}/>} {busy ? !cancellationSupported ? '生成中（不支持取消）' : node.data.status === 'queued' ? '取消排队' : '取消当前任务' : video ? '生成视频' : '生成图片'}</button>}</footer> : null
  return <aside className="production-editor" aria-label="当前项编辑器">
    <ProductionScrollArea className="production-editor-scroll">
      <div className="production-editor-selection"><strong title={item.label}>{item.label}</strong><span>{video ? '视频分镜' : image ? '图片资产' : '内容'}</span></div>
      {image && <div className="production-reuse"><button type="button" disabled={readOnly || busy} onClick={() => setReuse(true)}>直接使用已有图片</button><small>无需生成，也可以继续制作视频</small></div>}
      {(image || video) && <ProductionReferenceEditor node={node} nodes={nodes} edges={edges} disabled={readOnly} patch={patch} onError={onError}/>}
      <div className="production-editor-work" data-document={!editingMedia}>
        {video&&isDoubaoDesktopModel(node.data.videoModel)?<ProductionDoubaoPrompt node={node} nodes={nodes} readOnly={readOnly||busy}/>:<label className="production-prompt"><span>{editingMedia ? '生成提示词' : '内容'}<small>{editorValue.length} 字</small></span><textarea className="production-soft-scroll" aria-label={editingMedia ? '生成提示词' : '编辑内容'} readOnly={readOnly || !editingMedia && !document.field} value={editorValue} placeholder="写下当前项的内容与要求…" onChange={event => { const field = editingMedia ? 'prompt' : document.field; if (field) patch({ [field]: event.target.value }) }}/></label>}
        <div className="production-editor-side">
          {video && h3 && <H3PromptPanel nodeId={node.id} data={node.data} scopeKey={h3Scope} disabled={readOnly || busy} showAction/>}
          {(image || video) && <ProductionSettings data={node.data} video={video} disabled={readOnly} patch={patch} onError={onError}/>}
          {busy && <p className="production-muted">任务已提交。这里的编辑用于下次生成，当前任务使用提交时的内容。</p>}
          {generateFooter}
          {video && completedVideoUrl(node) && <button type="button" className="production-primary" onClick={() => { void importSelectedVideosToJianying([node.id]) }}>导入剪映草稿</button>}
          {!busy && video && node.data.videoModel === DOUBAO_VIDEO_MODEL && <DoubaoNodeTaskActions nodeId={node.id} transferId={node.data.doubaoTransferId} disabled={readOnly}/>}
        </div>
      </div>
      {versions.length > 0 && <details className="production-history"><summary>结果版本 · {versions.length}</summary>{versions.map(version => <button type="button" key={`${version.index}:${version.url}`} aria-pressed={node.data[`${video ? 'video' : 'image'}PrimaryIndex`] === version.index} disabled={readOnly} onClick={() => patch({ [`${video ? 'video' : 'image'}PrimaryIndex`]: version.index, [`${video ? 'video' : 'image'}Url`]: version.url })}>版本 {version.index + 1}<span>设为当前预览</span></button>)}</details>}
      {Array.isArray(node.data.logs) && node.data.logs.length > 0 && <details className="production-history"><summary>执行记录</summary><pre>{node.data.logs.map((entry: unknown) => typeof entry === 'string' ? entry : JSON.stringify(entry)).join('\n')}</pre></details>}
      {item.error && !(image || video) && <p className="production-error" role="alert">{item.error}</p>}
    </ProductionScrollArea>
    <ProductionImagePicker opened={reuse} onClose={() => setReuse(false)} nodes={nodes.filter(entry => entry.id !== item.id)} onPick={useExisting} onError={onError}/>
  </aside>
}
