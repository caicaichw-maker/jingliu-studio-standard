import { create } from 'zustand'
import { z } from 'zod'
import { useAuth } from '../../auth/store'

const scopeSchema = z.object({ projectId: z.string().min(1), flowId: z.string().min(1) })
const assetSchema = z.object({ title: z.string(), url: z.string(), mediaType: z.enum(['image', 'video', 'audio']) })
const noticeSchema = z.object({
  id: z.string(), ownerId: z.string().min(1), text: z.string(), ts: z.string(),
  role: z.literal('user').optional(), assets: z.array(assetSchema).optional(), scope: scopeSchema,
})
export type ChatNoticeScope = z.infer<typeof scopeSchema>
export type ChatMaterialAsset = z.infer<typeof assetSchema>
export type ChatNotice = z.infer<typeof noticeSchema>
type NoticeStorage = Pick<Storage, 'getItem' | 'setItem'>
type ChatNoticeState = {
  notices: ChatNotice[]
  persistenceError: string
  load: (scope: ChatNoticeScope) => void
  push: (text: string, scope: ChatNoticeScope) => string
  materials: (input: { text: string; assets: ChatMaterialAsset[]; scope: ChatNoticeScope }) => void
  clear: (scope: ChatNoticeScope) => void
}
const sameScope = (a: ChatNoticeScope, b: ChatNoticeScope) => a.projectId === b.projectId && a.flowId === b.flowId
export const noticesForScope = (notices: ChatNotice[], ownerId: string, scope: ChatNoticeScope): ChatNotice[] =>
  notices.filter(notice => notice.ownerId === ownerId && sameScope(notice.scope, scope))

/** Local bounded-Skill transcript; shared by both views, separate from Harness context. */
export function createChatNoticeStore(owner: () => string, storage: () => NoticeStorage) {
  const key = (ownerId: string, scope: ChatNoticeScope) => `mingstudio.chat-notices.v1:${JSON.stringify([ownerId, scope.projectId, scope.flowId])}`
  return create<ChatNoticeState>((set, get) => {
    const report = (error: unknown, scope: ChatNoticeScope) => {
      const message = `miim制作记录保存或读取失败：${error instanceof Error ? error.message : String(error)}`
      console.error('[chat-notices] persistence failed', { scope, error: message })
      set({ persistenceError: message })
    }
    const read = (ownerId: string, scope: ChatNoticeScope) => {
      const raw = storage().getItem(key(ownerId, scope))
      const notices = raw ? z.array(noticeSchema).parse(JSON.parse(raw)) : []
      if (notices.some(notice => notice.ownerId !== ownerId || !sameScope(notice.scope, scope))) throw new Error('记录归属与当前画布不一致')
      return notices
    }
    const append = (input: { text: string; scope: ChatNoticeScope; role?: 'user'; assets?: ChatMaterialAsset[] }) => {
      const ownerId = owner()
      if (!ownerId) throw new Error('请先登录后保存miim制作记录')
      scopeSchema.parse(input.scope)
      const notice: ChatNotice = { ...input, ownerId, id: `m_notice_${crypto.randomUUID()}`, ts: new Date().toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' }) }
      // Keep accepted messages visible even if storage is full. Report the failure;
      // never replace an unreadable durable record with an empty array.
      const local = noticesForScope(get().notices, ownerId, input.scope)
      set(state => ({ notices: [...state.notices, notice] }))
      try {
        const saved = read(ownerId, input.scope)
        const merged = new Map([...saved, ...local, notice].map(item => [item.id, item]))
        storage().setItem(key(ownerId, input.scope), JSON.stringify([...merged.values()]))
        set(state => ({ notices: [...state.notices.filter(item => item.ownerId !== ownerId || !sameScope(item.scope, input.scope)), ...merged.values()], persistenceError: '' }))
      } catch (error: unknown) { report(error, input.scope) }
      return notice.id
    }
    return {
      notices: [], persistenceError: '',
      load: scope => {
        const ownerId = owner()
        if (!ownerId) return
        try {
          const saved = read(ownerId, scope)
          const merged = new Map([...saved, ...noticesForScope(get().notices, ownerId, scope)].map(item => [item.id, item]))
          set(state => ({ notices: [...state.notices.filter(item => item.ownerId !== ownerId || !sameScope(item.scope, scope)), ...merged.values()], persistenceError: '' }))
        } catch (error: unknown) { report(error, scope) }
      },
      push: (text, scope) => append({ text, scope }),
      materials: input => { append({ ...input, role: 'user' }) },
      clear: scope => {
        const ownerId = owner()
        try {
          storage().setItem(key(ownerId, scope), '[]')
          set(state => ({ notices: state.notices.filter(item => item.ownerId !== ownerId || !sameScope(item.scope, scope)), persistenceError: '' }))
        } catch (error: unknown) { report(error, scope) }
      },
    }
  })
}

export const useChatNoticeStore = createChatNoticeStore(() => String(useAuth.getState().user?.sub ?? ''), () => window.localStorage)
