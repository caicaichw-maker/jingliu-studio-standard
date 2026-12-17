import type { ChapterDto, FlowDto } from '../../api/server'

export type ProjectCanvasSummary = Pick<FlowDto, 'id' | 'name' | 'ownerType' | 'ownerId' | 'createdAt'>
export type ProjectChapterCatalogEntry = {
  projectId: string
  key: string
  number: number
  title: string
} & ({ kind: 'flow'; flow: ProjectCanvasSummary } | { kind: 'chapter'; chapter: ChapterDto })

/** One navigation order over the actual saved canvases. Source-book chapter IDs and indices stay intact. */
export function buildProjectChapterCatalog(projectId: string, flows: ProjectCanvasSummary[], chapters: ChapterDto[]): ProjectChapterCatalogEntry[] {
  const roots = flows.filter(flow => flow.ownerType === 'project' && flow.ownerId === projectId)
    .slice().sort((left, right) => left.createdAt.localeCompare(right.createdAt) || left.id.localeCompare(right.id))
  const ordered = chapters.filter(chapter => chapter.projectId === projectId)
    .slice().sort((left, right) => left.sortOrder - right.sortOrder || left.index - right.index || left.id.localeCompare(right.id))
  return [
    ...roots.map((flow, index): ProjectChapterCatalogEntry => ({ projectId, key: `flow:${flow.id}`, number: index + 1, title: flow.name, kind: 'flow', flow })),
    ...ordered.map((chapter, index): ProjectChapterCatalogEntry => ({ projectId, key: `chapter:${chapter.id}`, number: roots.length + index + 1, title: chapter.title, kind: 'chapter', chapter })),
  ]
}

export function formatProjectEpisodeLabel(entry: ProjectChapterCatalogEntry): string {
  return `第${entry.number}集 · ${entry.title}`
}

export function filterProjectChapterCatalog(entries: ProjectChapterCatalogEntry[], query: string): ProjectChapterCatalogEntry[] {
  const search = query.trim().toLowerCase()
  const episodeNumber = /^(?:第\s*)?(\d+)(?:\s*集)?$/.exec(search)?.[1]
  if (episodeNumber && /[第集]/.test(search)) return entries.filter(entry => entry.number === Number(episodeNumber))
  return search ? entries.filter(entry => entry.title.toLowerCase().includes(search) || Boolean(episodeNumber && String(entry.number).startsWith(episodeNumber))) : entries
}
