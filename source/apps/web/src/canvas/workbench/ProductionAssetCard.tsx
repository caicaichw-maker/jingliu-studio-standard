import React from 'react'
import { IconArrowsMaximize } from '@tabler/icons-react'
import { useUIStore } from '../../ui/uiStore'
import type { WorkbenchItem } from './workbenchModel'
import { ProductionThumbnail } from './ProductionPreview'

export function ProductionAssetCard({ item, selected, status, caption, onSelect }: { item: WorkbenchItem; selected: boolean; status: string; caption?: string; onSelect: () => void }): JSX.Element {
  const open = () => { const url = item.imageUrl || item.videoUrl; if (url) useUIStore.getState().openPreview({ kind: item.imageUrl ? 'image' : 'video', url, name: item.label }) }
  return <div className="production-asset-tile">
    <button type="button" className="production-asset-card" aria-pressed={selected} onClick={onSelect}><div><ProductionThumbnail item={item}/><small data-state={item.busy ? 'busy' : item.hasResult ? 'ready' : 'waiting'}>{status}</small></div><strong>{item.label}</strong>{caption && <small className="production-project-asset-source">{caption}</small>}</button>
    {(item.imageUrl || item.videoUrl) && <button type="button" className="production-asset-zoom" aria-label={`放大查看素材：${item.label}`} title="放大查看" onClick={open}><IconArrowsMaximize size={16}/></button>}
  </div>
}
