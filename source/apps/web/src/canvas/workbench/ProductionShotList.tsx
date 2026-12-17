import React from 'react'
import { Menu } from '@mantine/core'
import { IconArrowsMaximize, IconDots, IconDownload, IconPlayerPlay, IconPlus, IconTrash, IconVideo } from '@tabler/icons-react'
import { useUIStore } from '../../ui/uiStore'
import type { WorkbenchItem } from './workbenchModel'
import { readString } from './productionModel'
import { useRFStore } from '../store'
import { findModelOptionByIdentifier, useModelOptionsState } from '../../config/useModelOptions'
import { withDoubaoVideoModel } from '../../ui/doubao/doubaoVideoModel'
import { ProductionScrollArea } from './ProductionScrollArea'

function readShotLayout(data: Record<string, unknown> | undefined): { aspect: string; ratio: string } {
  const raw = readString(data?.videoSize) || readString(data?.aspect)
  const match = raw.match(/(\d+(?:\.\d+)?)\s*[:x×/]\s*(\d+(?:\.\d+)?)/i)
  const width = Number(match?.[1]), height = Number(match?.[2])
  if (!width || !height || !Number.isFinite(width) || !Number.isFinite(height)) return { aspect: 'landscape', ratio: '16/9' }
  return { aspect: height > width * 1.08 ? 'portrait' : width > height * 1.08 ? 'landscape' : 'square', ratio: `${width}/${height}` }
}

/** Browsing and preview only. The shared inspector edits the selected graph node. */
export function ProductionShotList({ items, selectedId, pendingIds, readOnly, loading, onSelect, onCreate, onDelete }: {
  items: WorkbenchItem[]; selectedId: string | null; pendingIds: ReadonlySet<string>; readOnly: boolean; loading: boolean
  onSelect: (id: string) => void; onCreate: () => void; onDelete: (item: WorkbenchItem) => void
}): JSX.Element {
  const nodes = useRFStore(state => state.nodes), catalog = useModelOptionsState('video')
  const models = withDoubaoVideoModel(catalog.options)
  const nodeById = new Map(nodes.map(node => [node.id, node]))
  return <section className="production-shots" aria-label="视频分镜列表">
    <header><h2>视频分镜 <small>{items.length}</small></h2><button type="button" disabled={readOnly} onClick={onCreate}><IconPlus size={15}/>新增分镜</button></header>
    <ProductionScrollArea className="production-shot-scroll">{items.map((item, index) => {
      const busy = item.busy || pendingIds.has(item.id)
      const status = busy ? item.status === 'queued' ? '排队中' : '生成中' : item.error ? '处理失败' : item.videoUrl ? '已完成' : '待制作'
      const data = nodeById.get(item.id)?.data
      const model = findModelOptionByIdentifier(models, readString(data?.videoModel))
      const { aspect, ratio } = readShotLayout(data)
      const message = busy ? readString(data?.doubaoMessage) : item.error
      const open = () => {
        onSelect(item.id)
        if (item.videoUrl) useUIStore.getState().openPreview({ kind: 'video', url: item.videoUrl, name: item.label })
      }
      return <article key={item.id} className="production-shot-row" data-selected={selectedId === item.id} data-aspect={aspect} style={{ '--shot-media-ratio': ratio } as React.CSSProperties}>
        <span className="production-shot-index">{String(index + 1).padStart(2, '0')}</span>
        <div className="production-shot-card" onClick={() => onSelect(item.id)}>
          <header>
            <button type="button" className="production-shot-title" title={item.label} aria-pressed={selectedId === item.id} onClick={event => { event.stopPropagation(); onSelect(item.id) }}>{item.label}</button>
            <span className="production-shot-status" data-busy={busy} data-error={Boolean(item.error)}>{status}</span>
            <Menu position="bottom-end" withinPortal><Menu.Target><button type="button" aria-label={`分镜操作：${item.label}`} onClick={event => event.stopPropagation()}><IconDots size={16}/></button></Menu.Target><Menu.Dropdown>
              <Menu.Item color="red" leftSection={<IconTrash size={14}/>} disabled={readOnly || busy} onClick={() => onDelete(item)}>删除分镜</Menu.Item>
            </Menu.Dropdown></Menu>
          </header>
          <button type="button" className="production-shot-media" aria-label={item.videoUrl ? `播放分镜：${item.label}` : `编辑分镜：${item.label}`} onClick={event => { event.stopPropagation(); open() }}>
            {item.videoUrl ? <><video src={item.videoUrl} poster={item.imageUrl || undefined} muted playsInline preload="metadata"/><span className="production-shot-play"><IconPlayerPlay size={25}/></span></> : item.imageUrl ? <img src={item.imageUrl} alt={item.label} loading="lazy"/> : <span className="production-shot-placeholder"><IconVideo size={30} stroke={1.2}/><span>点击编辑分镜</span></span>}
            {item.durationSeconds ? <span className="production-shot-duration">{item.durationSeconds}秒</span> : null}
          </button>
          <footer><span title={model?.label}>{model?.label || '模型待选择'}</span><div>{item.videoUrl && <><a href={item.videoUrl} download target="_blank" rel="noreferrer" aria-label={`下载分镜：${item.label}`} onClick={event => event.stopPropagation()}><IconDownload size={14}/></a><button type="button" onClick={event => { event.stopPropagation(); open() }} aria-label={`放大分镜：${item.label}`}><IconArrowsMaximize size={14}/></button></>}</div></footer>
          {message && <p className="production-shot-message" data-error={Boolean(item.error)} title={message}>{message}</p>}
        </div>
      </article>
    })}{!items.length && <div className="production-shots-empty"><IconVideo size={32} stroke={1.2}/><h3>{loading ? '正在读取分镜…' : '分镜会显示在这里'}</h3><p>在miim中导入原片或正文，也可以新增分镜。</p></div>}</ProductionScrollArea>
  </section>
}

