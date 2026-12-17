import React from 'react'
import { Modal } from '@mantine/core'
import { IconArrowRight, IconCheck, IconPhoto, IconSearch } from '@tabler/icons-react'
import { MAX_SHOT_REFERENCES } from './studioShotActions'
import { useRFStore } from '../canvas/store'
import type { StudioAssetCard } from './studioProjectData'
import { buildBatch, previewBatch, saveBatch, type BatchOperation, type BatchUndo, type ShotBatch } from './studioShotBatch'
import './studioShotBatch.css'

type Props = {
  scope: string
  selected: string[]
  assets: StudioAssetCard[]
  kind: BatchOperation['kind']
  persist: () => Promise<number>
  onSaved: (batch: BatchUndo) => void
  onClose: () => void
}

const typeName = { character: '角色', scene: '场景', prop: '道具' }

function AssetPicker({ assets, ids, label, single, onSelect }: {
  assets: StudioAssetCard[]; ids: string[]; label: string; single: boolean; onSelect: (ids: string[]) => void
}) {
  const [query, setQuery] = React.useState('')
  const list = assets.filter(a => (typeName[a.type] + a.name).toLowerCase().includes(query.trim().toLowerCase()))
  return <div className="jls-batch-picker" role="group" aria-label={label}>
    <div className="jls-batch-heading"><strong>{label}</strong><span>已选 {ids.length}</span></div>
    <label className="jls-batch-search">
      <IconSearch size={14} />
      <input type="search" aria-label={'搜索' + label} placeholder="搜索名称、角色、场景或道具" value={query} onChange={e => setQuery(e.target.value)} />
    </label>
    <div className="jls-batch-assets jls-scroll">
      {list.map(asset => {
        const active = ids.includes(asset.id)
        return <button type="button" key={asset.id} data-asset={asset.id} aria-pressed={active}
          title={asset.name} onClick={() => onSelect(active ? ids.filter(id => id !== asset.id) : single ? [asset.id] : [...ids, asset.id])}>
          {asset.imageUrl ? <img src={asset.imageUrl} alt="" loading="lazy" /> : <IconPhoto size={22} />}
          <span>{asset.name}<small>{typeName[asset.type]}{!asset.imageUrl && ' · 缺图'}</small></span>
          {active && <IconCheck size={16} />}
        </button>
      })}
      {!list.length && <p className="jls-muted">没有符合条件的资产</p>}
    </div>
  </div>
}

function PromptDiff({ before, after }: { before: string; after: string }) {
  let head = 0, tail = 0
  const limit = Math.min(before.length, after.length)
  while (head < limit && before[head] === after[head]) head++
  while (tail < limit - head && before[before.length - 1 - tail] === after[after.length - 1 - tail]) tail++
  const [expanded, setExpanded] = React.useState(false)
  const clipped = head > 54 || tail > 54
  const context = (part: string) => expanded || !clipped ? part : part.replace(/\s*\n\s*/g, ' ')
  const content = (text: string) => {
    const end = text.length - tail
    return <>
      {!expanded && head > 54 && '…'}
      {context(text.slice(expanded ? 0 : Math.max(0, head - 54), head))}
      <mark>{text.slice(head, end)}</mark>
      {context(text.slice(end, expanded ? undefined : end + 54))}
      {!expanded && tail > 54 && '…'}
    </>
  }
  return <>
    <div className="jls-batch-diff"><span>原文</span><div>{content(before)}</div></div>
    <div className="jls-batch-diff" data-new><span>改为</span><div>{content(after)}</div></div>
    {clipped && <button type="button" className="jls-link-btn" onClick={() => setExpanded(!expanded)}>
      {expanded ? '收起' : '展开全文'}
    </button>}
  </>
}

export function StudioShotBatchDialog({ scope, selected, assets, kind, persist, onSaved, onClose }: Props) {
  const [op, setOp] = React.useState<BatchOperation>(() => kind === 'prompt'
    ? { kind, mode: 'replace', find: '', text: '' } : { kind, mode: 'add', from: '', ids: [] })
  const [preview, setPreview] = React.useState<ShotBatch | null>(null)
  const [saving, setSaving] = React.useState(false)
  const [error, setError] = React.useState('')
  const changed = preview?.rows.filter(r => !r.reason) ?? []
  const skipped = preview?.rows.filter(r => r.reason) ?? []
  const assetMap = new Map(assets.map(a => [a.id, a]))
  const update = (operation: BatchOperation) => {
    setOp(operation)
    setPreview(null)
    setError('')
  }
  const canPreview = op.kind === 'prompt'
    ? (op.mode === 'append' || Boolean(op.find)) && (op.mode === 'delete' || Boolean(op.text.trim()))
    : op.ids.length > 0 && (op.mode !== 'swap' || Boolean(op.from && op.from !== op.ids[0]))
  function inspect() {
    setError('')
    const graph = useRFStore.getState()
    if (!scope || graph.graphProvenanceKey !== scope) return setError('请等待当前剧集加载完成。')
    const result = previewBatch(graph, scope, selected, op)
    if (result.rows.length !== selected.length) return setError('分镜已变化，请重新选择。')
    setPreview(result)
  }
  async function apply() {
    if (!preview || saving || !changed.length) return
    setSaving(true)
    try {
      const batch = buildBatch(useRFStore.getState(), preview)
      await saveBatch(batch, false, persist)
      onSaved(batch)
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : '操作失败，请重试。')
      setPreview(null)
    } finally {
      setSaving(false)
    }
  }
  const refStrip = (ids: string[], compare: string[], label: string) => (
    <div className="jls-batch-diff" data-new={label === '改为' || undefined}><span>{label}</span>
      <div className="jls-batch-strip">
        {!ids.length && '无参考图'}
        {ids.map((id, i) => {
          const asset = assetMap.get(id)
          return <span key={id} data-changed={!compare.includes(id)}>
            {asset?.imageUrl && <img src={asset.imageUrl} alt="" />}
            {i + 1} · {asset?.name ?? id}{!asset?.imageUrl && '（缺图）'}
          </span>
        })}
      </div>
    </div>
  )
  return <Modal opened centered size="min(1050px, 95vw)" title={kind === 'prompt' ? '批量修改提示词' : '批量管理参考图'}
    closeOnClickOutside={false} closeOnEscape={!saving} withCloseButton={!saving} onClose={() => !saving && onClose()}>
    <div className="jls-batch-dialog">
      <div className="jls-batch-grid">
        <fieldset className="jls-batch-form jls-scroll" disabled={saving}>
          <div className="jls-batch-heading"><strong>已选 {selected.length} 镜</strong><span>本集分镜</span></div>
          {op.kind === 'prompt' ? <>
            <div className="jls-seg-track">
              {(['replace', 'append', 'delete'] as const).map((mode, i) =>
                <button type="button" className="jls-seg-tab" key={mode} data-active={mode === op.mode}
                  onClick={() => update({ ...op, mode })}>{['查找替换', '统一追加', '删除内容'][i]}</button>)}
            </div>
            {op.mode !== 'append' && <label>{op.mode === 'delete' ? '删除以下文字' : '查找'}
              <textarea className="jls-textarea" rows={3} value={op.find} aria-label="查找内容"
                placeholder="按原文匹配，支持多行" onChange={e => update({ ...op, find: e.target.value })} />
            </label>}
            {op.mode !== 'delete' && <label>{op.mode === 'append' ? '在末尾另起一行' : '替换为'}
              <textarea className="jls-textarea" rows={5} value={op.text} aria-label="新内容"
                placeholder="输入要写入的文字" onChange={e => update({ ...op, text: e.target.value })} />
            </label>}
            <p>处理完整提示词，含画质和声音要求。按字面匹配全部出现位置，区分大小写。独立台词不变。</p>
          </> : <>
            <div className="jls-seg-track">
              {(['add', 'swap', 'remove'] as const).map((mode, i) =>
                <button key={mode} type="button" className="jls-seg-tab" data-active={op.mode === mode}
                  onClick={() => update({ ...op, mode, from: '', ids: [] })}>{['添加', '替换', '移除'][i]}</button>)}
            </div>
            {op.mode === 'swap' && <AssetPicker assets={assets} label="原参考图" single ids={op.from ? [op.from] : []}
              onSelect={ids => update({ ...op, from: ids[0] ?? '', ids: [] })} />}
            <AssetPicker key={op.mode} assets={assets.filter(a => a.id !== op.from)}
              label={op.mode === 'swap' ? '新参考图' : op.mode === 'add' ? '添加到末尾' : '解除绑定'}
              single={op.mode === 'swap'} ids={op.ids} onSelect={ids => update({ ...op, ids })} />
            <p>每镜最多 {MAX_SHOT_REFERENCES} 张。替换沿用原位置，移除只解除绑定。提示词里的图号和名称请在修改后核对。</p>
          </>}
        </fieldset>
        <section className="jls-batch-preview" aria-label="修改预览">
          <div className="jls-batch-heading"><strong>修改预览</strong>
            {preview && <span>将修改 {changed.length} 镜 · 跳过 {skipped.length} 镜</span>}
          </div>
          <div className="jls-batch-results jls-scroll">
            {!preview && <div className="jls-batch-empty"><IconSearch size={25} />设置修改内容后，点击「预览修改」逐镜核对</div>}
            {[...changed, ...skipped].map(row =>
              <article key={row.id} data-preview={row.id}>
                <div className="jls-batch-heading"><strong title={row.title}>#{String(row.index).padStart(2, '0')}　{row.title}</strong>
                  {row.reason && <span>跳过 · {row.reason}</span>}
                </div>
                {!row.reason && (op.kind === 'prompt'
                  ? <PromptDiff before={row.before} after={row.after} />
                  : <>{refStrip(row.oldRefs, row.newRefs, '原图')}{refStrip(row.newRefs, row.oldRefs, '改为')}</>)}
              </article>)}
          </div>
        </section>
      </div>
      {error && <div role="alert">{error}</div>}
      <footer>
        <span>保留已有成片和版本，不会自动生成视频。</span>
        <button type="button" className="jls-btn-ghost" disabled={saving} onClick={onClose}>取消</button>
        {preview
          ? <button type="button" className="jls-btn-primary" disabled={!changed.length || saving} onClick={() => void apply()}>
            {saving ? '保存中…' : '确认应用 ' + changed.length + ' 镜'}</button>
          : <button type="button" className="jls-btn-primary" disabled={!canPreview || saving} onClick={inspect}>预览修改<IconArrowRight size={15} /></button>}
      </footer>
    </div>
  </Modal>
}
