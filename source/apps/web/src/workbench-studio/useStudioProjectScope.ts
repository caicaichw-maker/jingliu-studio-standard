import React from 'react'
import type { Edge, Node } from '@xyflow/react'
import {
  createProjectChapter,
  deleteChapter,
  deleteProject,
  getServerFlow,
  listChapterFlows,
  listProjectChapters,
  listProjectFlows,
  listProjects,
  saveProjectFlow,
  updateChapter,
  upsertProject,
  type ChapterDto,
  type FlowDto,
  type ProjectDto,
} from '../api/server'
import { getChapterCanvasFlow, putChapterCanvasFlow } from '../projects/chapterCanvasFlow'
import type { CanvasFlow } from '../projects/chapterCanvasFlow.types'
import { adaptChapterConflictError, resolveChapterInitialGraph } from './studioChapterPersistence'
import type { CreativeGuideScope } from '../ui/creative-guide/creativeGuideClient'
import { useUIStore } from '../ui/uiStore'
import { useRFStore } from '../canvas/store'
import { persistCodexCanvasBeforeDispatch } from '../ui/chat/codex/codexCanvasPersistence'
import { prepareCanvasMembershipSave } from '../canvas/persistence/canvasMembership'
import { saveWithConflictRebase } from '../canvas/persistence/saveWithConflictRebase'
import { isSelectionOnlyNodeDiff } from '../canvas/persistence/isSelectionOnlyNodeDiff'
import {
  withoutWorkflowExecutionProjectionEdges,
  withoutWorkflowExecutionProjectionNodes,
} from '../canvas/workflowExecutionProjectionData'
import { buildShotPromptUpdatePatch } from './studioDoubaoPromptUtils'

export type StudioEpisodeItem = {
  key: string
  kind: 'chapter' | 'flow'
  id: string
  title: string
  subtitle: string
  chapter?: ChapterDto
  flow?: FlowDto
}

type ActiveStudioFlowMeta = {
  provenance: string
  kind: 'chapter' | 'flow'
  projectId: string
  episodeId: string
  flowId: string | null
  flowName: string
  canvasRevision: number
}

const FLOW_REVISION_GLOBAL_KEY = '__TAPCANVAS_FLOW_REVISION__'
const LAST_STUDIO_SCOPE_STORAGE_KEY = 'jls_last_studio_scope_v1'

type StoredStudioScope = {
  lastProjectId: string
  episodeByProject: Record<string, string>
}

function readStoredStudioScope(): StoredStudioScope {
  if (typeof window === 'undefined') return { lastProjectId: '', episodeByProject: {} }
  try {
    const raw = window.localStorage.getItem(LAST_STUDIO_SCOPE_STORAGE_KEY)
    if (!raw) return { lastProjectId: '', episodeByProject: {} }
    const parsed = JSON.parse(raw) as Partial<StoredStudioScope>
    const lastProjectId = typeof parsed.lastProjectId === 'string' ? parsed.lastProjectId.trim() : ''
    const episodeByProject: Record<string, string> = {}
    if (parsed.episodeByProject && typeof parsed.episodeByProject === 'object') {
      for (const [k, v] of Object.entries(parsed.episodeByProject)) {
        if (k.trim() && typeof v === 'string' && v.trim()) {
          episodeByProject[k.trim()] = v.trim()
        }
      }
    }
    return { lastProjectId, episodeByProject }
  } catch {
    return { lastProjectId: '', episodeByProject: {} }
  }
}

function writeStoredStudioScope(next: StoredStudioScope): void {
  if (typeof window === 'undefined') return
  try {
    window.localStorage.setItem(LAST_STUDIO_SCOPE_STORAGE_KEY, JSON.stringify(next))
  } catch {
    /* ignore */
  }
}

function rememberActiveStudioScope(projectId: string, episodeKey?: string): void {
  const pid = projectId.trim()
  if (!pid) return
  const current = readStoredStudioScope()
  const episodeByProject = { ...current.episodeByProject }
  if (episodeKey && episodeKey.trim()) {
    episodeByProject[pid] = episodeKey.trim()
  }
  writeStoredStudioScope({ lastProjectId: pid, episodeByProject })
}

function forgetStoredProjectScope(projectId: string, fallbackProjectId?: string): void {
  const pid = projectId.trim()
  if (!pid) return
  const current = readStoredStudioScope()
  const episodeByProject = { ...current.episodeByProject }
  delete episodeByProject[pid]
  const nextLastProjectId =
    current.lastProjectId === pid ? (fallbackProjectId?.trim() || '') : current.lastProjectId
  writeStoredStudioScope({ lastProjectId: nextLastProjectId, episodeByProject })
}

function syncUrlProjectParamIfPresent(projectId: string): void {
  if (typeof window === 'undefined' || !projectId) return
  try {
    const url = new URL(window.location.href)
    if (url.searchParams.has('projectId') && url.searchParams.get('projectId') !== projectId) {
      url.searchParams.set('projectId', projectId)
      window.history.replaceState(null, '', url.toString())
    }
  } catch {
    /* ignore */
  }
}

function readGlobalFlowRevision(): number {
  if (typeof window === 'undefined') return 0
  const val = (window as unknown as Record<string, unknown>)[FLOW_REVISION_GLOBAL_KEY]
  return typeof val === 'number' && Number.isFinite(val) ? val : 0
}

function writeGlobalFlowRevision(rev: number | null | undefined): void {
  if (typeof window === 'undefined') return
  ;(window as unknown as Record<string, unknown>)[FLOW_REVISION_GLOBAL_KEY] =
    typeof rev === 'number' && Number.isFinite(rev) ? rev : 0
}

function readUrlProjectId(): string {
  if (typeof window === 'undefined') return ''
  try {
    return new URLSearchParams(window.location.search).get('projectId')?.trim() || ''
  } catch {
    return ''
  }
}

export function useStudioProjectScope() {
  const [projects, setProjects] = React.useState<ProjectDto[]>([])
  const [selectedProjectId, setSelectedProjectId] = React.useState<string>('')
  const [episodes, setEpisodes] = React.useState<StudioEpisodeItem[]>([])
  const [selectedEpisodeKey, setSelectedEpisodeKey] = React.useState<string>('')
  const [loadingProjects, setLoadingProjects] = React.useState(true)
  const [loadingEpisode, setLoadingEpisode] = React.useState(false)
  const [error, setError] = React.useState('')

  const activeMetaRef = React.useRef<ActiveStudioFlowMeta | null>(null)
  const acknowledgedFlowRef = React.useRef<{ nodes: Node[]; edges: Edge[] }>({ nodes: [], edges: [] })
  const migratedChaptersRef = React.useRef<Set<string>>(new Set())
  const isHydratingRef = React.useRef(false)
  const saveChainRef = React.useRef<Promise<unknown>>(Promise.resolve())
  const autoSaveTimerRef = React.useRef<number | null>(null)

  const selectedProject = React.useMemo(
    () => projects.find((p) => p.id === selectedProjectId) ?? null,
    [projects, selectedProjectId],
  )
  const selectedEpisode = React.useMemo(
    () => episodes.find((e) => e.key === selectedEpisodeKey) ?? null,
    [episodes, selectedEpisodeKey],
  )

  const cancelScheduledAutoSave = React.useCallback(() => {
    if (autoSaveTimerRef.current !== null) {
      window.clearTimeout(autoSaveTimerRef.current)
      autoSaveTimerRef.current = null
    }
  }, [])

  /** 将当前一体化工作台的节点与连线可靠持久化到后端 PostgreSQL（串行队列 + 乐观锁自动重基，永不丢图） */
  const persistCurrentFlow = React.useCallback(
    async (expectedChapterId?: string | null): Promise<number> => {
      cancelScheduledAutoSave()
      const task = saveChainRef.current
        .catch(() => undefined)
        .then(async (): Promise<number> => {
          const meta = activeMetaRef.current
          if (!meta) return 0
          if (expectedChapterId && (meta.kind !== 'chapter' || meta.episodeId !== expectedChapterId)) {
            throw new Error('保存期间已切换剧集，请回到目标剧集后重试')
          }
          const rf = useRFStore.getState()
          if (rf.graphProvenanceKey !== meta.provenance) {
            return meta.canvasRevision
          }

          const coveredDeletedIds = new Set(rf.locallyDeletedNodeIds)
          const currentSnapshot: FlowDto['data'] = {
            nodes: rf.nodes,
            edges: rf.edges,
          }
          const prepared = prepareCanvasMembershipSave(
            acknowledgedFlowRef.current,
            currentSnapshot,
            rf.locallyDeletedNodeIds,
          )
          const membershipChanges = prepared.changes

          const saveAtRevision = async (
            snapshot: FlowDto['data'],
            expectedRevision: number,
          ): Promise<{
            id?: string
            canvasRevision?: number
            data?: FlowDto['data']
            dataAdjusted?: boolean
          }> => {
            const authoringNodes = withoutWorkflowExecutionProjectionNodes(snapshot.nodes)
            const authoringEdges = withoutWorkflowExecutionProjectionEdges(snapshot.edges)
            if (meta.kind === 'chapter') {
              try {
                const receipt = await putChapterCanvasFlow(meta.episodeId, {
                  expectedRevision,
                  flow: {
                    nodes: authoringNodes as unknown as CanvasFlow['nodes'],
                    edges: authoringEdges as unknown as CanvasFlow['edges'],
                  },
                  deletedNodeIds: membershipChanges.deletedNodeIds,
                  restoredNodeIds: membershipChanges.restoredNodeIds,
                })
                return {
                  id: meta.episodeId,
                  canvasRevision: receipt.revision,
                  ...(receipt.authoritativeFlow
                    ? {
                        data: {
                          nodes: receipt.authoritativeFlow.nodes as unknown as Node[],
                          edges: receipt.authoritativeFlow.edges as unknown as Edge[],
                        },
                      }
                    : {}),
                }
              } catch (cause: unknown) {
                throw adaptChapterConflictError(cause)
              }
            }
            return saveProjectFlow({
              id: meta.flowId || undefined,
              projectId: meta.projectId,
              name: meta.flowName,
              nodes: authoringNodes,
              edges: authoringEdges,
              ...membershipChanges,
              expectedRevision,
            })
          }

          const loadLatestForRebase = async (): Promise<{ canvasRevision?: number; data: FlowDto['data'] }> => {
            if (meta.kind === 'chapter') {
              const latest = await getChapterCanvasFlow(meta.episodeId)
              return {
                canvasRevision: latest.revision,
                data: {
                  nodes: (latest.flow?.nodes as unknown as Node[]) ?? [],
                  edges: (latest.flow?.edges as unknown as Edge[]) ?? [],
                },
              }
            }
            return getServerFlow(meta.flowId as string)
          }

          const expectedRevision =
            meta.kind === 'chapter'
              ? meta.canvasRevision
              : Math.max(meta.canvasRevision, readGlobalFlowRevision())
          const canRebase = meta.kind === 'chapter' || Boolean(meta.flowId)
          const result = canRebase
            ? await saveWithConflictRebase({
                base: acknowledgedFlowRef.current,
                local: prepared.snapshot,
                expectedRevision,
                save: saveAtRevision,
                loadLatest: loadLatestForRebase,
              })
            : {
                flow: await saveAtRevision(prepared.snapshot, expectedRevision),
                snapshot: prepared.snapshot,
                rebased: false,
              }

          const nextRevision =
            typeof result.flow.canvasRevision === 'number'
              ? result.flow.canvasRevision
              : expectedRevision + 1

          // 仅在仍停留在同一剧集时更新基线与版本号，防止跨集污染
          if (activeMetaRef.current?.provenance === meta.provenance) {
            if (meta.kind === 'flow') {
              meta.flowId = result.flow.id || meta.flowId
            } else {
              migratedChaptersRef.current.add(meta.episodeId)
              const savedAtIso = new Date().toISOString()
              setEpisodes((prev) =>
                prev.map((item) =>
                  item.kind === 'chapter' && item.id === meta.episodeId && item.chapter
                    ? { ...item, chapter: { ...item.chapter, updatedAt: savedAtIso } }
                    : item,
                ),
              )
            }
            meta.canvasRevision = nextRevision
            writeGlobalFlowRevision(nextRevision)
            acknowledgedFlowRef.current = {
              nodes: result.snapshot.nodes,
              edges: result.snapshot.edges,
            }
            // 若保存期间没有新的本地修改：如果发生了冲突重基（例如后端刚回填了新视频），
            // 顺手把合并后的权威快照写回前端内存，避免前后端视频版本脑裂，再清除脏标记
            const latestRf = useRFStore.getState()
            if (coveredDeletedIds.size > 0 && latestRf.locallyDeletedNodeIds.length > 0) {
              const remainingDeleted = latestRf.locallyDeletedNodeIds.filter(
                (id) => !coveredDeletedIds.has(id),
              )
              if (remainingDeleted.length !== latestRf.locallyDeletedNodeIds.length) {
                isHydratingRef.current = true
                try {
                  useRFStore.setState({ locallyDeletedNodeIds: remainingDeleted })
                } finally {
                  isHydratingRef.current = false
                }
              }
            }
            if (latestRf.nodes === rf.nodes && latestRf.edges === rf.edges) {
              if (result.rebased) {
                isHydratingRef.current = true
                try {
                  useRFStore.setState({
                    nodes: result.snapshot.nodes,
                    edges: result.snapshot.edges,
                  })
                } finally {
                  isHydratingRef.current = false
                }
              }
              useUIStore.setState({ isDirty: false })
            }
            if (meta.kind === 'flow' && meta.flowId && useUIStore.getState().currentFlow.id !== meta.flowId) {
              useUIStore.setState((state) => ({
                currentFlow: { ...state.currentFlow, id: meta.flowId },
              }))
            }
          }
          return nextRevision
        })

      saveChainRef.current = task.catch(() => undefined)
      return task
    },
    [cancelScheduledAutoSave],
  )

  // 注册与旧画布同源的全局持久化回调，使 persistCodexCanvasBeforeDispatch 在一体化工作台全链路真实生效
  React.useEffect(() => {
    if (typeof window === 'undefined') return
    const host = window as unknown as {
      silentSaveProject?: () => Promise<boolean>
      __TAPCANVAS_CODEX_CHAPTER_SAVE__?: (chapterId: string) => Promise<number>
    }
    const silentSave = async (): Promise<boolean> => {
      await persistCurrentFlow(null)
      return true
    }
    const chapterSave = async (chapterId: string): Promise<number> => {
      return await persistCurrentFlow(chapterId)
    }
    host.silentSaveProject = silentSave
    host.__TAPCANVAS_CODEX_CHAPTER_SAVE__ = chapterSave
    return () => {
      if (host.silentSaveProject === silentSave) delete host.silentSaveProject
      if (host.__TAPCANVAS_CODEX_CHAPTER_SAVE__ === chapterSave) {
        delete host.__TAPCANVAS_CODEX_CHAPTER_SAVE__
      }
    }
  }, [persistCurrentFlow])

  // 监听 useRFStore 节点/连线变化：自动标脏并 500ms 防抖落盘，保证生图/上传/编辑提示词/豆包回填永不因刷新丢失
  React.useEffect(() => {
    const unsubscribe = useRFStore.subscribe((state, prevState) => {
      if (isHydratingRef.current) return
      if (state.nodes === prevState.nodes && state.edges === prevState.edges) return
      if (state.edges === prevState.edges && isSelectionOnlyNodeDiff(prevState.nodes, state.nodes)) {
        return
      }
      const meta = activeMetaRef.current
      if (!meta || state.graphProvenanceKey !== meta.provenance) return
      useUIStore.setState({ isDirty: true })
      cancelScheduledAutoSave()
      autoSaveTimerRef.current = window.setTimeout(() => {
        autoSaveTimerRef.current = null
        void persistCurrentFlow().catch((cause: unknown) => {
          console.error('[studio-autosave] 自动保存失败：', cause)
        })
      }, 500)
    })
    return () => {
      unsubscribe()
      cancelScheduledAutoSave()
    }
  }, [cancelScheduledAutoSave, persistCurrentFlow])

  // 窗口刷新/关闭前如仍有未落盘的改动，立即冲刷一次保存
  React.useEffect(() => {
    const onBeforeUnload = () => {
      if (useUIStore.getState().isDirty && activeMetaRef.current) {
        void persistCurrentFlow().catch(() => undefined)
      }
    }
    window.addEventListener('beforeunload', onBeforeUnload)
    return () => window.removeEventListener('beforeunload', onBeforeUnload)
  }, [persistCurrentFlow])

  const activateEpisode = React.useCallback(
    async (project: ProjectDto, episode: StudioEpisodeItem) => {
      // 切换剧集或项目前先将上一集的脏修改落盘，避免刚生成的图或上传的图来不及保存
      if (activeMetaRef.current && useUIStore.getState().isDirty) {
        await persistCurrentFlow().catch((cause: unknown) => {
          console.error('[studio-switch-flush] 切换前保存失败：', cause)
        })
      }
      cancelScheduledAutoSave()
      setLoadingEpisode(true)
      setError('')
      try {
        let nodes: Node[] = []
        let edges: Edge[] = []
        let baselineNodes: Node[] = []
        let baselineEdges: Edge[] = []
        let resolvedFlowId: string | null = null
        let resolvedFlowName = episode.title
        let revision = 0
        let needsMigrationSave = false

        if (episode.kind === 'chapter') {
          // 章节剧集统一读写权威 chapters.canvas_flow，与豆包回填、剪映导出和旧画布完全同源；
          // 若检测到旧版 Studio 曾误写到 flows 表的更新副本，则无损合并并在加载后立即回写到 chapters.canvas_flow。
          const [chapterResp, legacyFlows] = await Promise.all([
            getChapterCanvasFlow(episode.id),
            migratedChaptersRef.current.has(episode.id)
              ? Promise.resolve([] as FlowDto[])
              : listChapterFlows(project.id, episode.id).catch(() => [] as FlowDto[]),
          ])
          const chapterGraph = {
            nodes: Array.isArray(chapterResp.flow?.nodes)
              ? (chapterResp.flow.nodes as unknown as Node[])
              : [],
            edges: Array.isArray(chapterResp.flow?.edges)
              ? (chapterResp.flow.edges as unknown as Edge[])
              : [],
          }
          const legacyFlow = legacyFlows[0] ?? null
          const resolved = resolveChapterInitialGraph({
            chapterFlow: chapterGraph,
            chapterUpdatedAt: episode.chapter?.updatedAt ?? null,
            legacyFlow: legacyFlow
              ? {
                  nodes: Array.isArray(legacyFlow.data?.nodes) ? legacyFlow.data.nodes : [],
                  edges: Array.isArray(legacyFlow.data?.edges) ? legacyFlow.data.edges : [],
                }
              : null,
            legacyUpdatedAt: legacyFlow?.updatedAt ?? null,
            alreadyMigrated: migratedChaptersRef.current.has(episode.id),
          })
          nodes = resolved.initial.nodes
          edges = resolved.initial.edges
          baselineNodes = resolved.baseline.nodes
          baselineEdges = resolved.baseline.edges
          needsMigrationSave = resolved.needsMigrationSave
          resolvedFlowId = null
          resolvedFlowName = episode.title
          revision = typeof chapterResp.revision === 'number' ? chapterResp.revision : 0
        } else {
          // 每次激活项目主集都从服务端拉取最新流数据，避免读到切换前的内存旧快照
          const targetFlow = await getServerFlow(episode.id).catch(() => episode.flow ?? null)
          nodes = Array.isArray(targetFlow?.data?.nodes) ? targetFlow.data.nodes : []
          edges = Array.isArray(targetFlow?.data?.edges) ? targetFlow.data.edges : []
          baselineNodes = nodes
          baselineEdges = edges
          resolvedFlowId = targetFlow?.id ?? episode.id
          resolvedFlowName = targetFlow?.name ?? episode.title
          revision = typeof targetFlow?.canvasRevision === 'number' ? targetFlow.canvasRevision : 0
        }

        const provenance = episode.kind === 'chapter' ? `chapter:${episode.id}` : `flow:${episode.id}`

        isHydratingRef.current = true
        try {
          activeMetaRef.current = {
            provenance,
            kind: episode.kind,
            projectId: project.id,
            episodeId: episode.id,
            flowId: resolvedFlowId,
            flowName: resolvedFlowName,
            canvasRevision: revision,
          }
          acknowledgedFlowRef.current = { nodes: baselineNodes, edges: baselineEdges }
          writeGlobalFlowRevision(revision)

          useUIStore.setState({
            viewOnly: false,
            isDirty: needsMigrationSave,
            currentProject: { id: project.id, name: project.name },
            currentFlow: {
              id: resolvedFlowId,
              name: resolvedFlowName,
              source: 'server',
              ownerType: episode.kind === 'chapter' ? 'chapter' : 'project',
              ownerId: episode.kind === 'chapter' ? episode.id : project.id,
            },
            currentChapter:
              episode.kind === 'chapter'
                ? {
                    projectId: project.id,
                    chapterId: episode.id,
                    bookId: episode.chapter?.sourceBookId ?? null,
                    chapterTitle: episode.title,
                  }
                : null,
          })

          useRFStore.setState({
            graphProvenanceKey: provenance,
            nodes,
            edges,
            locallyDeletedNodeIds: [],
          })
        } finally {
          isHydratingRef.current = false
        }

        setSelectedEpisodeKey(episode.key)
        rememberActiveStudioScope(project.id, episode.key)
        syncUrlProjectParamIfPresent(project.id)

        if (needsMigrationSave && episode.kind === 'chapter') {
          await persistCurrentFlow(episode.id).catch((cause: unknown) => {
            console.error('[studio-chapter-migrate] 迁移历史分集画布到 chapters.canvas_flow 失败：', cause)
          })
        }
      } catch (cause: unknown) {
        setError(cause instanceof Error ? cause.message : '加载剧集数据失败')
      } finally {
        setLoadingEpisode(false)
      }
    },
    [cancelScheduledAutoSave, persistCurrentFlow],
  )

  const loadEpisodesForProject = React.useCallback(
    async (project: ProjectDto, preferredKey?: string) => {
      setLoadingEpisode(true)
      setError('')
      try {
        let flowFetchFailed = false
        const [chapters, flows] = await Promise.all([
          listProjectChapters(project.id).catch(() => [] as ChapterDto[]),
          listProjectFlows(project.id).catch((err) => {
            flowFetchFailed = true
            setError(err instanceof Error ? err.message : '读取项目剧集失败')
            return [] as FlowDto[]
          }),
        ])

        const items: StudioEpisodeItem[] = [
          ...flows.map((flow) => ({
            key: `flow:${flow.id}`,
            kind: 'flow' as const,
            id: flow.id,
            title: flow.name || '默认工作台',
            subtitle: '项目主集',
            flow,
          })),
          ...chapters
            .slice()
            .sort((a, b) => (a.sortOrder ?? a.index) - (b.sortOrder ?? b.index))
            .map((chapter) => ({
              key: `chapter:${chapter.id}`,
              kind: 'chapter' as const,
              id: chapter.id,
              title: chapter.title || `第 ${String(chapter.index).padStart(2, '0')} 集`,
              subtitle: chapter.status === 'draft' ? '草稿' : '剧集',
              chapter,
            })),
        ]

        // 若新项目确实还没有任何集/画布（且并非接口读取失败），自动初始化一集项目流，确保小M 作用域即开即用
        if (items.length === 0 && !flowFetchFailed) {
          const created = await saveProjectFlow({
            projectId: project.id,
            name: '第 01 集',
            nodes: [],
            edges: [],
          })
          const initialFlow: FlowDto = {
            ...created,
            data: { nodes: [], edges: [] },
          }
          items.push({
            key: `flow:${created.id}`,
            kind: 'flow',
            id: created.id,
            title: created.name || '第 01 集',
            subtitle: '项目主集',
            flow: initialFlow,
          })
        }

        setEpisodes(items)
        const storedEpisodeKey = readStoredStudioScope().episodeByProject[project.id]
        const resolvedKey = preferredKey || storedEpisodeKey
        const target = items.find((item) => item.key === resolvedKey) ?? items[0]
        if (target) {
          await activateEpisode(project, target)
        }
      } catch (cause: unknown) {
        setError(cause instanceof Error ? cause.message : '读取项目剧集列表失败')
      } finally {
        setLoadingEpisode(false)
      }
    },
    [activateEpisode],
  )

  const refreshProjects = React.useCallback(async () => {
    setLoadingProjects(true)
    setError('')
    try {
      const list = await listProjects()
      setProjects(list)
      const urlProjectId = readUrlProjectId()
      const storedScope = readStoredStudioScope()
      const current =
        list.find((item) => item.id === urlProjectId) ??
        list.find((item) => item.id === selectedProjectId) ??
        list.find((item) => item.id === storedScope.lastProjectId) ??
        list[0] ??
        null
      if (current) {
        setSelectedProjectId(current.id)
        rememberActiveStudioScope(current.id)
        await loadEpisodesForProject(current)
      } else {
        setSelectedProjectId('')
        setEpisodes([])
        setSelectedEpisodeKey('')
      }
    } catch (cause: unknown) {
      setError(cause instanceof Error ? cause.message : '无法连接本地项目服务，请确认后端已启动')
    } finally {
      setLoadingProjects(false)
    }
  }, [loadEpisodesForProject, selectedProjectId])

  React.useEffect(() => {
    void refreshProjects()
  }, [])

  const selectProject = React.useCallback(
    async (projectId: string) => {
      const project = projects.find((item) => item.id === projectId)
      if (!project) return
      if (activeMetaRef.current && useUIStore.getState().isDirty) {
        await persistCurrentFlow().catch(() => undefined)
      }
      setSelectedProjectId(project.id)
      await loadEpisodesForProject(project)
    },
    [loadEpisodesForProject, persistCurrentFlow, projects],
  )

  const createProject = React.useCallback(
    async (name: string) => {
      const trimmed = name.trim()
      if (!trimmed) throw new Error('请输入项目名称')
      if (activeMetaRef.current && useUIStore.getState().isDirty) {
        await persistCurrentFlow().catch(() => undefined)
      }
      const created = await upsertProject({ name: trimmed })
      setProjects((prev) => [created, ...prev])
      setSelectedProjectId(created.id)
      await loadEpisodesForProject(created)
      return created
    },
    [loadEpisodesForProject, persistCurrentFlow],
  )

  const removeProject = React.useCallback(
    async (projectId: string) => {
      cancelScheduledAutoSave()
      await deleteProject(projectId)
      const nextList = projects.filter((item) => item.id !== projectId)
      setProjects(nextList)
      const nextProject = nextList[0] ?? null
      forgetStoredProjectScope(projectId, nextProject?.id)
      if (selectedProjectId === projectId) {
        activeMetaRef.current = null
        acknowledgedFlowRef.current = { nodes: [], edges: [] }
        useUIStore.setState({ isDirty: false })
        if (nextProject) {
          setSelectedProjectId(nextProject.id)
          await loadEpisodesForProject(nextProject)
        } else {
          setSelectedProjectId('')
          setEpisodes([])
          setSelectedEpisodeKey('')
          useUIStore.setState({
            currentProject: null,
            currentFlow: { id: null, name: '', source: 'server', ownerType: 'project', ownerId: '' },
            currentChapter: null,
          })
          useRFStore.setState({ graphProvenanceKey: '', nodes: [], edges: [] })
        }
      }
    },
    [cancelScheduledAutoSave, loadEpisodesForProject, projects, selectedProjectId],
  )

  const createEpisode = React.useCallback(
    async (title?: string) => {
      if (!selectedProject) throw new Error('请先选择或创建项目')
      if (activeMetaRef.current && useUIStore.getState().isDirty) {
        await persistCurrentFlow().catch(() => undefined)
      }
      // 综合统计项目主集与全部剧集数量，并识别已有「第 XX 集」最大集号，避免与主集重号
      let maxEpisodeNum = episodes.length
      for (const ep of episodes) {
        const matched = ep.title.match(/第\s*(\d+)\s*集/)
        if (matched) {
          const parsed = Number.parseInt(matched[1], 10)
          if (Number.isFinite(parsed) && parsed > maxEpisodeNum) {
            maxEpisodeNum = parsed
          }
        }
      }
      const nextIndex = maxEpisodeNum + 1
      const chapterTitle = title?.trim() || `第 ${String(nextIndex).padStart(2, '0')} 集`
      const created = await createProjectChapter(selectedProject.id, { title: chapterTitle })
      await loadEpisodesForProject(selectedProject, `chapter:${created.id}`)
      return created
    },
    [episodes, loadEpisodesForProject, persistCurrentFlow, selectedProject],
  )

  const renameEpisode = React.useCallback(
    async (episode: StudioEpisodeItem, nextTitle: string) => {
      if (!selectedProject) throw new Error('请先选择或创建项目')
      const trimmed = nextTitle.trim()
      if (!trimmed) throw new Error('剧集名称不能为空')
      if (trimmed === episode.title) return

      if (episode.kind === 'chapter') {
        const updated = await updateChapter(episode.id, { title: trimmed })
        setEpisodes((prev) =>
          prev.map((item) =>
            item.key === episode.key
              ? { ...item, title: updated.title || trimmed, chapter: updated }
              : item,
          ),
        )
        if (activeMetaRef.current?.kind === 'chapter' && activeMetaRef.current.episodeId === episode.id) {
          activeMetaRef.current = { ...activeMetaRef.current, flowName: trimmed }
          useUIStore.setState((state) => ({
            currentChapter: state.currentChapter ? { ...state.currentChapter, chapterTitle: trimmed } : state.currentChapter,
          }))
        }
        return
      }

      // 项目主集（flow）重命名：保留节点与连线数据，更新服务端 flow 名称
      let nodes: Node[] = []
      let edges: Edge[] = []
      const isCurrentActive = activeMetaRef.current?.kind === 'flow' && activeMetaRef.current.flowId === episode.id
      if (isCurrentActive) {
        const rf = useRFStore.getState()
        nodes = withoutWorkflowExecutionProjectionNodes(rf.nodes)
        edges = withoutWorkflowExecutionProjectionEdges(rf.edges)
      } else {
        const latest = await getServerFlow(episode.id).catch(() => episode.flow ?? null)
        nodes = Array.isArray(latest?.data?.nodes) ? (latest.data.nodes as Node[]) : []
        edges = Array.isArray(latest?.data?.edges) ? (latest.data.edges as Edge[]) : []
      }
      const saved = await saveProjectFlow({
        id: episode.id,
        projectId: selectedProject.id,
        name: trimmed,
        nodes,
        edges,
      })
      setEpisodes((prev) =>
        prev.map((item) =>
          item.key === episode.key
            ? {
                ...item,
                title: saved.name || trimmed,
                flow: item.flow ? { ...item.flow, name: saved.name || trimmed } : item.flow,
              }
            : item,
        ),
      )
      if (isCurrentActive && activeMetaRef.current) {
        activeMetaRef.current = { ...activeMetaRef.current, flowName: saved.name || trimmed }
        useUIStore.setState((state) => ({
          currentFlow: { ...state.currentFlow, name: saved.name || trimmed },
        }))
      }
    },
    [selectedProject],
  )

  const removeEpisode = React.useCallback(
    async (episode: StudioEpisodeItem) => {
      if (!selectedProject) throw new Error('请先选择或创建项目')
      if (episode.kind !== 'chapter') {
        throw new Error('项目主集不可直接删除，可双击重命名或直接删除整个项目')
      }
      if (activeMetaRef.current?.kind === 'chapter' && activeMetaRef.current.episodeId === episode.id) {
        cancelScheduledAutoSave()
      }
      await deleteChapter(episode.id)
      const fallback = episodes.find((item) => item.key !== episode.key)
      await loadEpisodesForProject(selectedProject, fallback?.key)
    },
    [cancelScheduledAutoSave, episodes, loadEpisodesForProject, selectedProject],
  )

  const scope = React.useMemo<CreativeGuideScope | null>(() => {
    if (!selectedProject || !selectedEpisode) return null
    if (selectedEpisode.kind === 'chapter') {
      return {
        projectId: selectedProject.id,
        flowId: selectedEpisode.id,
        chapterId: selectedEpisode.id,
      }
    }
    return {
      projectId: selectedProject.id,
      flowId: selectedEpisode.id,
    }
  }, [selectedEpisode, selectedProject])

  const updateNodePrompt = React.useCallback(
    async (nodeId: string, nextPrompt: string) => {
      const graph = useRFStore.getState()
      const expected = scope?.chapterId ? 'chapter:' + scope.chapterId : 'flow:' + scope?.flowId
      if (!scope || graph.graphProvenanceKey !== expected || !graph.nodes.some((node) => node.id === nodeId)) {
        throw new Error('当前剧集已切换或目标已移除，请核对后再保存。')
      }
      const normalized = nextPrompt.trim()
      useRFStore.setState((state) => ({
        nodes: state.nodes.map((node) => {
          if (node.id !== nodeId) return node
          const d = (node.data as Record<string, unknown>) ?? {}
          const isVideoShot = String(d.kind ?? '') === 'video'
          return {
            ...node,
            data: {
              ...d,
              ...(isVideoShot ? buildShotPromptUpdatePatch(normalized) : { prompt: normalized }),
            },
          }
        }),
      }))
      useUIStore.setState({ isDirty: true })
      await persistCodexCanvasBeforeDispatch({
        flowId: scope.chapterId ? null : scope.flowId,
        chapterId: scope.chapterId ?? null,
      })
    },
    [scope],
  )

  return {
    projects,
    selectedProject,
    episodes,
    selectedEpisode,
    scope,
    loadingProjects,
    loadingEpisode,
    error,
    setError,
    refreshProjects,
    selectProject,
    selectEpisode: (episode: StudioEpisodeItem) => {
      if (selectedProject) void activateEpisode(selectedProject, episode)
    },
    createProject,
    removeProject,
    createEpisode,
    renameEpisode,
    removeEpisode,
    updateNodePrompt,
    persistCurrentFlow,
  }
}
