import { useUIStore } from '../uiStore'
import type { CreativeGuideScope } from '../creative-guide/creativeGuideClient'
export function useCurrentGuideScope(): CreativeGuideScope | null {
  const projectId = useUIStore(s => s.currentChapter?.chapterId ? s.currentChapter.projectId : s.currentProject?.id)
  const flowId = useUIStore(s => s.currentFlow.id), chapterId = useUIStore(s => s.currentChapter?.chapterId)
  return projectId && (chapterId || flowId) ? { projectId, flowId: chapterId || flowId!, ...(chapterId ? { chapterId } : {}) } : null
}
