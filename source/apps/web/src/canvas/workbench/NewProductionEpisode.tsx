import React, { useState } from 'react'
import { Modal } from '@mantine/core'

type Input = { title: string; summary: string; continueCurrent: boolean; handoffNote: string }
export function NewProductionEpisode({ opened, onClose, onCreate, busy, canContinue, error }: { opened: boolean; onClose: () => void; onCreate: (input: Input) => Promise<boolean>; busy: boolean; canContinue: boolean; error?: string }): JSX.Element {
  const [title, setTitle] = useState(''), [summary, setSummary] = useState(''), [handoffNote, setNote] = useState(''), [continuation, setContinuation] = useState(canContinue)
  return <Modal opened={opened} onClose={onClose} title="新建一集" centered closeOnClickOutside={!busy} closeOnEscape={!busy} withCloseButton={!busy}>
    <form className="production-new-episode" onSubmit={event => { event.preventDefault(); void onCreate({ title, summary, continueCurrent: canContinue && continuation, handoffNote }).then(created => { if (created) onClose() }) }}>
      <p>每集使用独立画布，人物、场景和道具可从项目资产库引用。</p>
      <label>本集名称<input autoFocus required maxLength={200} value={title} disabled={busy} placeholder="例如：第2集 · 雨夜来客" onChange={event => setTitle(event.currentTarget.value)}/></label>
      <label>本集正文或制作范围<textarea rows={5} maxLength={5000} value={summary} disabled={busy} placeholder="可先留空，进入后在miim中导入正文或选择原著范围。" onChange={event => setSummary(event.currentTarget.value)}/></label>
      {canContinue && <label className="production-episode-continuation"><input type="checkbox" checked={continuation} disabled={busy} onChange={event => setContinuation(event.currentTarget.checked)}/><span>承接当前集的已确认剧本与制作画风</span></label>}
      <label>承接补充<textarea rows={3} maxLength={8000} value={handoffNote} disabled={busy} placeholder="可补充人物伤势、持物、时间变化或本集必须承接的伏笔。" onChange={event => setNote(event.currentTarget.value)}/></label>
      {error && <p className="production-error" role="alert">{error}</p>}
      <footer><button type="button" disabled={busy} onClick={onClose}>取消</button><button className="production-primary" type="submit" disabled={busy || !title.trim()}>{busy ? '正在保存并创建…' : '创建并进入'}</button></footer>
    </form>
  </Modal>
}
