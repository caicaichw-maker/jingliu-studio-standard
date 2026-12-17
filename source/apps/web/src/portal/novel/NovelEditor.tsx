import { IconDownload, IconHistory, IconBookmark } from '@tabler/icons-react'
import type { NovelDocument } from './novelModel'

export function exportNovelText(title: string, body: string): void {
  const url = URL.createObjectURL(new Blob([`${title}\n\n${body}`], { type: 'text/plain;charset=utf-8' }))
  const link = document.createElement('a')
  link.href = url; link.download = '小说正文.txt'; link.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
export function NovelEditor({ document: doc, chapter, onChange, onSnapshot, onHistory, readOnly = false }: {
  document: NovelDocument; chapter: boolean; onChange: (patch: Partial<Pick<NovelDocument, 'title' | 'body'>>) => void;
  onSnapshot: () => void; onHistory: () => void; readOnly?: boolean;
}): JSX.Element {
  return <section className="novel-editor" aria-label="正文编辑区">
    <div className="novel-editor__toolbar"><span className="novel-editor__kind">{chapter ? '正文' : '创作资料'}</span><span className="novel-editor__spacer"/>
      <button className="novel-subtle" type="button" title="保存当前稿件的版本" disabled={readOnly} onClick={onSnapshot}><IconBookmark className="novel-icon" size={16}/>保存版本</button>
      <button className="novel-icon-button" type="button" aria-label="版本记录" title="版本记录" onClick={onHistory}><IconHistory className="novel-icon" size={18}/></button>
      <button className="novel-icon-button" type="button" aria-label="导出当前正文" title="导出 TXT" onClick={() => exportNovelText(doc.title, doc.body)}><IconDownload className="novel-icon" size={18}/></button>
    </div>
    <div className="novel-editor__paper">
      <input className="novel-editor__title" aria-label={chapter ? '章节标题' : '资料标题'} maxLength={200} value={doc.title} readOnly={readOnly} onChange={event => onChange({ title: event.currentTarget.value })}/>
      <textarea className="novel-editor__body" aria-label="正文内容" value={doc.body} readOnly={readOnly} onChange={event => onChange({ body: event.currentTarget.value })} placeholder={chapter ? '在这里开始写作，或与右侧写作助手一起完成本章。' : '补充这部作品的设定，写作助手会参考这些内容。'}/>
    </div>
    <footer className="novel-editor__footer"><span className="novel-editor__wordcount">{Array.from(doc.body).length.toLocaleString()} 字</span><span className="novel-editor__hint">正文与创作资料仅用于本书写作</span></footer>
  </section>
}
