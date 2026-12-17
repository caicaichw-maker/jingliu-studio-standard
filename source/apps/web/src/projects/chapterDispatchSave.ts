export type ChapterDispatchCheckpoint = {
  mounted: boolean
  provenance: string | null
  inFlight: boolean
  notBefore: number
  revision: number
  error: string | null
}

/** A save backoff is pending work, not an unsaved-content verdict. Never dispatch on timeout. */
export async function saveChapterBeforeDispatch(chapterId: string, dependencies: {
  read: () => ChapterDispatchCheckpoint
  flush: () => Promise<void>
  acknowledged: () => boolean
  now?: () => number
  wait?: (milliseconds: number) => Promise<void>
  timeoutMs?: number
}): Promise<number> {
  const now = dependencies.now ?? Date.now
  const wait = dependencies.wait ?? (milliseconds => new Promise(resolve => window.setTimeout(resolve, milliseconds)))
  const deadline = now() + (dependencies.timeoutMs ?? 15000)
  const checkpoint = (): ChapterDispatchCheckpoint => {
    const state = dependencies.read()
    if (!state.mounted || state.provenance !== `chapter:${chapterId}`) throw new Error('当前章节已切换，本次未提交')
    return state
  }
  const settle = async (): Promise<void> => {
    for (;;) {
      const state = checkpoint()
      if (now() >= deadline) throw new Error('等待章节画布保存超时，本次未提交。请检查画布保存状态后重试。')
      if (!state.inFlight && state.notBefore <= now()) return
      await wait(Math.min(state.inFlight ? 25 : Math.max(25, state.notBefore - now()), deadline - now()))
    }
  }
  for (let attempt = 0; attempt < 3; attempt += 1) {
    await settle()
    await dependencies.flush()
    await settle()
    const state = checkpoint()
    if (state.error) throw new Error(`章节画布保存失败，本次未提交：${state.error}`)
    if (dependencies.acknowledged()) return state.revision
    console.info('[chapter-dispatch-save] newer edits require another save', {chapterId, attempt: attempt + 1, revision: state.revision})
  }
  throw new Error('章节画布仍有未保存的修改，本次未提交。请等待保存完成后重试。')
}
