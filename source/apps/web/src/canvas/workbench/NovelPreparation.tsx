import React from 'react'
import type { CreativeGuide } from '../../ui/creative-guide/creativeGuideClient'
import { ProductionScrollArea } from './ProductionScrollArea'
import type { WorkbenchItem } from './workbenchModel'

export function NovelPreparation({ items, selectedId, guide, chapterTitle, readOnly, onSelect, onImport }: {
  items: WorkbenchItem[]; selectedId: string | null; guide: CreativeGuide | null; chapterTitle?: string; readOnly: boolean; onSelect: (id: string) => void; onImport: () => void
}): JSX.Element {
  return <section className="production-shots production-novel-documents" aria-label="小说正文与创作内容">
    <header className="production-novel-documents-head"><h2 className="production-novel-documents-title">正文与创作内容 <small className="production-document-count">{items.length}</small></h2><button className="production-document-import" type="button" disabled={readOnly} onClick={onImport}>添加资料</button></header>
    <div className="production-novel-range"><strong className="production-novel-range-title">处理范围</strong><span className="production-novel-range-value">{guide?.chapterRange ? `${guide.chapterRange.fromTitle} — ${guide.chapterRange.toTitle}` : chapterTitle || '在miim中选择正文和章节范围'}</span></div>
    <ProductionScrollArea className="production-shot-scroll production-novel-document-list">
      {items.map(item => <button className="production-novel-document" key={item.id} type="button" aria-pressed={selectedId === item.id} onClick={() => onSelect(item.id)}><strong className="production-document-name">{item.label}</strong><small className="production-document-meta">{item.text.length} 字 · {item.busy ? '处理中' : item.error ? '处理失败' : item.text ? '已有内容' : '待创作'}</small><p className="production-document-excerpt">{item.text.slice(0, 160)}</p></button>)}
      {!items.length && <div className="production-novel-empty"><h2 className="production-novel-empty-title">添加小说正文</h2><p className="production-muted">在miim中导入正文、选择章节范围，或继续已有章节的创作步骤。</p><button className="production-novel-empty-import" type="button" disabled={readOnly} onClick={onImport}>在miim中添加正文</button></div>}
    </ProductionScrollArea>
  </section>
}
