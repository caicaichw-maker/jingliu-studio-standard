import React, { useRef, useState } from 'react'
import { Modal } from '@mantine/core'
import { IconArrowLeft, IconArrowRight, IconPlus, IconUpload, IconX } from '@tabler/icons-react'
import type { Node, Edge } from '@xyflow/react'
import { useRFStore } from '../store'
import { productionReferences, readString, stringIds, removeProductionReference, type ProductionReference } from './productionModel'
import { pickPrimaryImageFromNode, replicaReplacementImageNodeIds } from '../nodes/taskNode/upstreamReferences'
import { readReferenceImageDescriptions } from '../nodes/taskNode/referenceImageDescriptions'
import { importReplicaPackage } from './replicaImport'

export function ProductionReferenceEditor({ node, nodes, edges, disabled, patch, onError }: { node: Node; nodes: Node[]; edges: Edge[]; disabled: boolean; patch: (patch: Record<string, unknown>) => void; onError: (error: string) => void }): JSX.Element {
  const references = productionReferences(nodes, edges, node.id)
  const [picking, setPicking] = useState(false)
  const [editing, setEditing] = useState<string | null>(null)
  const remove = (ref: ProductionReference) => {
    const current = useRFStore.getState()
    const next = removeProductionReference(current.nodes, current.edges, node.id, ref)
    patch(next.patch)
    useRFStore.setState({ edges: next.edges })
  }
  const add = (source: Node) => {
    const current = useRFStore.getState()
    const data = current.nodes.find(entry => entry.id === node.id)?.data ?? {}
    const alternatives = current.nodes.filter(entry => replicaReplacementImageNodeIds(entry, current.nodes).includes(source.id)).map(entry => entry.id)
    const replacements = replicaReplacementImageNodeIds(source, current.nodes)
    const deselect = [...new Set([...alternatives, ...replacements])]
    patch({ referenceImageMode: 'optional', referenceImageNodeIds: [...new Set([...stringIds(data.referenceImageNodeIds).filter(id => !deselect.includes(id)), source.id])],
      excludedReferenceImageNodeIds: [...new Set([...stringIds(data.excludedReferenceImageNodeIds).filter(id => id !== source.id), ...deselect])],
      upstreamReferenceOrder: [...new Set([...stringIds(data.upstreamReferenceOrder).filter(id => !deselect.includes(id)), source.id])] })
    useRFStore.setState(state => ({ edges: [...state.edges.filter(edge => edge.target !== node.id || !deselect.includes(edge.source)),
      ...(state.edges.some(edge => edge.target === node.id && edge.source === source.id) ? [] : [{ id: `production-ref:${source.id}:${node.id}`, source: source.id, target: node.id, data: { executionRole: 'reference_only' } }])] }))
    setPicking(false)
  }
  const move = (index: number, delta: number) => {
    const ordered = references.filter(ref => ref.nodeId).map(ref => ref.nodeId!)
    const actual = ordered.indexOf(references[index].nodeId ?? '')
    if (actual < 0 || actual + delta < 0 || actual + delta >= ordered.length) return
    ;[ordered[actual], ordered[actual + delta]] = [ordered[actual + delta], ordered[actual]]
    patch({ upstreamReferenceOrder: ordered, referenceImageNodeIds: ordered })
  }
  const description = (ref: ProductionReference, field: 'name' | 'usage', value: string) => {
    if (!ref.nodeId) return
    const descriptions = readReferenceImageDescriptions(useRFStore.getState().nodes.find(entry => entry.id === node.id)?.data.referenceImageDescriptions)
    patch({ referenceImageDescriptions: { ...descriptions, [ref.nodeId]: { ...descriptions[ref.nodeId], name: ref.name, usage: ref.usage, [field]: value } } })
  }
  return <section className="production-references" aria-label="本次参考图">
    <header><h3>参考素材 <small>{references.length} 张</small></h3><button type="button" disabled={disabled} onClick={() => setPicking(true)}><IconPlus size={14}/>添加</button></header>
    <div className="production-ref-strip">{references.map((ref, index) => <div className="production-ref" key={ref.id}>
      <button type="button" className="production-ref__image" title="编辑名称、用途与顺序" onClick={() => setEditing(editing === ref.id ? null : ref.id)}><img src={ref.url} alt={ref.name}/><span>{index + 1}</span></button>
      <button type="button" className="production-ref__remove" aria-label={`删除参考图${index + 1}`} disabled={disabled} onClick={() => remove(ref)}><IconX size={12}/></button>
      <small title={ref.name}>{ref.name || `参考图${index + 1}`}</small>
    </div>)}<button type="button" className="production-ref-add" aria-label="添加参考图片" disabled={disabled} onClick={() => setPicking(true)}><IconPlus size={20}/></button></div>
    {!references.length && <p className="production-muted">参考图可不选，按文字生成。</p>}
    {references.some(ref => ref.id === editing) && references.filter(ref => ref.id === editing).map(ref => <div className="production-ref-detail" key={ref.id}>
      <input aria-label="参考图名称" value={ref.name} disabled={disabled || !ref.nodeId} onChange={event => description(ref, 'name', event.target.value)}/>
      <input aria-label="参考图用途" placeholder="用途（可选）" value={ref.usage} disabled={disabled || !ref.nodeId} onChange={event => description(ref, 'usage', event.target.value)}/>
      <div><button type="button" disabled={disabled} onClick={() => move(references.indexOf(ref), -1)}><IconArrowLeft size={14}/>前移</button><button type="button" disabled={disabled} onClick={() => move(references.indexOf(ref), 1)}>后移<IconArrowRight size={14}/></button><button type="button" disabled={disabled} onClick={() => setPicking(true)}>选择原图 / 其他版本</button></div>
    </div>)}
    <p className="production-muted">仅提交这里显示的图片，删除后不会自动回补。</p>
    <ProductionImagePicker opened={picking} onClose={() => setPicking(false)} nodes={nodes.filter(entry => entry.id !== node.id)} onPick={add} onError={onError}/>
  </section>
}

export function ProductionImagePicker({ opened, onClose, nodes, onPick, onError }: { opened: boolean; onClose: () => void; nodes: Node[]; onPick: (node: Node) => void; onError: (message: string) => void }): JSX.Element {
  const [query, setQuery] = useState(''), [uploading, setUploading] = useState(false)
  const input = useRef<HTMLInputElement>(null)
  const images = nodes.filter(node => pickPrimaryImageFromNode(node) && (!query || readString(node.data.label).toLowerCase().includes(query.toLowerCase())))
  return <Modal opened={opened} onClose={onClose} title="选用项目图片" size="lg" centered>
    <div className="production-picker"><input placeholder="搜索图片名称" aria-label="搜索可用图片" value={query} onChange={event => setQuery(event.target.value)}/><button type="button" disabled={uploading} onClick={() => input.current?.click()}><IconUpload size={15}/>{uploading ? '正在上传…' : '上传图片'}</button></div>
    <div className="production-picker-grid">{images.map(node => <button type="button" key={node.id} onClick={() => onPick(node)}><img src={pickPrimaryImageFromNode(node)} alt=""/><strong>{readString(node.data.label) || '未命名图片'}</strong><small>{node.data.replicaAssetRole ? '资产当前版本' : '上传原图 / 项目图片'}</small></button>)}</div>
    {!images.length && <p>还没有可用图片，请上传图片或先生成资产。</p>}
    <input type="file" accept="image/*" ref={input} hidden onChange={event => {
      const files = Array.from(event.currentTarget.files ?? []); event.currentTarget.value = ''; if (!files.length) return
      setUploading(true)
      void importReplicaPackage(files, imported => { const node = useRFStore.getState().nodes.find(entry => entry.id === imported.id); if (node) onPick(node) }).catch(error => onError(error instanceof Error ? error.message : String(error))).finally(() => setUploading(false))
    }}/>
  </Modal>
}
