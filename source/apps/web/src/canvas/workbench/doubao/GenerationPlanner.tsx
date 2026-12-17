import { useState } from 'react'
import { Modal } from '@mantine/core'
import type { PlanMode, PlanItem } from './generationPlan'
import './generationManager.css'

const tabs = { pending: '待生成', failed: '失败重试', redo: '重新生成' } as const

export function GenerationPlanner({ items, channel, close, submit, inspect }: {
  items: PlanItem[]; channel: string; close: () => void
  submit: (selection: PlanItem[]) => void; inspect: (id: string) => void
}) {
  const [mode, setMode] = useState<PlanMode>(() => items.some(i => i.mode === 'failed') ? 'failed'
    : items.some(i => i.mode === 'pending') ? 'pending' : 'redo')
  const [selected, setSelected] = useState(new Map<string, string>())
  const [review, setReview] = useState(false)
  const visible = items.filter(i => i.mode === mode)
  const allowed = visible.filter(i => !i.reason)
  const chosen = allowed.filter(i => selected.get(i.id) === i.fingerprint)
  const stale = selected.size !== chosen.length
  const all = allowed.length > 0 && chosen.length === allowed.length
  return <Modal opened centered title={review ? '确认本次生成' : '批量生成'} size="min(760px, 94vw)" onClose={close}>
    <div className="jl-generation">
      {!review && <div className="jl-g-tabs">{(Object.keys(tabs) as PlanMode[]).map(key =>
        <button key={key} aria-pressed={mode === key} onClick={() => { setMode(key); setSelected(new Map()) }}>
          {tabs[key]} · {items.filter(i => i.mode === key).length}
        </button>)}</div>}
      <div className="jl-g-row">
        {!review && <label><input type="checkbox" checked={all} disabled={!allowed.length}
          onChange={() => setSelected(all ? new Map() : new Map(allowed.map(i => [i.id, i.fingerprint])))} />全选可生成</label>}
        <span>{review ? tabs[mode] : '本集'} · 已选 {chosen.length} 镜{!review && ' · 跳过 ' + (visible.length - allowed.length) + ' 镜'}</span>
      </div>
      <div className="jl-g-items jls-scroll">
        {!(review ? chosen : visible).length && <p>当前没有符合条件的分镜</p>}
        {(review ? chosen : visible).map(i => <div className="jl-g-item" key={i.id} data-blocked={!!i.reason}>
          <label>
            {!review && <input type="checkbox" checked={!i.reason && selected.get(i.id) === i.fingerprint}
              disabled={!!i.reason} onChange={e => {
                const next = new Map(selected)
                if (e.target.checked) next.set(i.id, i.fingerprint)
                else next.delete(i.id)
                setSelected(next)
              }} />}
            <span><strong>#{String(i.number).padStart(2,'0')}　{i.title}</strong>
              {i.video && <small>保留已有成片</small>}
              {i.reason && <em>{i.reason}</em>}
              {i.advice && <small>{i.advice}</small>}</span>
          </label>
          {!review && <button onClick={() => inspect(i.id)}>查看分镜</button>}
        </div>)}
      </div>
      <div>{channel}</div>
      {stale ? <p role="alert">分镜状态或内容已变化，请返回重新选择。</p>
        : <p>生成可能消耗额度。将使用当前提示词、参考图与通道，成功后可在版本记录中切换。</p>}
      <footer>
        <button onClick={() => { if (!review) return close(); setReview(false); if (stale) setSelected(new Map()) }}>{review ? '返回选择' : '取消'}</button>
        <button className="jl-g-primary" disabled={!chosen.length || stale}
          onClick={() => review ? submit(chosen) : setReview(true)}>{review ? '确认生成 ' + chosen.length + ' 镜' : '核对所选'}</button>
      </footer>
    </div>
  </Modal>
}
