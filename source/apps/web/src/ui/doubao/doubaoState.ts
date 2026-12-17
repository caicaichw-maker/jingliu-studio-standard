import { createStore } from 'zustand/vanilla'
import type { doubaoApi, DoubaoOperation, DoubaoStatus, DoubaoSubmission, DoubaoTransfer } from './doubaoApi'

type Storage = Pick<globalThis.Storage, 'getItem' | 'setItem'>
type Snapshot = {
  status: DoubaoStatus | null
  connected: boolean
  loading: boolean
  busy: boolean
  error: string | null
  actionError: string | null
  selectedByProject: Record<string, string>
  collapsed: boolean
}
const preferenceKey = 'mingstudio.doubao.account-rail.v1'
const message = (error: unknown): string => error instanceof Error ? error.message : String(error)

export function createDoubaoState(api: typeof doubaoApi, storage?: Storage) {
  let preferences: Pick<Snapshot, 'selectedByProject' | 'collapsed'> = { selectedByProject: {}, collapsed: false }
  let preferenceError: string | null = null
  try {
    const raw = storage?.getItem(preferenceKey)
    if (raw) {
      const saved: unknown = JSON.parse(raw)
      if (!saved || typeof saved !== 'object') throw new Error('豆包侧栏偏好格式无效')
      const record = saved as Record<string, unknown>
      if (typeof record.collapsed !== 'boolean' || !record.selectedByProject || typeof record.selectedByProject !== 'object') throw new Error('豆包侧栏偏好格式无效')
      const entries = Object.entries(record.selectedByProject)
      if (entries.some(([, value]) => typeof value !== 'string')) throw new Error('豆包账号选择格式无效')
      preferences = { collapsed: record.collapsed, selectedByProject: Object.fromEntries(entries) }
    }
  } catch (error: unknown) { preferenceError = message(error) }
  const store = createStore<Snapshot>(() => ({
    status: null, connected: false, loading: false, busy: false, error: null,
    actionError: preferenceError, ...preferences,
  }))
  let users = 0
  let timer: ReturnType<typeof setTimeout> | undefined
  let revision = 0
  let pending: Promise<void> | null = null
  function schedule(): void {
    clearTimeout(timer)
    if (users > 0) timer = setTimeout(() => { void refresh() }, 5000)
  }
  function refresh(): Promise<void> {
    if (pending) return pending
    if (store.getState().busy) { schedule(); return Promise.resolve() }
    const requestRevision = revision
    store.setState({ loading: true })
    pending = (async () => {
      try {
        const status = await api.status()
        if (revision === requestRevision) store.setState({ status, connected: true, error: null })
      } catch (error: unknown) {
        if (revision === requestRevision) store.setState({ connected: false, error: message(error) })
      } finally {
        pending = null
        store.setState({ loading: false })
        schedule()
      }
    })()
    return pending
  }
  async function perform<T>(action: () => Promise<T>): Promise<T> {
    if (store.getState().busy) throw new Error('豆包操作正在处理，请稍后再试')
    revision += 1
    clearTimeout(timer)
    store.setState({ busy: true, actionError: null })
    try { return await action() }
    catch (error: unknown) { store.setState({ actionError: message(error) }); throw error }
    finally { store.setState({ busy: false }); schedule() }
  }
  function savePreferences(patch: Partial<Pick<Snapshot, 'selectedByProject' | 'collapsed'>>): void {
    store.setState(patch)
    try {
      const { selectedByProject, collapsed } = store.getState()
      storage?.setItem(preferenceKey, JSON.stringify({ selectedByProject, collapsed }))
    } catch (error: unknown) { store.setState({ actionError: `偏好未能保存：${message(error)}` }) }
  }
  return {
    store, refresh,
    acquire(): () => void {
      users += 1
      if (users === 1) void refresh()
      let released = false
      return () => { if (released) return; released = true; users -= 1; if (users === 0) clearTimeout(timer) }
    },
    select(projectId: string, accountId: string): void {
      if (!projectId) return
      savePreferences({ selectedByProject: { ...store.getState().selectedByProject, [projectId]: accountId } })
    },
    collapse(value: boolean): void { savePreferences({ collapsed: value }) },
    clearActionError(): void { store.setState({ actionError: null }) },
    async operate(operation: DoubaoOperation, body: Record<string, unknown>): Promise<void> {
      await perform(async () => {
        const status = await api.operate(operation, body)
        store.setState({ status, connected: true, error: null })
      })
    },
    async enqueue(prepare: () => Promise<DoubaoSubmission>): Promise<DoubaoTransfer> {
      return perform(async () => {
        const input = await prepare()
        const receipt = await api.enqueue(input)
        const status = store.getState().status
        if (status) store.setState({ status: { ...status, transfers: [receipt, ...status.transfers.filter(item => item.id !== receipt.id)] } })
        return receipt
      })
    },
  }
}
