import { novelBookSchema, type NovelBook } from './novelModel'

type Row = { key: string; ownerId: string; revision: number; book: NovelBook }
let database: Promise<IDBDatabase> | undefined
function openDatabase(): Promise<IDBDatabase> {
  if (!database) database = new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open('mingstudio-novel-room', 1)
    request.onupgradeneeded = () => {
      const table = request.result.createObjectStore('books', { keyPath: 'key' })
      table.createIndex('owner', 'ownerId')
    }
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => { database = undefined; reject(request.error) }
    request.onblocked = () => { database = undefined; reject(new Error('小说存储被其他窗口占用，请关闭旧窗口后重试')) }
  })
  return database
}
export async function loadNovelBooks(ownerId: string): Promise<Array<{ book: NovelBook; revision: number }>> {
  const db = await openDatabase()
  return new Promise((resolve, reject) => {
    const tx = db.transaction('books', 'readonly')
    const read = tx.objectStore('books').index('owner').getAll(ownerId)
    tx.oncomplete = () => {
      try {
        const rows = read.result as Row[]
        resolve(rows.map(row => {
          if (row.ownerId !== ownerId || !Number.isInteger(row.revision)) throw new Error('小说存储归属或版本无效')
          return { book: novelBookSchema.parse(row.book), revision: row.revision }
        }))
      } catch (error: unknown) { reject(error) }
    }
    tx.onabort = () => reject(tx.error ?? new Error('读取小说存储失败'))
  })
}
/** An atomic revision check prevents a second window from overwriting a manuscript. */
export async function saveNovelBook(ownerId: string, book: NovelBook, expectedRevision: number): Promise<number> {
  const db = await openDatabase()
  return new Promise((resolve, reject) => {
    const tx = db.transaction('books', 'readwrite'), table = tx.objectStore('books')
    const key = JSON.stringify([ownerId, book.id]), read = table.get(key)
    let failure: Error | null = null
    read.onsuccess = () => {
      const previous = read.result as Row | undefined
      if ((previous?.revision ?? 0) !== expectedRevision) {
        failure = new Error('作品已在另一个窗口修改。当前编辑仍保留在本页，请先导出正文，再刷新核对版本。')
        tx.abort(); return
      }
      table.put({ key, ownerId, revision: expectedRevision + 1, book } satisfies Row)
    }
    tx.oncomplete = () => resolve(expectedRevision + 1)
    tx.onabort = () => reject(failure ?? tx.error ?? new Error('保存小说失败，请导出正文后重试'))
  })
}
