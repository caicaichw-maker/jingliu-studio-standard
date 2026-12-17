import { useEffect, useRef, useState } from 'react'
import { emptyTimeline, readTimeline, reconcileTimeline, type TimelineDraft, type TimelineEdit, type TimelineShot } from './timelineDraft'

function load(key: string | null) {
  if (!key) return { raw: null, value: emptyTimeline, error: '', unreadable: false }
  try {
    const raw = localStorage.getItem(key)
    return { raw, value: readTimeline(raw), error: '', unreadable: false }
  } catch (error) {
    return { raw: null, value: emptyTimeline, error: '无法读取剪辑草稿：' + String(error), unreadable: true }
  }
}

/** Keyed by the loaded canvas. Writes use compare-and-set so another window's draft is preserved. */
export function useTimelineDraft(key: string | null, shots: readonly TimelineShot[]) {
  const [initial] = useState(() => load(key))
  const [value, setValue] = useState(initial.value)
  const [error, setError] = useState(initial.error)
  const raw = useRef(initial.raw)
  const draft = useRef(initial.value)
  const changed = useRef(false)
  const undo = useRef<TimelineEdit[]>([])
  const redo = useRef<TimelineEdit[]>([])

  function save(next: TimelineDraft): boolean {
    if (!key || initial.unreadable) return false
    const serialized = JSON.stringify(next)
    try {
      if (localStorage.getItem(key) !== raw.current) throw Error('草稿已在另一窗口更新，请刷新后继续')
      if (serialized !== raw.current) localStorage.setItem(key, serialized)
      raw.current = serialized
      changed.current = false
      setError('')
      return true
    } catch (failure) {
      setError('剪辑草稿未保存：' + (failure instanceof Error ? failure.message : String(failure)))
      return false
    }
  }

  function update(next: TimelineDraft, persist = true) {
    changed.current = true
    draft.current = next
    setValue(next)
    if (persist) save(next)
  }

  useEffect(() => {
    if (!key) return
    const current = draft.current
    const edit = reconcileTimeline(current.edit, shots)
    if (JSON.stringify(edit) !== JSON.stringify(current.edit)) update({ ...current, edit })
    // Updates are synchronous and scoped to the keyed workbench instance.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, shots])

  function change(edit: TimelineEdit, view?: Partial<Pick<TimelineDraft, 'selected' | 'atUs'>>) {
    const current = draft.current
    if (edit === current.edit || !key || initial.unreadable) return
    undo.current = [...undo.current.slice(-49), current.edit]
    redo.current = []
    update({ ...current, ...view, edit })
  }

  function restore(from: TimelineEdit[], to: TimelineEdit[]) {
    const edit = from.pop()
    if (!edit) return
    const current = draft.current
    to.push(current.edit)
    update({ ...current, edit: reconcileTimeline(edit, shots) })
  }

  return {
    value, draft, error, flushPending: () => !changed.current || save(draft.current), save: () => save(draft.current), change, update,
    rememberScroll(scroll: number) {
      draft.current = { ...draft.current, scroll }
      changed.current = true
    },
    undo: () => restore(undo.current, redo.current),
    redo: () => restore(redo.current, undo.current),
    canUndo: undo.current.length > 0, canRedo: redo.current.length > 0,
  }
}
