import { NativeInsetsContext, clearInsets } from '../canvas/workbench/doubao/nativeSurfaceLayout'
import { OrbitReport, useOrbitPreferences, type OrbitTask } from './studioOrbitState'
import { OrbitHint, StudioOrbit } from './StudioOrbit'
import { StudioPreferences } from './StudioPreferences'
import React from 'react'
import { Modal, Popover, TextInput } from '@mantine/core'
import {
  IconArrowUpCircle,
  IconDots,
  IconSettings,
} from '@tabler/icons-react'
import { IS_DELIVERY_BUILD } from './studioFeatureFlags'
import { fetchSkillStudioStatus, type SkillStudioStatus } from './studioSkillApi'
import { playGenerationSound } from '../ui/generationSound'
import jingliuMark from '../canvas/workbench/jingliu-j.svg'
import { useWorkbenchAppearanceStore } from '../canvas/workbench/doubao/workbenchAppearanceStore'
import { useRFStore } from '../canvas/store'
import { useAuth } from '../auth/store'
import { syncGenericVideoNodeOnce, syncImageNodeOnce } from '../runner/remoteRunner'
import { isWorkflowOwnedMediaNodeData } from '../runner/mediaTaskRuntime'
import { useDoubaoCanvasId } from '../ui/doubao/doubaoCanvasScope'
import { useCanvasNodeSync } from '../ui/doubao/useCanvasNodeSync'
import { isDoubaoDesktopModel } from '../ui/doubao/doubaoVideoModel'
import ModelSettingsModal from '../ui/local-models/ModelSettingsModal'
import PreviewModal from '../ui/PreviewModal'
import { modelConnectionsApi, type ModelConnection } from '../ui/local-models/modelConnectionsApi'
import { MODEL_REFRESH_EVENT } from '../config/useModelOptions'
import { projectStudioEpisodeData, resolveScriptStageStatus } from './studioProjectData'
import { useStudioProjectScope } from './useStudioProjectScope'
import { useStudioStore } from './studioStore'
import { isDoubaoCanvasCurrent } from '../ui/doubao/doubaoCanvasScope'
import { StandardProModal, type ProDemoKind } from './standard/StandardProModal'
import { StudioStepperBar } from './StudioStepperBar'
import { useTopbarStepperAnchor } from './useTopbarStepperAnchor'
import { StudioProjectEpisodeBreadcrumb } from './StudioProjectEpisodeBreadcrumb'
import { StudioLeftRail } from './StudioLeftRail'
import { StudioScriptStage } from './StudioScriptStage'
import {
  clearProjectEpisodeStorage,
  loadEpisodeWorkspaceState,
  makeEpisodeScopeKey,
} from './script-stage/studioEpisodeStorage'
import { StudioAssetsStage } from './StudioAssetsStage'
import type { BatchUndo } from './studioShotBatch'
import { StudioShotsStage } from './StudioShotsStage'
import { StudioVideoStage } from './StudioVideoStage'
import { StudioPromptEditorModal } from './StudioPromptEditorModal'
import {
  applyFaceReferenceToAsset,
  generateStudioAsset,
  removeReferenceUrlFromAsset,
} from './studioAssetActions'
import type { FacePresetStyle } from './studioFaceStudio'
import './studioTokens.css'
import './workbenchStudio.css'
import '../styles/dialog-theme.css'
import './studioDialogs.css'


type ToastItem = { id: number; message: string; tone: 'info' | 'success' | 'warn' }

export default function WorkbenchStudioApp(): JSX.Element {
  const appearance = useWorkbenchAppearanceStore((s) => s.appearance)
  const authToken = useAuth((s) => s.token)
  const nodes = useRFStore((s) => s.nodes)
  const edges = useRFStore((s) => s.edges)

  const step = useStudioStore((s) => s.step)
  const setStep = useStudioStore((s) => s.setStep)
  const [doctorRequest, setDoctorRequest] = React.useState<{ text: string; id: string; index: number } | null>(null)
  const editing = false
  const [proModalOpen, setProModalOpen] = React.useState(false)
  const [proModalReason, setProModalReason] = React.useState<string | undefined>(undefined)
  const [proModalDemo, setProModalDemo] = React.useState(false)
  const [proModalDemoKind, setProModalDemoKind] = React.useState<ProDemoKind>('ai-edit')
  const openProModal = React.useCallback((reason?: string, showDemo = false, kind: ProDemoKind = 'ai-edit') => {
    setProModalReason(reason)
    setProModalDemo(showDemo)
    setProModalDemoKind(kind)
    setProModalOpen(true)
  }, [])
  const [dispatching, setDispatching] = React.useState(false)
  const warnDispatching = () => notify('还在派发分镜，请等派发完成，或先停止派发再切换。', 'warn')
  const selectProductionStep = (target: typeof step) => {
    if (dispatching && target !== 3) return warnDispatching()
        setStep(target)
  }
  const productionView = useStudioStore((s) => s.productionView)
  const openProduction = useStudioStore((s) => s.openProduction)
  const showOverview = (shotId?: string) => {
    if (dispatching) return warnDispatching()
        if (!shotId && !editing && step === 3 && productionView === 'overview') return
    const store = useStudioStore.getState()
    const id = shotId ?? store.focusedShotId
    if (id && shots.some((shot) => shot.id === id)) {
      store.setFocusedShotId(id)
      store.requestScrollTo({ kind: 'shot', id, expandPrompt: Boolean(shotId) })
    }
    openProduction('overview')
  }
  const promptEditor = useStudioStore((s) => s.promptEditor)
  const openPromptEditor = useStudioStore((s) => s.openPromptEditor)
  const closePromptEditor = useStudioStore((s) => s.closePromptEditor)
  const setAgentMode = useStudioStore((s) => s.setAgentMode)
  const setSelectedMsxSkillKey = useStudioStore((s) => s.setSelectedMsxSkillKey)
  const setSelectedScreenplaySkillKey = useStudioStore((s) => s.setSelectedScreenplaySkillKey)
  const setMsxPreview = useStudioStore((s) => s.setMsxPreview)
  const setMsxRawJson = useStudioStore((s) => s.setMsxRawJson)
  const bumpSkillCatalogRevision = useStudioStore((s) => s.bumpSkillCatalogRevision)
  const episodeScriptProgress = useStudioStore((s) => s.episodeScriptProgress)
  const setEpisodeScriptProgress = useStudioStore((s) => s.setEpisodeScriptProgress)
  const setScriptTextSnapshot = useStudioStore((s) => s.setScriptTextSnapshot)
  const uiFontScale = useStudioStore((s) => s.uiFontScale)
  const setUiFontScale = useStudioStore((s) => s.setUiFontScale)
  const msxMedium = useStudioStore((s) => s.msxSettings.medium)
  const defaultFaceStyle: FacePresetStyle =
    msxMedium === 'live-action' ? 'realistic' : msxMedium === 'cg' ? 'cg' : 'anime'

  React.useEffect(() => {
    document.documentElement.dataset.jlsFontScale = uiFontScale
    return () => {
      delete document.documentElement.dataset.jlsFontScale
    }
  }, [uiFontScale])

  const projectScope = useStudioProjectScope()
  const doubaoCanvasId = useDoubaoCanvasId()
  useCanvasNodeSync(projectScope.selectedProject?.id || '', doubaoCanvasId, { persistOnChange: true })

  // 页面刷新 / 重开后自动接管仍在生成中的图像与视频任务（对齐旧画布 Canvas.tsx 恢复轮询，避免已出图卡在「生图中」）
  const imageSyncingRef = React.useRef<Set<string>>(new Set())
  const videoSyncingRef = React.useRef<Set<string>>(new Set())
  React.useEffect(() => {
    if (!authToken || !projectScope.scope) return

    const tick = () => {
      const state = useRFStore.getState()
      const list = (state.nodes || []) as Array<{ id?: string; data?: Record<string, unknown> }>
      for (const n of list) {
        const data = (n?.data || {}) as Record<string, unknown>
        const kind = String(data.kind || '')
        const status = String(data.status || '')
        const imageTaskId = typeof data.imageTaskId === 'string' ? data.imageTaskId.trim() : ''
        const videoTaskId = typeof data.videoTaskId === 'string' ? data.videoTaskId.trim() : ''
        const pendingImageReceipt = Boolean(imageTaskId && data.canceled !== true)
        if (
          status !== 'running' &&
          status !== 'queued' &&
          !(status === 'error' && pendingImageReceipt)
        ) {
          continue
        }
        if (isWorkflowOwnedMediaNodeData(data)) continue
        const nodeId = String(n.id || '')
        if (!nodeId) continue

        if (kind === 'video') {
          if (isDoubaoDesktopModel(data.videoModel)) continue
          if (!videoTaskId || videoSyncingRef.current.has(nodeId)) continue
          videoSyncingRef.current.add(nodeId)
          void syncGenericVideoNodeOnce(nodeId, useRFStore.getState).finally(() => {
            videoSyncingRef.current.delete(nodeId)
          })
          continue
        }

        if (imageTaskId && !imageSyncingRef.current.has(nodeId)) {
          imageSyncingRef.current.add(nodeId)
          void syncImageNodeOnce(nodeId, useRFStore.getState).finally(() => {
            imageSyncingRef.current.delete(nodeId)
          })
        }
      }
    }

    tick()
    const timer = window.setInterval(tick, 3500)
    return () => window.clearInterval(timer)
  }, [authToken, projectScope.scope])

  const { assets, shots, stats } = React.useMemo(
    () => projectStudioEpisodeData(nodes, edges),
    [nodes, edges],
  )

  // 当切项目/剧集且不在步骤①时，同步初始化本地剧本草稿摘要，确保步骤条状态单源一致
  const currentScopeKey = makeEpisodeScopeKey(projectScope.scope)
  const [batchHistory, setBatchHistory] = React.useState<BatchUndo[]>([])
  React.useLayoutEffect(() => {
    setDoctorRequest(null)
    setBatchHistory([])
    useStudioStore.setState({ focusedShotId: null, scrollTarget: null, activeScrollItemId: '' })
  }, [currentScopeKey])
  const enterEditor = (reason?: unknown) => {
    const text = typeof reason === 'string' && reason.trim() ? reason : ''
    const isConcurrent = /并发|多账号/.test(text)
    openProModal(
      text || "第四步「AI 自动剪辑台」（活水母 3D 自动铺轨、离线语音字幕、红光去静音、四轨剪映草稿）为镜流 Studio Pro 核心能力。",
      true,
      isConcurrent ? 'concurrent' : 'ai-edit',
    )
  }
  React.useEffect(() => {
    if (!currentScopeKey) {
      setEpisodeScriptProgress(null)
      setScriptTextSnapshot('')
      return
    }
    const stored = loadEpisodeWorkspaceState(currentScopeKey)
    setEpisodeScriptProgress({
      scopeKey: currentScopeKey,
      scriptChars: stored.scriptText.trim().length,
      draftAssetsCount: stored.assets.length,
      draftShotsCount: stored.shots.length,
      syncedToWorkbench: stored.syncedToWorkbench,
    })
    setScriptTextSnapshot(stored.scriptText)
  }, [currentScopeKey, setEpisodeScriptProgress, setScriptTextSnapshot])

  const activeScriptProgress =
    episodeScriptProgress?.scopeKey === currentScopeKey ? episodeScriptProgress : null
  const scriptStatus = React.useMemo(
    () => resolveScriptStageStatus(activeScriptProgress, stats),
    [activeScriptProgress, stats],
  )

  const [modelSettingsOpen, setModelSettingsOpen] = React.useState(false)
  const [skillWorkshopOpen, setSkillWorkshopOpen] = React.useState(false)
  const [skillStudioStatus, setSkillStudioStatus] = React.useState<SkillStudioStatus | null>(null)
  const [imageConnections, setImageConnections] = React.useState<ModelConnection[]>([])
  const [videoConnections, setVideoConnections] = React.useState<ModelConnection[]>([])
  const [newProjectModalOpen, setNewProjectModalOpen] = React.useState(false)
  const [newProjectName, setNewProjectName] = React.useState('')
  const [deleteProjectTarget, setDeleteProjectTarget] = React.useState<{ id: string; name: string } | null>(null)
  const [deletingProject, setDeletingProject] = React.useState(false)
  const { prefs, settings } = useOrbitPreferences()
  const [nativeInsets, setNativeInsets] = React.useState(clearInsets)
  const [orbitTasks, reportOrbit] = React.useState<OrbitTask[]>([])
  const [moreMenuOpen, setMoreMenuOpen] = React.useState(false)
  const [toasts, setToasts] = React.useState<ToastItem[]>([])
  const [soundEnabled, setSoundEnabled] = React.useState<boolean>(() => {
    try {
      return window.localStorage.getItem('jls_sound_enabled') !== '0'
    } catch {
      return true
    }
  })
  const soundEnabledRef = React.useRef(soundEnabled)
  soundEnabledRef.current = soundEnabled

  const toggleSound = React.useCallback(() => {
    setSoundEnabled((prev) => {
      const next = !prev
      soundEnabledRef.current = next
      try {
        window.localStorage.setItem('jls_sound_enabled', next ? '1' : '0')
      } catch {
        /* ignore */
      }
      if (next) playGenerationSound('success')
      return next
    })
  }, [])

  const notify = React.useCallback((message: string, tone: 'info' | 'success' | 'warn' = 'info') => {
    const id = Date.now() + Math.random()
    setToasts((prev) => [...prev.slice(-3), { id, message, tone }])
    if (soundEnabledRef.current) {
      if (tone === 'success') playGenerationSound('success')
      else if (tone === 'warn') playGenerationSound('error')
    }
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((item) => item.id !== id))
    }, 3600)
  }, [])

  const prevMediaSnapshotRef = React.useRef<{ scopeKey: string; readyAssets: number; doneVideos: number } | null>(null)
  React.useEffect(() => {
    const scopeKey = projectScope.selectedEpisode?.key ?? ''
    const prev = prevMediaSnapshotRef.current
    if (
      prev &&
      scopeKey &&
      prev.scopeKey === scopeKey &&
      soundEnabledRef.current &&
      (stats.readyAssets > prev.readyAssets || stats.doneVideos > prev.doneVideos)
    ) {
      playGenerationSound('success')
    }
    prevMediaSnapshotRef.current = {
      scopeKey,
      readyAssets: stats.readyAssets,
      doneVideos: stats.doneVideos,
    }
  }, [projectScope.selectedEpisode?.key, stats.readyAssets, stats.doneVideos])

  const loadModelConnections = React.useCallback(async () => {
    try {
      const all = await modelConnectionsApi.list()
      const images = all.filter((item) => item.kind === 'image' && item.enabled)
      const rawVideos = all.filter((item) => item.kind === 'video' && item.enabled)
      const videos: ModelConnection[] = rawVideos.flatMap((conn) => {
        if (conn.model) return [conn]
        const selectedModels = Array.isArray(conn.meta?.videoModels)
          ? conn.meta.videoModels.filter((m): m is string => typeof m === 'string' && m.trim().length > 0)
          : []
        if (selectedModels.length === 0) return [conn]
        return selectedModels.map((modelName) => ({
          ...conn,
          id: `${conn.id}::${modelName}`,
          name: `${conn.name} · ${modelName}`,
          model: modelName,
          requestModelKey: `local:${conn.id}/${encodeURIComponent(modelName)}`,
        }))
      })
      setImageConnections(images)
      setVideoConnections(videos)
    } catch {
      setImageConnections([])
      setVideoConnections([])
    }
  }, [])

  React.useEffect(() => {
    void loadModelConnections()
  }, [loadModelConnections])

  React.useEffect(() => {
    if (typeof window === 'undefined') return
    const handleRefresh = () => {
      void loadModelConnections()
    }
    window.addEventListener(MODEL_REFRESH_EVENT, handleRefresh)
    return () => window.removeEventListener(MODEL_REFRESH_EVENT, handleRefresh)
  }, [loadModelConnections])

  React.useEffect(() => {
    if (IS_DELIVERY_BUILD) return
    let active = true
    void fetchSkillStudioStatus()
      .then((status) => {
        if (active && status.enabled) setSkillStudioStatus(status)
      })
      .catch(() => {
        /* 交付后端或离线时自动隐藏 */
      })
    return () => {
      active = false
    }
  }, [])

  const hasCustomTitleBar =
    typeof window !== 'undefined' && Boolean(window.mingDesktop?.setTitleBarOverlay)

  React.useLayoutEffect(() => {
    const baseScheme = appearance === 'light' ? 'light' : 'dark'
    document.documentElement.dataset.mingWorkbench = baseScheme
    document.documentElement.dataset.mingPalette = appearance
    document.documentElement.setAttribute('data-mantine-color-scheme', baseScheme)
    void window.mingDesktop?.setTitleBarOverlay?.(appearance)?.catch?.(() => undefined)
  }, [appearance])

  React.useEffect(() => {
    const editor = window.jingliuEditor
    if (!editor) return
    void editor.setTheme({ appearance, fontScale: uiFontScale }).catch((cause: unknown) => {
      console.error('[studio-editor] 主题与字号同步失败', cause)
    })
  }, [appearance, uiFontScale])

  const handleCreateProject = async () => {
    try {
      const created = await projectScope.createProject(newProjectName)
      setNewProjectName('')
      setNewProjectModalOpen(false)
      setMsxPreview(null)
      setMsxRawJson('')
      setStep(1)
      notify(`已创建项目「${created.name}」，可直接开始剧本创作`, 'success')
    } catch (cause: unknown) {
      notify(cause instanceof Error ? cause.message : '创建项目失败', 'warn')
    }
  }

  const handleConfirmDeleteProject = async () => {
    if (!deleteProjectTarget || deletingProject) return
    setDeletingProject(true)
    try {
      const wasActive = deleteProjectTarget.id === projectScope.selectedProject?.id
      await projectScope.removeProject(deleteProjectTarget.id)
      clearProjectEpisodeStorage(deleteProjectTarget.id)
      if (wasActive) {
        setMsxPreview(null)
        setMsxRawJson('')
      }
      notify(`已删除项目「${deleteProjectTarget.name}」`, 'success')
      setDeleteProjectTarget(null)
    } catch (cause: unknown) {
      notify(cause instanceof Error ? cause.message : '删除项目失败', 'warn')
    } finally {
      setDeletingProject(false)
    }
  }

  const hasDesktopDoubaoHost =
    typeof window !== 'undefined' && Boolean(window.mingDesktop?.doubaoPlacement)
  const videoView = step === 3 && productionView === 'video'
  const leftRailCollapsed = useStudioStore((s) => s.leftRailCollapsedByStep[step])

  const rootRef = React.useRef<HTMLDivElement | null>(null)
  const [updateVersion, setUpdateVersion] = React.useState<string | null>(null)
  React.useEffect(() => window.mingDesktop?.onUpdateVersion?.(setUpdateVersion), [])
  React.useEffect(() => {
    window.canRestartStudio = () => {
      if (dispatching || projectScope.loadingEpisode || projectScope.loadingProjects || orbitTasks.length || deletingProject || promptEditor || document.querySelector('dialog[open], [role="dialog"], [aria-busy="true"]')) return false
      return !useRFStore.getState().nodes.some(({ data }) =>
        data?.status === 'running' || data?.status === 'queued')
    }
    return () => { delete window.canRestartStudio }
  }, [dispatching, projectScope.loadingEpisode, projectScope.loadingProjects, orbitTasks, deletingProject, promptEditor])
  const topbarRef = React.useRef<HTMLElement | null>(null)
  const brandRef = React.useRef<HTMLDivElement | null>(null)
  const toolsRef = React.useRef<HTMLDivElement | null>(null)
  const stepperSlotRef = React.useRef<HTMLDivElement | null>(null)

  const { compact: stepperCompact, positioned: stepperPositioned } = useTopbarStepperAnchor({
    rootRef,
    topbarRef,
    brandRef,
    toolsRef,
    stepperSlotRef,
    rebindKey: `${editing}:${step}:${videoView ? '1' : '0'}:${leftRailCollapsed ? '1' : '0'}:${uiFontScale}`,
  })

  return (
    <div
      ref={rootRef}
      className="jls-root"
      data-generation-effects={prefs.motion ?? 'full'}
      data-editing={editing || undefined}
      data-appearance={appearance}
      data-font-scale={uiFontScale}
      data-desktop-titlebar={hasCustomTitleBar ? '1' : undefined}
    >
      {/* 1. 48px 融合顶栏：品牌 + 面包屑 + 动态中线对齐步骤条 + 极简工具 */}
      <header ref={topbarRef} className="jls-topbar">
        <div ref={brandRef} className="jls-brand-group">
          <div className="jls-brand-title">
            <img src={jingliuMark} width={22} height={22} alt="镜流" />
            <span>镜流 Studio <em style={{ fontSize: 11, opacity: 0.65, fontStyle: "normal", marginLeft: 4 }}>Standard</em></span>
          </div>

          <span className="jls-sep" aria-hidden="true" />

          <StudioProjectEpisodeBreadcrumb
            editTitle={undefined}
            onOpenPicker={undefined}
            projects={projectScope.projects}
            selectedProject={projectScope.selectedProject}
            loadingProjects={projectScope.loadingProjects}
            episodes={projectScope.episodes}
            selectedEpisode={projectScope.selectedEpisode}
            loadingEpisode={projectScope.loadingEpisode}
            onSelectProject={(projectId) => {
              setMsxPreview(null)
              setMsxRawJson('')
              void projectScope.selectProject(projectId)
            }}
            onOpenNewProject={() => setNewProjectModalOpen(true)}
            onRequestDeleteProject={setDeleteProjectTarget}
            onSelectEpisode={(ep) => {
              setMsxPreview(null)
              setMsxRawJson('')
              projectScope.selectEpisode(ep)
            }}
            onCreateEpisode={() =>
              void projectScope
                .createEpisode()
                .then((ep) => {
                  setMsxPreview(null)
                  setMsxRawJson('')
                  setStep(1)
                  notify(`已新建剧集「${ep.title}」`, 'success')
                })
                .catch((err: unknown) => notify(err instanceof Error ? err.message : '新建剧集失败', 'warn'))
            }
            onRenameEpisode={async (ep, nextTitle) => {
              try {
                await projectScope.renameEpisode(ep, nextTitle)
                notify(`已重命名为「${nextTitle}」`, 'success')
              } catch (err: unknown) {
                notify(err instanceof Error ? err.message : '重命名剧集失败', 'warn')
              }
            }}
            onDeleteEpisode={async (ep) => {
              try {
                await projectScope.removeEpisode(ep)
                setMsxPreview(null)
                setMsxRawJson('')
                notify(`已删除剧集「${ep.title}」`, 'info')
              } catch (err: unknown) {
                notify(err instanceof Error ? err.message : '删除剧集失败', 'warn')
              }
            }}
          />
        </div>

        {/* 宽屏步骤条动态对齐下方内容栏中线，并自动防碰撞回缩与紧凑降级 */}
        <div
          ref={stepperSlotRef}
          className="jls-topbar-stepper-slot"
          data-positioned={stepperPositioned ? 'true' : undefined}
        >
          <StudioStepperBar
            variant="inline"
            compact={stepperCompact}
            step={step}
            stats={stats}
            scriptStatus={scriptStatus}
            editing={editing} onEdit={enterEditor} onSelectStep={selectProductionStep}
            productionView={productionView}
          />
        </div>

        <div ref={toolsRef} className="jls-topbar-tools">
          {updateVersion && (
            <button type="button" className="jls-btn-ghost jls-update-notice"
              title={`查看镜流 Studio ${updateVersion} 更新内容`}
              onClick={() => void window.mingDesktop?.showUpdate?.().catch(() => notify('暂时无法打开更新详情', 'warn'))}>
              <IconArrowUpCircle size={15} aria-hidden="true" />有新版本
            </button>
          )}
          <button type="button" className="jls-pro-pill-btn" onClick={() => openProModal()}>升级 Pro</button>
          {prefs.hint === 'top' && <OrbitHint tasks={orbitTasks} />}
          <button
            type="button"
            className="jls-btn-ghost"
            data-compact="true"
            onClick={() => setModelSettingsOpen(true)}
            title="配置文字推理、图片生图与外部视频模型 API"
          >
            <IconSettings size={14} />
            <span>模型</span>
            {videoConnections.length > 0 && (
              <span className="jls-dot" data-tone="done" />
            )}
          </button>

          <Popover
            opened={moreMenuOpen}
            onChange={setMoreMenuOpen}
            position="bottom-end"
            shadow="md"
            width={328}
            withinPortal
          >
            <Popover.Target>
              <button
                type="button"
                className="jls-btn-icon"
                data-size="sm"
                title="更多设置（界面、星核动效、提示音）"
                aria-label="更多设置"
                onClick={() => setMoreMenuOpen((v) => !v)}
              >
                <IconDots size={15} />
              </button>
            </Popover.Target>
            <Popover.Dropdown p={0} style={{borderRadius:16, overflow:'hidden', maxWidth:'calc(100vw - 20px)'}}>
              <StudioPreferences
                appearance={appearance} font={uiFontScale} setFont={setUiFontScale}
                setTheme={value => useWorkbenchAppearanceStore.setState({ appearance: value })}
                sound={soundEnabled} toggleSound={toggleSound} close={() => setMoreMenuOpen(false)}
                prefs={prefs} controls={settings}
              />
            </Popover.Dropdown>
          </Popover>

        </div>
      </header>

      {/* 2. 窄屏（<1100px）自动回落的独立步骤条 */}
      <StudioStepperBar
        variant="standalone"
        className="jls-stepper-fallback-row"
        step={step}
        stats={stats}
        scriptStatus={scriptStatus}
        editing={editing} onEdit={enterEditor} onSelectStep={selectProductionStep}
        productionView={productionView}
      />

      {!editing && projectScope.error && (
        <div
          role="alert"
          style={{
            padding: '7px 16px',
            background: 'var(--jls-fail-bg)',
            color: 'var(--jls-fail)',
            fontSize: 'var(--jls-fs-sm)',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
          }}
        >
          <span>{projectScope.error}</span>
          <button
            type="button"
            className="jls-btn-ghost"
            data-compact="true"
            onClick={() => void projectScope.refreshProjects()}
          >
            重试加载
          </button>
        </div>
      )}

      {/* 3. 主体：可折叠上下文侧栏 + 主工作区 */}
      <StudioOrbit insets={nativeInsets} dock={toolsRef} tasks={orbitTasks} prefs={prefs} sound={soundEnabled} quiet={editing || (step === 3 && !videoView)}
        resultFor={task => task.kind === 'image' ? assets.find(a=>a.id===task.id)?.imageUrl ?? null
          : task.kind === 'video' ? shots.find(s=>s.id===task.id)?.videoUrl ?? null : null}
      />
      <NativeInsetsContext.Provider value={setNativeInsets}>
      <OrbitReport.Provider value={reportOrbit}>
      
      <div className="jls-body" data-jls-nav-anchor={step === 3 ? '1' : undefined} data-step={step} data-production={step === 3 ? productionView : undefined}>
        {!videoView && (
          <StudioLeftRail
            step={step}
            episodeTitle={projectScope.selectedEpisode?.title ?? '第 01 集'}
            assets={assets}
            shots={shots}
            stats={stats}
            scriptStatus={scriptStatus}
          />
        )}

        <main
          className="jls-main"
          data-frameless={videoView ? '1' : undefined}
          data-jls-nav-anchor={step === 2 ? '1' : undefined}
        >
          {step === 1 && (
            <StudioScriptStage
              key={currentScopeKey || '__no_scope__'}
              scope={projectScope.scope}
              projectName={projectScope.selectedProject?.name ?? ''}
              stats={stats}
              onOpenModelSettings={() => setModelSettingsOpen(true)}
              onOpenSkillStudio={
                !IS_DELIVERY_BUILD && skillStudioStatus?.enabled
                  ? () => setSkillWorkshopOpen(true)
                  : undefined
              }
              onImportedToAssets={() => setStep(2)}
              onNotify={notify}
            />
          )}
          {step === 2 && (
            <StudioAssetsStage
              scope={projectScope.scope}
              assets={assets}
              stats={stats}
              imageConnections={imageConnections}
              onOpenPromptEditor={openPromptEditor}
              onOpenModelSettings={() => setModelSettingsOpen(true)}
              onGoStep={setStep}
              onNotify={notify}
            />
          )}
          {step === 3 && !videoView && (
            <StudioShotsStage
              key={currentScopeKey}
              doctorRequest={doctorRequest}
              clearDoctorRequest={() => setDoctorRequest(null)}
              batchHistory={batchHistory}
              setBatchHistory={setBatchHistory}
              persist={projectScope.persistCurrentFlow}
              scope={projectScope.scope}
              shots={shots}
              assets={assets}
              stats={stats}
              onOpenPromptEditor={openPromptEditor}
              onGoStep={setStep}
              onBackToProduction={() => openProduction('video')}
              onNotify={notify}
            />
          )}
          {!editing && videoView && (
            <StudioVideoStage
              key={currentScopeKey}
              onEdit={enterEditor}
              scope={projectScope.scope}
              episodeTitle={projectScope.selectedEpisode?.title ?? projectScope.selectedProject?.name ?? ''}
              shots={shots}
              videoConnections={videoConnections}
              hasDesktopDoubaoHost={hasDesktopDoubaoHost}
              onShowOverview={showOverview}
              onDispatchingChange={setDispatching}
              onNotify={notify}
            />
          )}
        </main>
      </div>
      </OrbitReport.Provider>
      </NativeInsetsContext.Provider>

      {/* 本地加密模型配置中心 */}
      <ModelSettingsModal
        opened={modelSettingsOpen}
        onClose={() => {
          setModelSettingsOpen(false)
          void loadModelConnections()
        }}
      />

      

      <StandardProModal opened={proModalOpen} reason={proModalReason} showDemoVideo={proModalDemo} demoKind={proModalDemoKind} onClose={() => setProModalOpen(false)} />

      {/* 全局媒体预览兜底（确保版本对比等弹窗的全屏预览始终有效） */}
      <PreviewModal />

      {/* 提示词放大编辑浮窗（内置角色选脸 / 调五官定制面板） */}
      <StudioPromptEditorModal
        target={promptEditor}
        referenceImages={
          promptEditor?.kind === 'asset'
            ? assets.find((item) => item.id === promptEditor.nodeId)?.referenceImages ?? promptEditor.referenceImages
            : promptEditor?.referenceImages
        }
        defaultFaceStyle={defaultFaceStyle}
        onClose={closePromptEditor}
        onNotify={notify}
        onApplyFaceReference={async (nodeId, source, replaceUrl) =>
          applyFaceReferenceToAsset(nodeId, source, projectScope.scope, replaceUrl)
        }
        onRemoveReferenceImage={async (nodeId, url) =>
          removeReferenceUrlFromAsset(nodeId, url, projectScope.scope)
        }
        onSave={async (nodeId, nextPrompt) => {
          await projectScope.updateNodePrompt(nodeId, nextPrompt)
          notify('提示词已保存并同步到当前剧集', 'success')
        }}
        onSaveAndRegenerate={async (target, nextPrompt) => {
          await projectScope.updateNodePrompt(target.nodeId, nextPrompt)
          notify(`提示词已保存，开始重新生成「${target.title}」…`)
          try {
            await generateStudioAsset(target.nodeId, projectScope.scope)
            notify(`「${target.title}」重新生图完成`, 'success')
          } catch (cause: unknown) {
            notify(cause instanceof Error ? cause.message : `「${target.title}」生图失败`, 'warn')
          }
        }}
      />

      {/* 新建项目弹窗 */}
      <Modal
        opened={newProjectModalOpen}
        onClose={() => setNewProjectModalOpen(false)}
        title="新建漫剧项目"
        centered
        size="sm"
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <TextInput
            label="项目名称"
            placeholder="例如：万古剑途、现代都市逆袭"
            value={newProjectName}
            onChange={(event) => setNewProjectName(event.currentTarget.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter') void handleCreateProject()
            }}
          />
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
            <button type="button" className="jls-btn-ghost" onClick={() => setNewProjectModalOpen(false)}>
              取消
            </button>
            <button type="button" className="jls-btn-primary" onClick={() => void handleCreateProject()}>
              创建并进入
            </button>
          </div>
        </div>
      </Modal>

      {/* 删除项目二次确认弹窗 */}
      <Modal
        opened={Boolean(deleteProjectTarget)}
        onClose={() => {
          if (!deletingProject) setDeleteProjectTarget(null)
        }}
        title="确认删除项目"
        centered
        size="sm"
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div className="jls-text-md" style={{ lineHeight: 1.6 }}>
            确定永久删除项目 <strong>「{deleteProjectTarget?.name}」</strong> 吗？
          </div>
          <div className="jls-error-banner" style={{ margin: 0 }}>
            将同时删除该项目下的所有剧集、分镜与草稿记录，此操作不可撤销。
          </div>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
            <button
              type="button"
              className="jls-btn-ghost"
              disabled={deletingProject}
              onClick={() => setDeleteProjectTarget(null)}
            >
              取消
            </button>
            <button
              type="button"
              className="jls-btn-danger"
              disabled={deletingProject}
              onClick={() => void handleConfirmDeleteProject()}
            >
              {deletingProject ? '删除中…' : '确认永久删除'}
            </button>
          </div>
        </div>
      </Modal>

      {/* 右上角 Toast 通知（紧贴 48px 融合顶栏下方） */}
      <div
        style={{
          position: 'fixed',
          top: 58,
          right: 18,
          zIndex: 120,
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'flex-end',
          gap: 8,
          pointerEvents: 'none',
          maxWidth: 400,
        }}
      >
        {toasts.map((t) => (
          <div
            key={t.id}
            className="jls-toast-item"
            style={{
              padding: '8px 13px',
              borderRadius: 10,
              fontSize: 'var(--jls-fs-sm)',
              fontWeight: 600,
              background: 'var(--jls-panel)',
              color: 'var(--jls-ink)',
              border: '1px solid var(--jls-hair-strong)',
              boxShadow: 'var(--jls-shadow)',
              display: 'inline-flex',
              alignItems: 'center',
              gap: 8,
              pointerEvents: 'auto',
            }}
          >
            <span
              className="jls-dot"
              data-tone={t.tone === 'success' ? 'done' : t.tone === 'warn' ? 'fail' : 'accent'}
            />
            <span>{t.message}</span>
          </div>
        ))}
      </div>
    </div>
  )
}
