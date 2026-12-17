import type { Edge, Node } from '@xyflow/react'
import { isWorkbenchNodeBusy } from '../canvas/workbench/workbenchModel'
import { readVideoClipRunId } from '../canvas/videoClipCanvasFacts'
import { useRFStore } from '../canvas/store'
import { useUIStore } from '../ui/uiStore'
import { collectNodeReferenceImageUrls, readNodeFirstFrameUrl } from '../runner/nodeReferenceInputs'
import { projectStudioEpisodeData, type StudioShotRow } from './studioProjectData'
import { buildShotPromptUpdatePatch } from './studioDoubaoPromptUtils'
import { makeReferenceEdge, MAX_SHOT_REFERENCES } from './studioShotActions'

export type BatchOperation =
  | { kind: 'prompt'; mode: 'replace' | 'append' | 'delete'; find: string; text: string }
  | { kind: 'refs'; mode: 'add' | 'swap' | 'remove'; from: string; ids: string[] }

type Graph = { nodes: Node[]; edges: Edge[] }
type Fields = Record<string, unknown>
type Patch = { id: string; before: Fields; after: Fields; links?: { before: Edge[]; after: Edge[]; positions: number[] } }
export type BatchUndo = { scope: string; patches: Patch[]; label: string }
export type BatchRow = {
  id: string; index: number; title: string; reason: string
  before: string; after: string; oldRefs: string[]; newRefs: string[]
}
export type ShotBatch = { rows: BatchRow[]; operation: BatchOperation; scope: string; assets: string }
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b)
const strings = (value: unknown) => Array.isArray(value) ? value.filter((v): v is string => typeof v === 'string') : []

function editBlocker(data: Fields, prompt: boolean): string {
  if (data.generationLocked === true) return '分镜已锁定'
  if (data.readOnly === true) return '分镜只读'
  if (isWorkbenchNodeBusy(data.status)) return '正在生成'
  if (prompt && readVideoClipRunId(data)) return '请通过原任务修订提示词'
  return ''
}

function previewRow(shot: StudioShotRow, data: Fields, op: BatchOperation, urls: Map<string, string | null>): BatchRow {
  const row = { id: shot.id, index: shot.index, title: shot.title, reason: '',
    before: shot.prompt, after: shot.prompt, oldRefs: shot.refIds, newRefs: shot.refIds }
  const reason = editBlocker(data, op.kind === 'prompt')
  if (reason) return { ...row, reason }
  if (op.kind === 'prompt') {
    if (op.mode === 'append') {
      if (!op.text.trim()) return { ...row, reason: '请输入追加内容' }
      row.after = [shot.prompt.trimEnd(), op.text.trim()].filter(Boolean).join('\n')
    } else {
      if (!op.find) return { ...row, reason: '请输入查找内容' }
      if (!shot.prompt.includes(op.find)) return { ...row, reason: '未匹配' }
      if (op.mode === 'replace' && !op.text.trim()) return { ...row, reason: '请输入替换内容' }
      row.after = shot.prompt.split(op.find).join(op.mode === 'delete' ? '' : op.text).trim()
    }
    if (!row.after) row.reason = '不能清空提示词'
    else if (row.after === row.before) row.reason = '内容相同'
    return row
  }
  if (!op.ids.length || (op.mode === 'swap' && !op.from)) return { ...row, reason: '请选择资产' }
  if (op.ids.some(id => !urls.has(id))) return { ...row, reason: '资产已移除' }
  const ids = new Set(op.ids)
  if (op.mode === 'swap') {
    if (!shot.refIds.includes(op.from)) return { ...row, reason: '未使用原图' }
    if (shot.refIds.includes(op.ids[0])) return { ...row, reason: '已绑定目标图' }
    row.newRefs = shot.refIds.map(id => id === op.from ? op.ids[0] : id)
  } else if (op.mode === 'remove') {
    row.newRefs = shot.refIds.filter(id => !ids.has(id))
  } else {
    row.newRefs = [...new Set([...shot.refIds, ...op.ids])]
  }
  if (same(row.oldRefs, row.newRefs)) return { ...row, reason: op.mode === 'remove' ? '未使用所选图' : '已绑定' }
  const removed = row.oldRefs.filter(id => !row.newRefs.includes(id))
  const direct = collectNodeReferenceImageUrls(data, Number.MAX_SAFE_INTEGER)
  if (removed.some(id => data.firstFrameFromNodeId === id || data.lastFrameFromNodeId === id ||
    direct.includes(urls.get(id) ?? ''))) return { ...row, reason: '同时用作首尾帧或独立附件，请单独处理' }
  const inputs = new Set([...direct, readNodeFirstFrameUrl(data)].filter(Boolean))
  for (const id of row.newRefs) inputs.add(urls.get(id) || id)
  if (row.newRefs.length > MAX_SHOT_REFERENCES || inputs.size > MAX_SHOT_REFERENCES) {
    row.reason = '超过 ' + MAX_SHOT_REFERENCES + ' 张上限'
  }
  return row
}

export function previewBatch(graph: Graph, scope: string, ids: string[], operation: BatchOperation): ShotBatch {
  const selected = new Set(ids)
  const { assets, shots } = projectStudioEpisodeData(graph.nodes, graph.edges)
  const urls = new Map(assets.map(a => [a.id, a.imageUrl]))
  const nodes = new Map(graph.nodes.map(node => [node.id, node]))
  const rows = shots.filter(shot => selected.has(shot.id))
    .map(shot => previewRow(shot, nodes.get(shot.id)?.data ?? {}, operation, urls))
  const involved = new Set(rows.flatMap(row => [...row.oldRefs, ...row.newRefs]))
  return { scope, operation, rows, assets: operation.kind === 'refs'
    ? JSON.stringify(assets.filter(a => involved.has(a.id)).map(a => [a.id, a.name, a.imageUrl])) : '' }
}

export function referencePatch(node: Node, row: Pick<BatchRow, 'id' | 'oldRefs' | 'newRefs'>, graph: Graph): Pick<Patch, 'links' | 'after'> {
  const old = new Set(row.oldRefs)
  const order = row.newRefs
  const added = order.filter(id => !old.has(id))
  const removed = row.oldRefs.filter(id => !order.includes(id))
  const before = graph.edges.filter(e => e.target === row.id && old.has(e.source))
  const after = before.filter(e => !removed.includes(e.source))
  for (const id of added) {
    const edge = makeReferenceEdge(row.id, id)
    if (graph.edges.some(e => e.id === edge.id)) throw new Error('参考图连接已变化，请刷新预览。')
    after.push(edge)
  }
  const fields: Fields = { referenceImageMode: 'optional' }
  for (const key of ['referenceImageNodeIds', 'upstreamReferenceOrder']) {
    const extra = strings(node.data[key]).filter(id => !old.has(id) && !order.includes(id))
    fields[key] = [...order, ...extra]
  }
  const excluded = strings(node.data.excludedReferenceImageNodeIds)
  if (added.some(id => excluded.includes(id))) fields.excludedReferenceImageNodeIds = excluded.filter(id => !added.includes(id))
  const positions = before.map(edge => graph.edges.indexOf(edge))
  return { after: fields, links: { before, after, positions } }
}

export function buildShotFix(graph: Graph, scope: string, original: StudioShotRow, text: string): BatchUndo {
  const current = projectStudioEpisodeData(graph.nodes, graph.edges).shots.find(s => s.id === original.id)
  if (!current || !same(current, original)) throw Error('分镜或视频版本已变化，请重新诊断。')
  if (!text.trim() || text.trim() === original.prompt.trim()) throw Error('提示词没有变化。')
  const plan = previewBatch(graph, scope, [original.id], { kind: 'prompt', mode: 'replace', find: original.prompt, text })
  if (plan.rows[0]?.reason) throw Error(plan.rows[0].reason)
  return buildBatch(graph, plan)
}

export function buildBatch(graph: Graph, preview: ShotBatch): BatchUndo {
  const { scope, operation, rows } = preview
  if (!same(preview, previewBatch(graph, scope, rows.map(r => r.id), operation))) {
    throw new Error('分镜或资产已变化，请重新预览。')
  }
  const nodes = new Map(graph.nodes.map(n => [n.id, n]))
  const patches: Patch[] = []
  for (const row of rows) {
    if (row.reason) continue
    const node = nodes.get(row.id)
    if (!node || node.data.kind !== 'video') throw new Error('分镜已变化，请重新预览。')
    const update = operation.kind === 'refs' ? referencePatch(node, row, graph)
      : { after: buildShotPromptUpdatePatch(row.after) }
    const before = Object.fromEntries(Object.keys(update.after).map(k => [k, node.data[k]]))
    patches.push({ id: row.id, before, ...update })
  }
  if (!patches.length) throw new Error('没有可应用的修改。')
  return { scope, patches, label: operation.kind === 'refs' ? '参考图' : '提示词' }
}

// 只写本批涉及的字段和图片连线。保留生成回填、版本、台词、非图片输入和其他镜头的手工修改。
export function patchBatch(graph: Graph, batch: BatchUndo, reverse: boolean): Graph {
  const patches = new Map(batch.patches.map(p => [p.id, p]))
  const nodeIds = new Set(graph.nodes.map(n => n.id))
  const remove = new Set<string>()
  const insertions: { index: number; edge: Edge }[] = []
  const conflict = () => { throw new Error('相关分镜已被修改或移除，已停止操作，保留当前内容。') }
  const nodes = graph.nodes.map(node => {
    const patch = patches.get(node.id)
    if (!patch) return node
    patches.delete(node.id)
    if (node.data.kind !== 'video') conflict()
    const data = { ...node.data }
    const expected = reverse ? patch.after : patch.before
    const next = reverse ? patch.before : patch.after
    for (const key of Object.keys(expected)) {
      if (!same(data[key], expected[key])) conflict()
      if (next[key] === undefined) delete data[key]
      else data[key] = next[key]
    }
    if (patch.links) {
      const current = reverse ? patch.links.after : patch.links.before
      const target = reverse ? patch.links.before : patch.links.after
      const sources = new Set([...current, ...target].map(e => e.source))
      const actual = graph.edges.filter(e => e.target === node.id && sources.has(e.source))
      if (!same(actual, current) || target.some(e => !nodeIds.has(e.source))) conflict()
      for (const e of current) remove.add(e.id)
      target.forEach((edge, i) => insertions.push({
        edge, index: reverse ? patch.links!.positions[i] : Number.MAX_SAFE_INTEGER,
      }))
    }
    return { ...node, data }
  })
  if (patches.size) conflict()
  const edges = remove.size || insertions.length ? graph.edges.filter(e => !remove.has(e.id)) : graph.edges
  const occupied = new Set(edges.map(e => e.id))
  for (const { index, edge } of insertions.sort((a, b) => a.index - b.index)) {
    if (occupied.has(edge.id)) conflict()
    occupied.add(edge.id)
    edges.splice(index, 0, edge)
  }
  return { nodes, edges }
}

export async function saveBatch(batch: BatchUndo, reverse: boolean, persist: () => Promise<number>): Promise<void> {
  const graph = useRFStore.getState()
  if (graph.graphProvenanceKey !== batch.scope) throw new Error('剧集已切换，请重新选择分镜。')
  const nodes = new Map(graph.nodes.map(n => [n.id, n]))
  for (const patch of batch.patches) {
    const blocked = editBlocker(nodes.get(patch.id)?.data ?? {}, !patch.links)
    if (blocked) throw new Error('操作已停止，' + blocked + '。')
  }
  const updated = patchBatch(graph, batch, reverse)
  useRFStore.setState(updated)
  useUIStore.setState({ isDirty: true })
  try {
    await persist()
  } catch (cause: unknown) {
    const latest = useRFStore.getState()
    if (latest.graphProvenanceKey !== batch.scope) throw new Error('已切换剧集，请返回原集核对保存状态。')
    const rollback = patchBatch(latest, batch, !reverse)
    useRFStore.setState(rollback)
    useUIStore.setState({ isDirty: true })
    try {
      await persist()
    } catch {
      throw new Error('保存失败，已还原本地内容。请检查连接后重试，并核对保存状态。')
    }
    throw new Error('保存失败，已恢复修改前的内容。' + (cause instanceof Error ? cause.message : '请重试。'))
  }
}
