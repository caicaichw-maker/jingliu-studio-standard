import { useEffect } from 'react'
import { create } from 'zustand'
import { loadNovelBooks, saveNovelBook } from './novelRepository'
import { createNovelBook, type NovelBook } from './novelModel'

type LibraryState = { books: NovelBook[]; ready: boolean; saving: boolean; error: string; activeBookId: string | null }
const libraries = new Map<string, ReturnType<typeof makeLibrary>>()
export function makeLibrary(ownerId: string) {
  const store = create<LibraryState>(() => ({ books: [], ready: false, saving: false, error: '', activeBookId: null }))
  const revisions = new Map<string, number>(), dirty = new Set<string>()
  let loading: Promise<void> | null = null, writing: Promise<void> | null = null, timer: ReturnType<typeof setTimeout> | null = null
  let protecting = false
  const protect = (event: BeforeUnloadEvent) => { if (dirty.size) { event.preventDefault(); event.returnValue = '' } }
  const markDirty = (id: string) => {
    dirty.add(id)
    if (!protecting) { window.addEventListener('beforeunload', protect); protecting = true }
  }
  const fail = (error: unknown) => { store.setState({ error: error instanceof Error ? error.message : String(error) }) }
  const load = () => {
    if (!loading) loading = loadNovelBooks(ownerId).then(rows => {
      rows.forEach(row => revisions.set(row.book.id, row.revision))
      const books = rows.map(row => row.book).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
      store.setState({ books, ready: true, activeBookId: books[0]?.id ?? null, error: '' })
    }).catch(error => { loading = null; fail(error); throw error })
    return loading
  }
  const flush = (): Promise<void> => {
    if (timer) { clearTimeout(timer); timer = null }
    if (writing) return writing
    if (store.getState().error) return Promise.reject(new Error(store.getState().error))
    store.setState({ saving: true })
    writing = (async () => {
      while (dirty.size) {
        const id = dirty.values().next().value as string
        const book = store.getState().books.find(item => item.id === id)
        if (!book) throw new Error('待保存的作品不存在')
        const revision = await saveNovelBook(ownerId, book, revisions.get(id) ?? 0)
        revisions.set(id, revision)
        if (store.getState().books.find(item => item.id === id) === book) dirty.delete(id)
      }
    })().catch(error => { fail(error); throw error }).finally(() => {
      writing = null; store.setState({ saving: false })
      if (!dirty.size && protecting) { window.removeEventListener('beforeunload', protect); protecting = false }
    })
    return writing
  }
  const update = (id: string, change: (book: NovelBook) => NovelBook) => {
    if (!store.getState().ready) throw new Error('作品尚未加载完成')
    const book = store.getState().books.find(item => item.id === id)
    if (!book) throw new Error('作品不存在')
    const next = { ...change(book), updatedAt: new Date().toISOString() }
    store.setState(state => ({ books: state.books.map(item => item.id === id ? next : item) }))
    markDirty(id)
    store.setState({ saving: !store.getState().error })
    if (timer) clearTimeout(timer)
    timer = setTimeout(() => { timer = null; void flush().catch(() => { /* All unsaved edits remain in memory with a visible error. */ }) }, 450)
  }
  const add = async (prompt = '') => {
    await load()
    if (store.getState().error) throw new Error(store.getState().error)
    const book = createNovelBook(prompt)
    store.setState(state => ({ books: [book, ...state.books], activeBookId: book.id }))
    markDirty(book.id); await flush()
    return book
  }
  const retry = async () => {
    store.setState({ error: '' })
    if (!store.getState().ready) await load()
    else await flush()
  }
  return { store, load, flush, update, add, retry, select: (id: string) => store.setState({ activeBookId: id }) }
}
export function getNovelLibrary(ownerId: string) {
  if (!ownerId.trim()) throw new Error('请先登录再打开小说创作室')
  let library = libraries.get(ownerId)
  if (!library) { library = makeLibrary(ownerId); libraries.set(ownerId, library) }
  return library
}
export function useNovelLibrary(ownerId: string) {
  const library = getNovelLibrary(ownerId), state = library.store()
  useEffect(() => { void library.load().catch(() => {}) }, [library])
  return { ...state, library }
}
