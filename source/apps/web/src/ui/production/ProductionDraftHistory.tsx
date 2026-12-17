import React from 'react'
import { Button } from '@mantine/core'
import { IconArrowLeft, IconHistory } from '@tabler/icons-react'
import type { ProductionDraftSummary } from '../../../../../packages/schemas/production-draft'

export function ProductionDraftHistory({ records, currentId, disabled, onOpen, onRefresh }: { records: ProductionDraftSummary[]; currentId?: string; disabled: boolean; onOpen: (id: string) => void; onRefresh: () => void }): JSX.Element {
  const [expanded, setExpanded] = React.useState(false)
  const previous = records.find(record => record.id !== currentId)
  return <section className="ming-production-history" aria-label="制作记录">
    <div className="ming-production-history-toolbar">
      {!currentId && previous && <Button size="xs" variant="light" color="blue" disabled={disabled} leftSection={<IconArrowLeft size={14}/>} onClick={() => onOpen(previous.id)}>返回上一份制作</Button>}
      <Button size="xs" variant="subtle" color="blue" disabled={disabled} leftSection={<IconHistory size={14}/>} aria-expanded={expanded} onClick={() => { setExpanded(!expanded); if (!expanded) onRefresh() }}>制作记录</Button>
    </div>
    {!currentId && previous && <p className="production-muted">上一份剧本和 JSON 已保留，可随时返回继续。</p>}
    {expanded && <div className="ming-production-history-list">
      {!records.length && <p className="production-muted">当前画布还没有制作记录。</p>}
      {records.map(record => <button type="button" className="ming-production-history-row" key={record.id} disabled={disabled || record.id === currentId} aria-current={record.id === currentId ? 'true' : undefined} onClick={() => { onOpen(record.id); setExpanded(false) }}>
        <span className="ming-production-history-title">{record.title}</span>
        <span className="ming-production-history-meta">{record.id === currentId ? '当前制作' : record.archived ? '已收起' : '已保存'} · {record.hasJSON ? '含 JSON' : record.hasScreenplay ? '已有正文' : '已保存原稿'} · {new Date(record.updatedAt).toLocaleString('zh-CN', { month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit' })}</span>
      </button>)}
    </div>}
  </section>
}
