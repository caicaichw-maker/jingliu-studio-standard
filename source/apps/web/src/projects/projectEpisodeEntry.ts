import { buildStudioUrl } from '../utils/appRoutes'

export type ProjectEpisodeTarget = { kind: 'flow' | 'chapter'; id: string }

// Existing records already contain the episode target. View preferences are no longer read.
const storageKey = (userId: string) => `mingstudio:workspace-preferences:v1:${encodeURIComponent(userId)}`
const isRecord = (value: unknown): value is Record<string, unknown> => Boolean(value) && typeof value === 'object' && !Array.isArray(value)

function readProjects(userId: string, storage: Pick<Storage, 'getItem'>): Record<string, unknown> {
  const raw = storage.getItem(storageKey(userId))
  if (!raw) return {}
  const record: unknown = JSON.parse(raw)
  if (!isRecord(record) || !isRecord(record.projects)) throw new Error('上次打开记录格式无效')
  return record.projects
}

export function readProjectEpisode(userId: string, projectId: string, storage: Pick<Storage, 'getItem'> = localStorage): ProjectEpisodeTarget | undefined {
  try {
    const project = readProjects(userId, storage)[projectId]
    const target = isRecord(project) ? project.target : undefined
    if (isRecord(target) && (target.kind === 'flow' || target.kind === 'chapter') && typeof target.id === 'string' && target.id) {
      return { kind: target.kind, id: target.id }
    }
  } catch { /* Recent episodes are optional. The saved episode catalog remains authoritative. */ }
  return undefined
}

export function rememberProjectEpisode(userId: string, projectId: string, target: ProjectEpisodeTarget, storage: Pick<Storage, 'getItem' | 'setItem'> = localStorage): void {
  const projects = readProjects(userId, storage)
  const last = readProjectEpisode(userId, projectId, storage)
  if (last?.kind === target.kind && last.id === target.id) return
  storage.setItem(storageKey(userId), JSON.stringify({ projects: { ...projects, [projectId]: { target } } }))
}

export function buildProjectEntryUrl(projectId: string): string {
  return buildStudioUrl(projectId)
}
