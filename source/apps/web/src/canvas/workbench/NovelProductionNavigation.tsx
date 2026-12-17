import React, { useState } from 'react'
import { NewProductionEpisode } from './NewProductionEpisode'
import { IconRefresh } from '@tabler/icons-react'
import { formatProjectEpisodeLabel, type ProjectChapterCatalogEntry } from '../../ui/chapter/projectChapterCatalogModel'

export function NovelProductionNavigation({ entries, chapterId, flowId, loading, switching, onSelect, onRefresh, onCreate, canContinue, readOnly, error }: {
  entries: ProjectChapterCatalogEntry[]; chapterId?: string; flowId?: string | null; loading: boolean; switching: boolean; onSelect: (id: string) => void; onRefresh: () => void; onCreate: (input: { title: string; summary: string; continueCurrent: boolean; handoffNote: string }) => Promise<boolean>; canContinue: boolean; readOnly: boolean; error?: string
}): JSX.Element {
  const [creating, setCreating] = useState(false)
  const selectedKey = chapterId ? `chapter:${chapterId}` : flowId ? `flow:${flowId}` : ''
  return <div className="production-novel-navigation">
    <label className="production-chapter-picker"><span className="production-chapter-label">制作集</span><select className="production-chapter-select" aria-label="选择制作集" value={selectedKey} disabled={loading || switching} onChange={event => onSelect(event.currentTarget.value)}>
      {!entries.some(entry => entry.key === selectedKey) && <option className="production-chapter-option" value={selectedKey} disabled>{loading ? '正在读取制作集…' : '当前制作集不在列表中'}</option>}
      {entries.map(entry => <option className="production-chapter-option" key={entry.key} value={entry.key}>{formatProjectEpisodeLabel(entry)}</option>)}
    </select></label>
    <button className="production-episode-add" type="button" disabled={readOnly || loading || switching} onClick={() => setCreating(true)}>＋ 新建一集</button>
    <NewProductionEpisode key={creating ? 'open' : 'closed'} opened={creating} onClose={() => setCreating(false)} onCreate={onCreate} busy={switching} canContinue={canContinue} error={error}/>
    <span className="production-chapter-total">{switching ? '正在保存并切换…' : `共 ${entries.length} 集`}</span>
    <button className="production-chapters-refresh" type="button" aria-label="刷新分集与项目素材" disabled={loading || switching} onClick={onRefresh}><IconRefresh className="production-refresh-icon" size={15}/></button>
  </div>
}
