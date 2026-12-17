import React from 'react'
import ReactMarkdown from 'react-markdown'
import { IconMessagePlus, IconCheck } from '@tabler/icons-react'
import { HomeComposer } from '../home/HomeComposer'
import { abandonNovelTurn, novelRunState, sendNovelMessage } from './novelChat'
import { applyNovelDraft, type NovelBook } from './novelModel'
import { getNovelLibrary } from './novelLibrary'

export function NovelConversation({ ownerId, book, readOnly = false }: { ownerId: string; book: NovelBook; readOnly?: boolean }): JSX.Element {
  const library = getNovelLibrary(ownerId), run = novelRunState(ownerId, book.id)()
  const [prompt, setPrompt] = React.useState(book.pendingPrompt ?? '')
  const input = React.useRef<HTMLTextAreaElement>(null), end = React.useRef<HTMLDivElement>(null)
  const messages = book.messages.filter(message => message.conversationId === book.conversationId)
  const conversations = Array.from(new Set([...book.messages.map(message => message.conversationId), book.conversationId]))
  React.useEffect(() => { end.current?.scrollIntoView?.({ block: 'nearest' }) }, [book.messages.length, run.busy])
  React.useEffect(() => {
    if (!readOnly && book.pendingPrompt && !book.pendingTurn) void sendNovelMessage(ownerId, book.id)
  }, [ownerId, book.id])
  React.useEffect(() => { if (book.messages.some(message => message.role === 'user' && message.text === prompt)) setPrompt('') }, [book.messages.length])
  return <section className="novel-conversation" aria-label="写作助手对话">
    <header className="novel-conversation__header"><div className="novel-conversation__heading"><h2 className="novel-conversation__title">写作助手</h2><select className="novel-conversation__sessions" aria-label="切换本书对话" value={book.conversationId} disabled={run.busy || Boolean(book.pendingTurn)} onChange={event => { const id = event.currentTarget.value; library.update(book.id, current => ({ ...current, conversationId: id })) }}>{conversations.map((id, index) => <option className="novel-conversation__option" key={id} value={id}>本书对话 {index + 1}</option>)}</select></div>
      <button className="novel-icon-button" type="button" aria-label="新建本书对话" title="开始新的本书对话，已有回复保留" disabled={run.busy || Boolean(book.pendingTurn)} onClick={() => library.update(book.id, current => ({ ...current, conversationId: crypto.randomUUID() }))}><IconMessagePlus className="novel-icon" size={18}/></button>
    </header>
    <div className="novel-conversation__messages" role="log" aria-label="本书对话记录" aria-busy={run.busy}>
      {!messages.length && <div className="novel-conversation__empty"><h3 className="novel-conversation__empty-title">从一个故事念头开始</h3><p className="novel-conversation__empty-text">聊构思、写大纲，或直接开始第一章。写作助手会参考本书设定与正文。</p></div>}
      {messages.map(message => <article className={`novel-message is-${message.role}`} key={message.id}>
        <div className="novel-message__author">{message.role === 'user' ? '我' : '写作助手'}</div>
        {message.error && <p className="novel-error">{message.error}</p>}
        <div className="novel-message__text"><ReactMarkdown>{message.text}</ReactMarkdown></div>
        {message.cancelled && <p className="novel-message__receipt">已结束等待，原请求与消息已保留</p>}
        {message.draft && <details className="novel-message__draft"><summary className="novel-message__summary">{message.applied && <IconCheck className="novel-icon" size={15}/>}<span className="novel-message__draft-title">{message.draft.title}</span><span className="novel-message__receipt">{message.applied ? '已写入草稿' : '查看候选稿'}</span></summary>
          <pre className="novel-message__draft-body">{message.draft.body}</pre>
          {!message.applied && !readOnly && <button className="novel-subtle" type="button" disabled={run.busy} onClick={() => library.update(book.id, current => applyNovelDraft(current, message.id))}>采用此稿（保留原版本）</button>}
        </details>}
      </article>)}
      {run.busy && <p className="novel-conversation__status" role="status">正在等待模型回复…</p>}
      {(run.error || book.pendingTurn?.lastError) && <p className="novel-error" role="alert">{run.error || book.pendingTurn?.lastError}</p>}
      {book.pendingTurn && !run.busy && !readOnly && <div className="novel-conversation__recovery"><p className="novel-conversation__recovery-text">有一条尚未接收完整结果的写作请求。结束等待后可换模型继续，已发出的服务端请求可能仍会完成。</p><button className="novel-subtle" type="button" onClick={() => { void sendNovelMessage(ownerId, book.id) }}>重试接收原回复</button><button className="novel-subtle" type="button" onClick={() => abandonNovelTurn(ownerId, book.id)}>结束等待并继续写作</button></div>}
      <div className="novel-conversation__end" ref={end}/>
    </div>
    {!readOnly && <div className="novel-conversation__composer"><HomeComposer purpose="novel" prompt={prompt} onChange={setPrompt} inputRef={input} busy={run.busy || Boolean(book.pendingTurn)} onSubmit={() => { void sendNovelMessage(ownerId, book.id, prompt) }}/></div>}
  </section>
}
