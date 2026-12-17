import type { ProjectChapterCatalogEntry } from '../ui/chapter/projectChapterCatalogModel'
import type { ProjectEpisodeTarget } from './projectEpisodeEntry'
import { buildProjectChapterCanvasUrl, buildStudioUrl } from '../utils/appRoutes'

export function resolveWorkspaceEntry(projectId: string, entries: ProjectChapterCatalogEntry[], saved?: ProjectEpisodeTarget): { url: string; target?: ProjectEpisodeTarget } | null {
  const entry = saved ? entries.find(item => item.kind === saved.kind && (item.kind === 'flow' ? item.flow.id : item.chapter.id) === saved.id) : entries[0]
  if (saved && !entry) return null
  if (!entry) return { url: buildStudioUrl({ projectId, ownerType: 'project', ownerId: projectId }) }
  return entry.kind === 'chapter'
    ? { url: buildProjectChapterCanvasUrl(projectId, entry.chapter.id), target: { kind: 'chapter', id: entry.chapter.id } }
    : { url: buildStudioUrl({ projectId, ownerType: 'project', ownerId: projectId, flowId: entry.flow.id }), target: { kind: 'flow', id: entry.flow.id } }
}
