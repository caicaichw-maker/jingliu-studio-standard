import { useCallback, useEffect, useRef, useState } from 'react'
import { createProjectChapter, listMaterialAssets, listProjectChapters, listProjectFlows, type ChapterDto, type FlowDto, type MaterialAssetDto } from '../../api/server'
import { buildProjectChapterCatalog } from '../../ui/chapter/projectChapterCatalogModel'
import { CHAPTER_META_UPDATED_EVENT, readChapterMetaUpdate } from '../../projects/chapterMetaEvents'
import { persistCodexCanvasBeforeDispatch } from '../../ui/chat/codex/codexCanvasPersistence'
import { buildProjectChapterCanvasUrl, buildStudioUrl } from '../../utils/appRoutes'
import { spaNavigate } from '../../utils/spaNavigate'
import { assertWorkbenchScope, requireWorkbenchScope } from './workbenchScope'
import { availableProjectMaterials, sortProductionChapters } from './novelProductionModel'

type NovelResources = { projectId: string; flows: FlowDto[]; chapters: ChapterDto[]; materials: MaterialAssetDto[] }

export function useNovelProduction(projectId: string | undefined, enabled: boolean) {
  const [resources, setResources] = useState<NovelResources | null>(null)
  const [loading, setLoading] = useState(false), [error, setError] = useState('')
  const [revision, refresh] = useState(0), [switching, setSwitching] = useState(false)
  const switchLock = useRef(false)
  useEffect(() => {
    if (!enabled || !projectId) return
    let alive = true
    setLoading(true); setError('')
    void Promise.all([listProjectChapters(projectId), listMaterialAssets({ projectId }), listProjectFlows(projectId)]).then(([chapters, materials, flows]) => {
      if (alive) setResources({ projectId, flows, chapters: sortProductionChapters(chapters), materials: availableProjectMaterials(materials, projectId) })
    }).catch((failure: unknown) => {
      if (alive) setError(`加载制作集与项目素材失败：${failure instanceof Error ? failure.message : String(failure)}`)
    }).finally(() => { if (alive) setLoading(false) })
    return () => { alive = false }
  }, [enabled, projectId, revision])
  useEffect(() => {
    if (!enabled || !projectId) return
    const onMetadata = (event: Event) => { if (readChapterMetaUpdate(event)) refresh(value => value + 1) }
    window.addEventListener(CHAPTER_META_UPDATED_EVENT, onMetadata)
    return () => window.removeEventListener(CHAPTER_META_UPDATED_EVENT, onMetadata)
  }, [enabled, projectId])
  const openChapter = useCallback(async (entryKey: string) => {
    if (switchLock.current) return
    switchLock.current = true; setSwitching(true); setError('')
    try {
      const scope = requireWorkbenchScope()
      if (scope.projectId !== projectId || resources?.projectId !== projectId) throw new Error('项目已切换，请重新选择制作集')
      const entry = buildProjectChapterCatalog(scope.projectId, resources.flows, resources.chapters).find(item => item.key === entryKey)
      if (!entry) throw new Error('目标制作集不属于当前项目，请刷新制作集')
      if (entry.kind === 'chapter' ? scope.chapterId === entry.chapter.id : !scope.chapterId && scope.flowId === entry.flow.id) return
      await persistCodexCanvasBeforeDispatch({ flowId: scope.flowId, chapterId: scope.chapterId })
      assertWorkbenchScope(scope)
      spaNavigate(entry.kind === 'chapter'
        ? buildProjectChapterCanvasUrl(scope.projectId, entry.chapter.id)
        : buildStudioUrl({ projectId: scope.projectId, ownerType: 'project', ownerId: scope.projectId, flowId: entry.flow.id }))
    } catch (failure: unknown) { setError(failure instanceof Error ? failure.message : String(failure)) }
    finally { switchLock.current = false; setSwitching(false) }
  }, [projectId, resources])
  const createEpisode = useCallback(async (input: { title: string; summary: string; continueCurrent: boolean; handoffNote: string }): Promise<boolean> => {
    if (switchLock.current) return false
    switchLock.current = true; setSwitching(true); setError('')
    try {
      const scope = requireWorkbenchScope()
      if (scope.projectId !== projectId) throw new Error('项目已切换，请重新新建一集')
      if (!input.title.trim()) throw new Error('请填写本集名称')
      await persistCodexCanvasBeforeDispatch({ flowId: scope.flowId, chapterId: scope.chapterId })
      assertWorkbenchScope(scope)
      const created = await createProjectChapter(scope.projectId, { title: input.title.trim(), summary: input.summary.trim(), productionEpisode: {
        previousCanvas: input.continueCurrent ? { projectId: scope.projectId, kind: scope.chapterId ? 'chapter' : 'flow', canvasId: scope.chapterId || scope.flowId! } : null,
        handoffNote: input.handoffNote.trim(),
      } })
      setResources(current => current?.projectId === scope.projectId ? { ...current, chapters: sortProductionChapters([...current.chapters, created]) } : current)
      try { assertWorkbenchScope(scope) } catch { throw new Error(`「${created.title}」已创建。当前画布已切换，请在制作集列表选择该集；无需重复新建。`) }
      spaNavigate(buildProjectChapterCanvasUrl(scope.projectId, created.id))
      return true
    } catch (failure: unknown) { setError(failure instanceof Error ? failure.message : String(failure)); return false }
    finally { switchLock.current = false; setSwitching(false) }
  }, [projectId])
  const current = resources?.projectId === projectId ? resources : null
  return { entries: current ? buildProjectChapterCatalog(current.projectId, current.flows, current.chapters) : [], chapters: current?.chapters ?? [], materials: current?.materials ?? [], loading: enabled && loading, error: enabled ? error : '', switching, openChapter, createEpisode, refresh: () => refresh(value => value + 1) }
}
