import { useEffect, useRef } from 'react'
import { useAuth } from '../auth/store'
import { useRFStore } from '../canvas/store'
import { useUIStore } from '../ui/uiStore'
import { toast } from '../ui/toast'
import { rememberProjectEpisode } from './projectEpisodeEntry'

/** Persist only the displayed, loaded canvas; never infer an episode from another project's graph. */
export function useRecentProjectEpisode(projectId: string | null, flowId?: string | null, chapterId?: string): void {
  const user = useAuth(state => state.user)
  const userId = user ? String(user.sub) : null
  const provenance = useRFStore(state => state.graphProvenanceKey)
  const ownerId = useUIStore(state => state.currentFlow.ownerId)
  const chapterProjectId = useUIStore(state => state.currentChapter?.projectId)
  const reported = useRef('')
  useEffect(() => {
    if (!userId || !projectId) return
    const kind = chapterId ? 'chapter' : 'flow'
    const id = chapterId || flowId
    if (!id || provenance !== `${kind}:${id}` || (chapterId ? chapterProjectId !== projectId : ownerId !== projectId)) return
    try {
      rememberProjectEpisode(userId, projectId, { kind, id })
      reported.current = ''
    } catch (failure: unknown) {
      const message = failure instanceof Error ? failure.message : String(failure)
      if (reported.current !== message) { reported.current = message; toast(`无法记住上次打开的制作集：${message}`, 'error') }
    }
  }, [userId, projectId, flowId, chapterId, provenance, ownerId, chapterProjectId])
}
