import { useAuth } from '../../auth/store'

const changedEvent = 'mingstudio:doubao-hint-default'
const prefix = 'mingstudio:doubao-hint-default:v1:'

function storageKey(resolution: 'auto' | '720p', ratio: string): string {
  const owner = useAuth.getState().user?.sub
  const profile = owner == null ? 'guest' : 'user-' + encodeURIComponent(String(owner))
  return prefix + profile + ':' + (resolution === '720p' ? '720p:' + ratio : 'auto')
}

export function readHintDefault(resolution: 'auto' | '720p', ratio: string): string | undefined {
  try {
    return window.localStorage.getItem(storageKey(resolution, ratio)) ?? undefined
  } catch {
    return undefined
  }
}

export function saveHintDefault(resolution: 'auto' | '720p', ratio: string, value: string): void {
  window.localStorage.setItem(storageKey(resolution, ratio), value)
  window.dispatchEvent(new Event(changedEvent))
}

export function subscribeHintDefaults(notify: () => void): () => void {
  const onStorage = (event: StorageEvent) => {
    if (!event.key || event.key.startsWith(prefix)) notify()
  }
  const unsubscribe = useAuth.subscribe((next, prev) => {
    if (next.user?.sub !== prev.user?.sub) notify()
  })
  window.addEventListener('storage', onStorage)
  window.addEventListener(changedEvent, notify)
  return () => {
    unsubscribe()
    window.removeEventListener('storage', onStorage)
    window.removeEventListener(changedEvent, notify)
  }
}
