import type { ProDraft } from '../../../../../packages/schemas/novel-pro'

const active = new Map<string, ProDraft>()
const listeners = new Map<string, Set<(draft: ProDraft) => void>>()
const timers = new Map<string, ReturnType<typeof setTimeout>>()
export function activeProDraft(owner: string, id: string): ProDraft | undefined {
  const draft = active.get(id)
  return draft?.owner === owner ? draft : undefined
}
function notify(draft: ProDraft): void {
  for (const listener of listeners.get(draft.id) ?? []) listener(structuredClone(draft))
}
export function publishProDraft(draft: ProDraft, final = false): void {
  active.set(draft.id, draft)
  if (final) {
    const timer = timers.get(draft.id)
    if (timer) clearTimeout(timer)
    timers.delete(draft.id); notify(draft); active.delete(draft.id)
  } else if (!timers.has(draft.id)) {
    timers.set(draft.id, setTimeout(() => { timers.delete(draft.id); notify(draft) }, 80))
  }
}
export function subscribeProDraft(id: string, listener: (draft: ProDraft) => void): () => void {
  let group = listeners.get(id)
  if (!group) { group = new Set(); listeners.set(id, group) }
  group.add(listener)
  return () => { group.delete(listener); if (!group.size) listeners.delete(id) }
}
