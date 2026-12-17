import React from 'react'
import { IconArrowsMaximize } from '@tabler/icons-react'
import type { ChapterDto, MaterialAssetDto } from '../../api/server'
import { getMaterialAssetImageUrl } from '../../ui/materialAssetPresentation'
import { useUIStore } from '../../ui/uiStore'
import { ProductionScrollArea } from './ProductionScrollArea'

export function projectAssetSource(asset: MaterialAssetDto, chapters: ChapterDto[]): string {
  if (asset.origin?.ownerType === 'chapter') return chapters.find(chapter => chapter.id === asset.origin?.ownerId)?.title || '来源章节'
  return '项目资产'
}

export function ProductionProjectAssetCard({ asset, source, selected, onSelect }: { asset: MaterialAssetDto; source: string; selected: boolean; onSelect: () => void }): JSX.Element {
  const url = getMaterialAssetImageUrl(asset)
  return <div className="production-asset-tile production-project-asset">
    <button className="production-asset-card" type="button" aria-pressed={selected} onClick={onSelect}><div className="production-project-asset-image"><img className="production-project-asset-thumbnail" src={url} alt="" loading="lazy"/><small className="production-project-asset-version">v{asset.latestVersion?.version ?? asset.currentVersion}</small></div><strong className="production-project-asset-name">{asset.name}</strong><small className="production-project-asset-source">{source}</small></button>
    <button className="production-asset-zoom" type="button" aria-label={`放大查看素材：${asset.name}`} onClick={() => useUIStore.getState().openPreview({ kind: 'image', url, name: asset.name })}><IconArrowsMaximize className="production-project-asset-zoom-icon" size={16}/></button>
  </div>
}

export function ProductionProjectAssetEditor({ asset, source, readOnly, onReference }: { asset: MaterialAssetDto; source: string; readOnly: boolean; onReference: () => void }): JSX.Element {
  const data = asset.latestVersion?.data
  return <aside className="production-editor" aria-label="项目资产版本">
    <ProductionScrollArea className="production-editor-scroll">
      <div className="production-editor-selection"><strong className="production-project-selection-name">{asset.name}</strong><span className="production-project-selection-type">项目图片资产</span></div>
      <p className="production-muted">{source} · 版本 {asset.latestVersion?.version ?? asset.currentVersion}</p>
      <button className="production-primary production-reference-asset" type="button" disabled={readOnly} onClick={onReference}>引用到当前章节 / 画布</button>
      <p className="production-muted">使用这一版本的原有图片，不重新生成。引用后可在当前项编辑器调整提示词，并添加到分镜参考图。</p>
      <label className="production-prompt"><span className="production-project-prompt-label">来源提示词</span><textarea className="production-soft-scroll" aria-label="项目资产来源提示词" readOnly value={typeof data?.prompt === 'string' ? data.prompt : ''}/></label>
      <details className="production-history"><summary className="production-project-provenance-title">来源与版本</summary><p className="production-project-provenance">资产：{asset.id}<br className="production-provenance-break"/>版本：{asset.latestVersion?.id}<br className="production-provenance-break"/>来源节点：{asset.origin?.nodeId || '资产库'}</p></details>
    </ProductionScrollArea>
  </aside>
}
