import React from 'react'
import { AppShell, Box, Group } from '@mantine/core'
import { IconPalette } from '@tabler/icons-react'
import { useUIStore } from '../ui/uiStore'
import { useIsAdmin } from '../auth/isAdmin'
import AgentAdminWorkbenchPanel from '../ui/AgentAdminWorkbenchPanel'
import { useAgentCanvasDeepLink } from '../ui/agent-task-execution/useAgentCanvasDeepLink'
import { useRFStore } from '../canvas/store'
import { CanvasHeaderActions } from '../ui/CanvasHeaderActions'
import { CanvasViewSwitcher } from '../canvas/workbench/CanvasViewSwitcher'
import { CanvasShareTransferMenu } from '../ui/CanvasShareTransferMenu'
import { ProductionFileImportModal } from '../ui/production/ProductionFileImportModal'
import { useCanvasFileTransfer } from '../ui/useCanvasFileTransfer'
import { ProjectConfigChip } from '../ui/projectConfig/ProjectConfigChip'
import GithubGate from '../auth/GithubGate'
import BodyPortal from '../ui/BodyPortal'
import { CanvasLoadingScreen } from '../ui/CanvasLoadingScreen'
import FloatingNav from '../ui/FloatingNav'
import AddNodePanel from '../ui/AddNodePanel'
import ProjectPanel from '../ui/ProjectPanel'
import AssetManagerDrawer from '../ui/AssetManagerDrawer'
import CanvasStyleLibraryPanel from '../ui/styleLibrary/CanvasStyleLibraryPanel'
import ModelPanel from '../ui/local-models/LocalModelPanel'
import GenerationHistoryPanel from '../ui/GenerationHistoryPanel'
import TaskInboxPanel from '../ui/TaskInboxPanel'
import { ExecutionLogModal } from '../ui/ExecutionLogModal'
import { WorkflowExecutionSnapshotHost } from '../ui/WorkflowExecutionSnapshotHost'
import AiChatDialog from '../ui/chat/AiChatDialog'
import { ChapterCreativeSettingsPopover } from '../ui/chapter/ChapterCreativeSettingsPopover'
import DirectorPetLauncher from '../ui/DirectorPetLauncher'
import { CanvasAssistantSurface } from '../canvas/workbench/CanvasAssistantSurface'
import PreviewModal from '../ui/PreviewModal'
import { PublishModal } from '../ui/PublishModal'
import { ToastHost, toast } from '../ui/toast'
import { useAuth } from '../auth/store'
import ChapterCanvasPage from './ChapterCanvasPage'
import { getChapterWorkbench } from '../api/server'
import type { ChapterCreativeOverride } from '../api/server'
import { parseChapterCreativeOverride } from './chapterCreative'
import { CanvasEpisodeHeader } from '../ui/chapter/CanvasEpisodeHeader'
import {
  applyChapterProjectRouteMetadata,
  useChapterProjectRouteBinding,
} from './useChapterProjectRouteBinding'
import {
  CHAPTER_META_UPDATED_EVENT,
  readChapterMetaUpdate,
} from './chapterMetaEvents'

type ChapterCanvasFullPageProps = {
  projectId: string
  bookId: string | null
  chapterId: string
}

type ChapterMeta = {
  chapterId: string
  projectName: string
  chapterTitle: string
  creativeOverride: ChapterCreativeOverride | null
}

// 切章时从本地缓存读取对应章节的标题与配置。
const chapterMetaMemCache = new Map<string, ChapterMeta>()

export default function ChapterCanvasFullPage({
  projectId,
  bookId,
  chapterId,
}: ChapterCanvasFullPageProps): JSX.Element {
  const auth = useAuth()
  const isAdmin = useIsAdmin()
  const setCurrentChapterCreativeOverride = useUIStore((s) => s.setCurrentChapterCreativeOverride)
  const setActivePanel = useUIStore((s) => s.setActivePanel)
  const [workbenchOpen, setWorkbenchOpen] = React.useState(false)
  const [meta, setMeta] = React.useState<ChapterMeta | null>(null)
  const [err, setErr] = React.useState<string | null>(null)
  const [effectiveBookId, setEffectiveBookId] = React.useState<string | null>(bookId)
  const saveRef = React.useRef<(() => Promise<void>) | null>(null)
  const [chapterSettingsOpen, setChapterSettingsOpen] = React.useState(false)
  const [publishModalOpen, setPublishModalOpen] = React.useState(false)
  const [executionLogId, setExecutionLogId] = React.useState<string | null>(null)
  const canvasTransfer = useCanvasFileTransfer()
  const copyShareLink = () => {
    const url = new URL('/share', window.location.origin)
    url.searchParams.set('projectId', projectId)
    void navigator.clipboard.writeText(url.toString()).then(
      () => toast('链接已复制', 'success'),
      () => toast(`请手动复制：${url}`, 'info'),
    )
  }

  useAgentCanvasDeepLink({
    projectId,
    chapterId,
    routeKey: `${projectId}:${chapterId}`,
    onOpenExecutionWorkbench: () => setWorkbenchOpen(true),
  })

  // 章节路由是项目上下文的唯一生命周期 owner。先按 URL 同步绑定 projectId，
  // 让目录/资产面板无需等待 workbench 请求即可加载；workbench 返回后再补齐真实名称与团队。
  // StrictMode 会重放 setup → cleanup → setup，因此 cleanup 必须与 setup 在同一层成对存在。
  useChapterProjectRouteBinding(projectId)

  React.useEffect(() => {
    setCurrentChapterCreativeOverride(null)
    let alive = true
    ;(async () => {
      try {
        const wb = await getChapterWorkbench(chapterId)
        if (!alive) return
        const projectName = wb.project?.name || ''
        applyChapterProjectRouteMetadata({
          projectId,
          projectName,
          teamId: wb.project.teamId ?? null,
        })
        const sourceBookId = wb.chapter.sourceBookId
        const resolvedBookId = bookId || (sourceBookId ? String(sourceBookId).trim() : null) || null
        setEffectiveBookId(resolvedBookId)
        const resolvedMeta: ChapterMeta = {
          chapterId,
          projectName,
          chapterTitle: wb.chapter.title || '(untitled)',
          creativeOverride: parseChapterCreativeOverride(wb.chapter.styleProfileOverride),
        }
        chapterMetaMemCache.set(chapterId, resolvedMeta)
        setMeta(resolvedMeta)
      } catch (e: unknown) {
        if (alive) setErr(e instanceof Error ? e.message : String(e))
      }
    })()
    return () => {
      alive = false
    }
  }, [chapterId, projectId, bookId, setCurrentChapterCreativeOverride])

  // 当前章节权威 meta：仅当 `meta` 状态确属当前 chapterId 才用它，否则退回按章缓存（暖切同步命中）。
  // 绝不把上一章的 meta（陈旧 `meta` 状态）当作当前章的种子文本，从根上消除「先显示上一章文本」。
  const activeMeta = (meta && meta.chapterId === chapterId)
    ? meta
    : (chapterMetaMemCache.get(chapterId) ?? null)

  React.useEffect(() => {
    setCurrentChapterCreativeOverride(activeMeta?.creativeOverride ?? null)
    return () => setCurrentChapterCreativeOverride(null)
  }, [activeMeta?.chapterId, activeMeta?.creativeOverride, chapterId, setCurrentChapterCreativeOverride])

  const handleChapterCreativeOverrideChange = React.useCallback((next: ChapterCreativeOverride | null) => {
    setMeta((current) => current && current.chapterId === chapterId
      ? { ...current, creativeOverride: next }
      : current)
    const cached = chapterMetaMemCache.get(chapterId)
    if (cached) chapterMetaMemCache.set(chapterId, { ...cached, creativeOverride: next })
    setCurrentChapterCreativeOverride(next)
  }, [chapterId, setCurrentChapterCreativeOverride])

  React.useEffect(() => {
    const handleChapterMetaUpdate = (event: Event) => {
      const update = readChapterMetaUpdate(event)
      if (!update || update.chapterId !== chapterId) return
      setMeta((current) => {
        if (!current || current.chapterId !== chapterId) return current
        const next: ChapterMeta = {
          ...current,
          chapterTitle: update.title,
        }
        chapterMetaMemCache.set(chapterId, next)
        return next
      })
    }
    window.addEventListener(CHAPTER_META_UPDATED_EVENT, handleChapterMetaUpdate)
    return () => window.removeEventListener(CHAPTER_META_UPDATED_EVENT, handleChapterMetaUpdate)
  }, [chapterId])

  // 一旦渲染过章节画布就保持挂载：冷切（新章 meta 尚未到）也不回退到「加载中」占位，
  // 否则会卸载 ChapterCanvasPage → Canvas 重挂，倒退回之前根治过的切章重挂闪烁。
  const everRenderedPageRef = React.useRef(false)
  const showChapterPage = !!activeMeta || everRenderedPageRef.current
  if (showChapterPage) everRenderedPageRef.current = true

  return (
    <AppShell
      data-compact={'false'}
      header={{ height: 0, offset: false }}
      padding={0}
      styles={{
        main: {
          paddingTop: 0,
          paddingLeft: 0,
          paddingRight: 0,
          background: 'var(--mantine-color-body)',
          overflow: 'hidden',
        },
      }}
    >
      <AppShell.Header className="app-shell-header" />
      <AppShell.Main className="app-shell-main">
        <Box
          className="app-shell-main-box"
          onClick={(e) => {
            const el = e.target as HTMLElement
            if (!el.closest('[data-ux-floating]') && !el.closest('[data-ux-panel]')) {
              setActivePanel(null)
            }
          }}
        >
          <GithubGate className="app-github-gate">
            {err ? (
              <div className="chapter-canvas-error" style={{ padding: 16, color: 'red' }}>{err}</div>
            ) : !showChapterPage ? (
              <CanvasLoadingScreen fixed />
            ) : (
              <ChapterCanvasPage
                projectId={projectId}
                bookId={effectiveBookId}
                chapterId={chapterId}
                chapterTitle={activeMeta?.chapterTitle ?? ''}
                saveRef={saveRef}
              />
            )}
          </GithubGate>
        </Box>
      </AppShell.Main>

      <ToastHost className="app-toast-host" />
      <ExecutionLogModal
        className="chapter-execution-log-modal"
        opened={Boolean(executionLogId)}
        executionId={executionLogId}
        onClose={() => setExecutionLogId(null)}
      />
      <WorkflowExecutionSnapshotHost
        onOpenLog={setExecutionLogId}
      />

      <BodyPortal>
        <div className="app-header-overlay">
          <Group className="app-header" justify="space-between" p="sm" wrap="nowrap">
            <Group className="app-header-left" gap="xs" wrap="nowrap">
              <CanvasEpisodeHeader projectId={projectId} chapterId={chapterId}/>
            </Group>
            <CanvasViewSwitcher/>
            <Group className="app-header-actions" gap="xs" wrap="nowrap">
              <CanvasHeaderActions
                shareMenu={<CanvasShareTransferMenu onPublish={() => setPublishModalOpen(true)}
                  onCopyShareLink={copyShareLink} {...canvasTransfer.actions} />}
                configuration={<ProjectConfigChip showRoleSkillConfig={Boolean(auth.user)} extraActions={[
                  { key: 'chapter', label: '本集导演 / 影调', description: '当前制作集的导演与风格覆盖', icon: <IconPalette size={17} />, onClick: () => setChapterSettingsOpen(true) },
                ]} />}
              />
              <ChapterCreativeSettingsPopover opened={chapterSettingsOpen} onClose={() => setChapterSettingsOpen(false)}
                projectId={projectId} chapterId={chapterId} override={activeMeta?.creativeOverride ?? null}
                onOverrideChange={handleChapterCreativeOverrideChange} />
              {canvasTransfer.inputs}
            </Group>
          </Group>
        </div>
        <FloatingNav className="app-floating-nav" />
        {auth.user ? (
          <>
            <CanvasAssistantSurface><DirectorPetLauncher /><AiChatDialog className="app-ai-chat-dialog" /></CanvasAssistantSurface>
          </>
        ) : null}
        <AddNodePanel className="app-add-node-panel" />
        <CanvasStyleLibraryPanel />
        <ProjectPanel />
        <AssetManagerDrawer />
        <ModelPanel />
        <GenerationHistoryPanel />
        <TaskInboxPanel />
      </BodyPortal>
      {auth.user && !auth.user.guest ? (
        <AgentAdminWorkbenchPanel
          className="chapter-agent-admin-workbench-panel"
          opened={workbenchOpen}
          projectId={projectId}
          bookId={effectiveBookId}
          chapterId={chapterId}
          canEditGlobal={isAdmin}
          canEditProject={isAdmin}
          onClose={() => setWorkbenchOpen(false)}
        />
      ) : null}
      <PreviewModal />
      <ProductionFileImportModal />
      <PublishModal
        opened={publishModalOpen}
        onClose={() => setPublishModalOpen(false)}
        projectId={projectId}
        projectName={activeMeta?.projectName || ''}
        sourceName={activeMeta?.chapterTitle || ''}
        sourceLabel={`${activeMeta?.projectName || '未命名项目'} · 章节`}
        ownerType="chapter"
        ownerId={chapterId}
        sourceChapterTitle={activeMeta?.chapterTitle || ''}
      />
    </AppShell>
  )
}
