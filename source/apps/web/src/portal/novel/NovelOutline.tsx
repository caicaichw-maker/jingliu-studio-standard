import { IconBook, IconFileText, IconPlus, IconUsers } from '@tabler/icons-react'
import type { NovelBook } from './novelModel'

export function NovelOutline({ books, book, onBook, onNewBook, onDocument, onNewChapter, disabled }: {
  books: NovelBook[]; book: NovelBook; onBook: (id: string) => void; onNewBook: () => void;
  onDocument: (id: string) => void; onNewChapter: () => void; disabled: boolean;
}): JSX.Element {
  return <aside className="novel-outline" aria-label="作品与章节">
    <select className="novel-outline__work" aria-label="切换作品" value={book.id} onChange={event => onBook(event.currentTarget.value)}>
      {books.map(item => <option className="novel-outline__option" key={item.id} value={item.id}>{item.title}</option>)}
    </select>
    <button className="novel-subtle novel-outline__new" type="button" onClick={onNewBook} disabled={disabled}><IconPlus className="novel-icon" size={16}/>新建作品</button>
    <h2 className="novel-outline__heading">创作资料</h2>
    {book.documents.map(doc => {
      const Icon = doc.id === 'characters' ? IconUsers : IconBook
      return <button className="novel-outline__item" type="button" key={doc.id} aria-current={book.activeDocumentId === doc.id ? 'page' : undefined} onClick={() => onDocument(doc.id)}><Icon className="novel-icon" size={17}/><span className="novel-outline__label">{doc.title}</span></button>
    })}
    <h2 className="novel-outline__heading">正文<span className="novel-outline__count">{book.chapters.length} 章</span></h2>
    {book.chapters.map(doc => <button className="novel-outline__item" type="button" key={doc.id} aria-current={book.activeDocumentId === doc.id ? 'page' : undefined} onClick={() => onDocument(doc.id)}><IconFileText className="novel-icon" size={17}/><span className="novel-outline__label">{doc.title || '未命名章节'}</span></button>)}
    <button className="novel-subtle novel-outline__new" type="button" onClick={onNewChapter} disabled={disabled}><IconPlus className="novel-icon" size={16}/>新建章节</button>
  </aside>
}
