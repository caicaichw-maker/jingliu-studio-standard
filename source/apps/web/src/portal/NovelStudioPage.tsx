import React from 'react'
import { Drawer } from '@mantine/core'
import { IconArrowRight, IconBook, IconLayoutSidebar, IconMessage, IconPlus } from '@tabler/icons-react'
import { useAuth } from '../auth/store'
import { useUIStore } from '../ui/uiStore'
import { NewProjectDialog } from '../projects/NewProjectDialog'
import { PortalWorkspaceShell } from './PortalWorkspaceShell'
import { usePortalProjectCreation } from './usePortalProjectCreation'
import { useNovelLibrary } from './novel/novelLibrary'
import { changeNovelDocument, findNovelDocument, snapshotNovelDocument } from './novel/novelModel'
import { NovelOutline } from './novel/NovelOutline'
import { NovelEditor } from './novel/NovelEditor'
import { NovelConversation } from './novel/NovelConversation'
import { useNovelProduction } from './novel/useNovelProduction'
import './NovelStudioPage.css'

function NovelStudio({ ownerId }: { ownerId: string }): JSX.Element {
  const state = useNovelLibrary(ownerId), { library } = state
  const readOnly = useUIStore(state => state.authorizationReadOnly)
  const creation = usePortalProjectCreation(), production = useNovelProduction()
  const [error, setError] = React.useState(''), [history, setHistory] = React.useState(false)
  const [outline, setOutline] = React.useState(true), [pane, setPane] = React.useState<'editor' | 'chat'>('editor')
  const [adding, setAdding] = React.useState(false)
  const [viewing, setViewing] = React.useState<{ book: string; document: string } | null>(null)
  const saved = state.books.find(item => item.id === state.activeBookId)
  const book = saved && readOnly && viewing?.book === saved.id ? { ...saved, activeDocumentId: viewing.document } : saved
  const doc = book ? findNovelDocument(book) : null
  const busy = creation.pending || production.pending
  const newBook = async () => {
    if (adding || useUIStore.getState().authorizationReadOnly) return
    setAdding(true); setError('')
    try { await library.add() } catch (failure: unknown) { setError(failure instanceof Error ? failure.message : String(failure)) }
    finally { setAdding(false) }
  }
  const sendToProduction = async () => {
    if (!book || !doc || busy || useUIStore.getState().authorizationReadOnly) return
    setError('')
    try {
      await library.flush()
      production.request({ title: doc.title || '小说正文', body: doc.body,
        bookId: book.id, documentId: doc.id, saved: false })
    } catch (failure: unknown) { setError(failure instanceof Error ? failure.message : String(failure)) }
  }
  return <PortalWorkspaceShell active="novels">
    <div className={`novel-studio${outline ? '' : ' is-outline-hidden'} is-pane-${pane}`}>
      <header className="novel-studio__header"><h1 className="novel-studio__title">小说创作室</h1>
        {book && <input className="novel-studio__work-name" aria-label="作品名称" value={book.title} maxLength={120} readOnly={readOnly} onChange={event => { const title = event.currentTarget.value; library.update(book.id, current => ({ ...current, title })) }}/>}
        <span className="novel-studio__save" role="status">{readOnly ? '只读模式' : state.saving ? '正在保存到本机…' : state.error ? '未保存' : state.ready ? '已保存到本机' : '正在读取…'}</span>
        {book && <button className="ming-home-primary novel-studio__produce" type="button" title="将当前章节正文复制到新项目" disabled={readOnly || busy || !doc?.body.trim() || !book.chapters.some(chapter => chapter.id === doc.id)} onClick={() => { void sendToProduction() }}>送去制作<IconArrowRight className="novel-icon" size={16}/></button>}
      </header>
      {(error || state.error || (creation.error && !creation.dialogProps)) && <div className="novel-studio__error"><p className="novel-error" role="alert">{error || state.error || creation.error}</p>{state.error && <button className="novel-subtle" type="button" onClick={() => { void library.retry().catch(() => {}) }}>重试保存 / 读取</button>}</div>}
      {book && doc ? <>
        <div className="novel-studio__tools"><button className="novel-subtle" type="button" aria-expanded={outline} onClick={() => setOutline(value => !value)}><IconLayoutSidebar className="novel-icon" size={17}/>作品与章节</button><div className="novel-studio__pane-switch"><button className="novel-subtle" type="button" aria-pressed={pane === 'editor'} onClick={() => setPane('editor')}><IconBook className="novel-icon" size={16}/>正文</button><button className="novel-subtle" type="button" aria-pressed={pane === 'chat'} onClick={() => setPane('chat')}><IconMessage className="novel-icon" size={16}/>写作助手</button></div></div>
        <div className="novel-studio__workspace">
          <NovelOutline books={state.books} book={book} onBook={library.select} onNewBook={() => { void newBook() }} disabled={readOnly || adding || Boolean(state.error)} onDocument={id => {
            if (readOnly) setViewing({ book: book.id, document: id })
            else library.update(book.id, current => ({ ...current, activeDocumentId: id }))
          }} onNewChapter={() => {
            const id = crypto.randomUUID()
            library.update(book.id, current => ({ ...current, activeDocumentId: id, chapters: [...current.chapters, { id, title: `第${current.chapters.length + 1}章`, body: '' }] }))
          }}/>
          <NovelEditor readOnly={readOnly} document={doc} chapter={book.chapters.some(item => item.id === doc.id)} onChange={patch => library.update(book.id, current => changeNovelDocument(current, doc.id, patch))} onSnapshot={() => { library.update(book.id, current => snapshotNovelDocument(current, doc.id, '手动保存')); setHistory(true) }} onHistory={() => setHistory(true)}/>
          <NovelConversation key={book.id} ownerId={ownerId} book={book} readOnly={readOnly}/>
        </div>
      </> : <div className="novel-studio__empty"><IconBook className="novel-studio__empty-icon" size={36}/><h2 className="novel-studio__empty-title">写下你的下一部故事</h2><p className="novel-studio__empty-text">在这里独立创写小说，完成后选择章节送去制作。</p><button className="ming-home-primary novel-studio__create-book" type="button" disabled={!state.ready || adding || Boolean(state.error)} onClick={() => { void newBook() }}><IconPlus className="novel-icon" size={17}/>{adding ? '正在创建…' : '新建作品'}</button></div>}
      <Drawer className="novel-history" opened={history} onClose={() => setHistory(false)} title="版本记录" position="right" size="md" closeButtonProps={{ 'aria-label': '关闭版本记录' }}>
      {book && doc && book.versions.filter(version => version.documentId === doc.id).slice().reverse().map(version => <article className="novel-history__item" key={version.id}><strong className="novel-history__name">{version.title}</strong><p className="novel-history__meta">{new Date(version.createdAt).toLocaleString()} · {version.reason}</p><pre className="novel-history__body">{version.body || '（空稿）'}</pre><button className="novel-subtle" type="button" disabled={readOnly} onClick={() => { library.update(book.id, current => changeNovelDocument(snapshotNovelDocument(current, doc.id, '恢复版本前'), doc.id, { title: version.title, body: version.body })); setHistory(false) }}>恢复此版本</button></article>)}
        {book && !book.versions.some(version => version.documentId === doc?.id) && <p className="novel-history__empty">暂无版本。点击「保存版本」，或在 AI 改稿时自动保留原版本。</p>}
      </Drawer>
    </div>
    {creation.dialogProps && <NewProjectDialog {...creation.dialogProps}/>}
    {production.dialogProps && <NewProjectDialog {...production.dialogProps}/>}
  </PortalWorkspaceShell>
}
export default function NovelStudioPage(): JSX.Element {
  const user = useAuth(state => state.user)
  return user ? <NovelStudio key={String(user.sub)} ownerId={String(user.sub)}/> : <p className="novel-error" role="alert">请先登录再打开小说创作室。</p>
}
