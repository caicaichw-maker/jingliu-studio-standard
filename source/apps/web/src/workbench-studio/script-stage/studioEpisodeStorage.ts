import type {
  ExtractedAssetDraft,
  ExtractedEpisodeDraft,
  ExtractedShotDraft,
} from './studioProductionAssembler'

export type EpisodeScriptWorkspaceState = {
  title: string
  scriptText: string
  assets: ExtractedAssetDraft[]
  episodes: ExtractedEpisodeDraft[]
  shots: ExtractedShotDraft[]
  selfCheck: string
  rawJson: string
  syncedToWorkbench: boolean
  activePipelineId: string
  updatedAt: number
}

const STORAGE_PREFIX = 'jingliu.studio.episode.v2:'
const INDEX_KEY = 'jingliu.studio.episode.v2:index'
const MAX_STORED_EPISODES = 30

export function makeEpisodeScopeKey(
  scope: { projectId: string; flowId: string; chapterId?: string } | null,
): string {
  if (!scope) return ''
  return `${scope.projectId}:${scope.chapterId ?? scope.flowId}`
}

export function createEmptyEpisodeState(): EpisodeScriptWorkspaceState {
  return {
    title: '',
    scriptText: '',
    assets: [],
    episodes: [],
    shots: [],
    selfCheck: '',
    rawJson: '',
    syncedToWorkbench: false,
    activePipelineId: 'drama',
    updatedAt: 0,
  }
}

export function loadEpisodeWorkspaceState(scopeKey: string): EpisodeScriptWorkspaceState {
  if (!scopeKey || typeof window === 'undefined') return createEmptyEpisodeState()
  try {
    const raw = window.localStorage.getItem(`${STORAGE_PREFIX}${scopeKey}`)
    if (!raw) return createEmptyEpisodeState()
    const parsed = JSON.parse(raw) as Partial<EpisodeScriptWorkspaceState>
    return {
      title: typeof parsed.title === 'string' ? parsed.title : '',
      scriptText: typeof parsed.scriptText === 'string' ? parsed.scriptText : '',
      assets: Array.isArray(parsed.assets) ? parsed.assets : [],
      episodes: Array.isArray(parsed.episodes) ? parsed.episodes : [],
      shots: Array.isArray(parsed.shots) ? parsed.shots : [],
      selfCheck: typeof parsed.selfCheck === 'string' ? parsed.selfCheck : '',
      rawJson: typeof parsed.rawJson === 'string' ? parsed.rawJson : '',
      syncedToWorkbench: Boolean(parsed.syncedToWorkbench),
      activePipelineId: typeof parsed.activePipelineId === 'string' ? parsed.activePipelineId : 'drama',
      updatedAt: typeof parsed.updatedAt === 'number' ? parsed.updatedAt : Date.now(),
    }
  } catch {
    return createEmptyEpisodeState()
  }
}

export function saveEpisodeWorkspaceState(
  scopeKey: string,
  state: EpisodeScriptWorkspaceState,
): void {
  if (!scopeKey || typeof window === 'undefined') return
  try {
    const hasMeaningfulData = Boolean(
      state.scriptText.trim() || state.assets.length > 0 || state.shots.length > 0 || state.rawJson.trim(),
    )
    if (!hasMeaningfulData) {
      window.localStorage.removeItem(`${STORAGE_PREFIX}${scopeKey}`)
      return
    }
    const payload: EpisodeScriptWorkspaceState = {
      ...state,
      updatedAt: Date.now(),
    }
    window.localStorage.setItem(`${STORAGE_PREFIX}${scopeKey}`, JSON.stringify(payload))

    // 维护简单 LRU 索引，避免 localStorage 无限增长
    const rawIndex = window.localStorage.getItem(INDEX_KEY)
    const keys: string[] = rawIndex ? (JSON.parse(rawIndex) as string[]) : []
    const nextKeys = [scopeKey, ...keys.filter((k) => k !== scopeKey)]
    while (nextKeys.length > MAX_STORED_EPISODES) {
      const oldest = nextKeys.pop()
      if (oldest) window.localStorage.removeItem(`${STORAGE_PREFIX}${oldest}`)
    }
    window.localStorage.setItem(INDEX_KEY, JSON.stringify(nextKeys))
  } catch {
    /* localStorage 配额不足时静默降级 */
  }
}

/** 删除项目时彻底清理该项目下所有剧集的本地缓存 */
export function clearProjectEpisodeStorage(projectId: string): void {
  if (!projectId || typeof window === 'undefined') return
  try {
    const prefix = `${STORAGE_PREFIX}${projectId}:`
    const toRemove: string[] = []
    for (let i = 0; i < window.localStorage.length; i += 1) {
      const key = window.localStorage.key(i)
      if (key && key.startsWith(prefix)) toRemove.push(key)
    }
    for (const key of toRemove) window.localStorage.removeItem(key)
    const rawIndex = window.localStorage.getItem(INDEX_KEY)
    if (rawIndex) {
      const keys = (JSON.parse(rawIndex) as string[]).filter(
        (k) => !k.startsWith(`${projectId}:`),
      )
      window.localStorage.setItem(INDEX_KEY, JSON.stringify(keys))
    }
  } catch {
    /* ignore */
  }
}
