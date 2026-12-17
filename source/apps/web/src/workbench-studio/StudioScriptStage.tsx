import { useOrbitReport } from './studioOrbitState'
import React from 'react'
import { Modal } from '@mantine/core'
import type { CreativeGuideScope } from '../ui/creative-guide/creativeGuideClient'
import {
  parseMsxRequest,
  type MsxRequest,
} from '../../../../packages/schemas/msx-storyboard'
import { ProductionStyleSchema, type ProductionStyle } from '../../../../packages/schemas/production-document'
import { parseProductionImportDocument } from '../../../../packages/schemas/creation-document'
import { NovelVisualStylePicker } from '../ui/creative-guide/NovelVisualStylePicker'
import { extractTextFromFile, SUPPORTED_TEXT_ACCEPT } from '../ui/chat/textFileImport'
import {
  loadSelectedChatModel,
  persistChatModelValue,
  readStoredChatModelValue,
} from '../ui/chat/chatModelSelection'
import { useChatModelSettings } from '../ui/chat/useChatModelSettings'
import { preloadModelOptions } from '../config/useModelOptions'
import type { ModelOption } from '../config/models'
import { downloadProductionText, importProductionJSON } from '../ui/production/productionClient'
import { useProductionDraft } from '../ui/production/useProductionDraft'
import { fetchWorkbenchSkillCatalog, type WorkbenchSkillCatalogItem } from './studioSkillApi'
import { StudioDirectorSettingsModal } from './StudioDirectorSettingsModal'
import {
  resolveScriptStageStatus,
  type StudioEpisodeStats,
} from './studioProjectData'
import { autoMatchCrossEpisodeReuse, fetchProjectAssetCatalog } from './studioCrossEpisodeAssets'
import { useStudioStore } from './studioStore'
import {
  assembleCreationDocumentV2,
  buildAssetsPromptPayload,
  buildShotsPromptPayload,
  hydrateStructuredFromJson,
  parseExtractedAssetsJson,
  parseExtractedShotsJson,
  tryRepairProductionJsonText,
  type ExtractedAssetDraft,
} from './script-stage/studioProductionAssembler'
import {
  ATOMIC_ASSETS_SKILL_KEY,
  DEFAULT_SCREENPLAY_SKILL_KEY,
  VISUAL_MEDIUMS,
  buildStoryboardPipelines,
  filterUserScreenplaySkills,
  type StoryboardPipelineDefinition,
} from './script-stage/studioSkillRegistry'
import {
  loadEpisodeWorkspaceState,
  makeEpisodeScopeKey,
  saveEpisodeWorkspaceState,
  type EpisodeScriptWorkspaceState,
} from './script-stage/studioEpisodeStorage'
import { SkillRunAbortedError, useSkillRunner } from './script-stage/useSkillRunner'
import { applyShotPrompts } from './script-stage/applyShotPrompts'
import { ScriptMcpInbox } from './script-stage/ScriptMcpInbox'
import { ScriptComposerDock, type ScriptInputSource } from './script-stage/ScriptComposerDock'
import {
  ScriptWorkbenchPanels,
  type ScriptStageSubTab,
} from './script-stage/ScriptWorkbenchPanels'
import {
  StudioJsonToolModal,
  pickJsonImportFile,
  type JsonImportNotice,
} from './script-stage/StudioJsonToolModal'

type StudioScriptStageProps = {
  scope: CreativeGuideScope | null
  projectName: string
  stats: StudioEpisodeStats
  onOpenModelSettings: () => void
  onOpenSkillStudio?: () => void
  onImportedToAssets: () => void
  onNotify: (message: string, tone?: 'info' | 'success' | 'warn') => void
}

export function StudioScriptStage({
  scope,
  projectName,
  stats,
  onOpenModelSettings,
  onOpenSkillStudio,
  onImportedToAssets,
  onNotify,
}: StudioScriptStageProps): JSX.Element {
  const {
    msxSettings,
    msxStepMode,
    setMsxSettings,
    scriptExecutionMode: executionMode,
    setScriptExecutionMode: setExecutionMode,
    selectedStyle,
    setSelectedStyle,
    selectedMsxSkillKey,
    selectedScreenplaySkillKey,
    setSelectedScreenplaySkillKey,
    skillCatalogRevision,
    setEpisodeScriptProgress,
    setScriptTextSnapshot,
    scrollTarget,
  } = useStudioStore()

  const scopeKey = makeEpisodeScopeKey(scope)
  const fallbackScope = React.useMemo<CreativeGuideScope>(
    () => scope ?? { projectId: '__pending__', flowId: '__pending__' },
    [scope],
  )
  const draftState = useProductionDraft(fallbackScope, false)

  // 按当前剧集作用域隔离初始化（切项目/删项目/建新集通过父级 key 重挂，天然零残留）
  const [epState, setEpState] = React.useState<EpisodeScriptWorkspaceState>(() =>
    loadEpisodeWorkspaceState(scopeKey),
  )
  const epStateRef = React.useRef(epState)
  epStateRef.current = epState
  const [activeTab, setActiveTab] = React.useState<ScriptStageSubTab>(() => {
    const initial = loadEpisodeWorkspaceState(scopeKey)
    if (initial.shots.length > 0) return 'shots'
    if (initial.assets.length > 0) return 'assets'
    return 'script'
  })
  const [inputSource, setInputSource] = React.useState<ScriptInputSource>('script')
  const [novelInput, setNovelInput] = React.useState('')
  const [adaptationMode, setAdaptationMode] = React.useState<'faithful' | 'reconstruct'>('faithful')
  const [autoDecomposeAfterNovel, setAutoDecomposeAfterNovel] = React.useState(false)
  const [stageBanner, setStageBanner] = React.useState('')
  const [syncing, setSyncing] = React.useState(false)
  const uploadTargetRef = React.useRef<'script' | 'novel'>('script')

  // 技能目录（统一注册表驱动全页所有入口）
  const [skillCatalog, setSkillCatalog] = React.useState<WorkbenchSkillCatalogItem[]>([])
  React.useEffect(() => {
    let active = true
    void fetchWorkbenchSkillCatalog()
      .then((items) => {
        if (active) setSkillCatalog(items)
      })
      .catch(() => undefined)
    return () => {
      active = false
    }
  }, [skillCatalogRevision])

  const pipelines = React.useMemo(() => buildStoryboardPipelines(skillCatalog), [skillCatalog])
  const screenplaySkills = React.useMemo(
    () => filterUserScreenplaySkills(skillCatalog),
    [skillCatalog],
  )

  // 当用户在技能工坊点击「沙盒试跑」切换自定义技能时，自动高亮同步到底部创作坞
  const prevMsxSkillKeyRef = React.useRef(selectedMsxSkillKey)
  React.useEffect(() => {
    if (!selectedMsxSkillKey || selectedMsxSkillKey === prevMsxSkillKeyRef.current) return
    prevMsxSkillKeyRef.current = selectedMsxSkillKey
    const matched = pipelines.find((p) => p.singleShotSkillKey === selectedMsxSkillKey)
    if (matched) {
      setEpState((prev) => ({ ...prev, activePipelineId: matched.id }))
      setInputSource('script')
    }
  }, [selectedMsxSkillKey, pipelines])

  // 自动将当前剧集剧本与拆解进度持久化到剧集隔离存储，并同步给步骤条与大纲侧栏（流式输出期间轻节流避免高频卡顿）
  const persistTimerRef = React.useRef<number | null>(null)
  React.useEffect(() => {
    if (!scopeKey) return
    const flush = () => {
      saveEpisodeWorkspaceState(scopeKey, epStateRef.current)
      setEpisodeScriptProgress({
        scopeKey,
        scriptChars: epStateRef.current.scriptText.trim().length,
        draftAssetsCount: epStateRef.current.assets.length,
        draftShotsCount: epStateRef.current.shots.length,
        syncedToWorkbench: epStateRef.current.syncedToWorkbench,
      })
      setScriptTextSnapshot(epStateRef.current.scriptText)
    }
    if (persistTimerRef.current !== null) {
      window.clearTimeout(persistTimerRef.current)
      persistTimerRef.current = null
    }
    if (stageBanner) {
      persistTimerRef.current = window.setTimeout(() => {
        persistTimerRef.current = null
        flush()
      }, 280)
      return () => {
        if (persistTimerRef.current !== null) {
          window.clearTimeout(persistTimerRef.current)
          persistTimerRef.current = null
        }
      }
    }
    flush()
  }, [scopeKey, epState, stageBanner, setEpisodeScriptProgress, setScriptTextSnapshot])

  const scriptStatus = React.useMemo(
    () =>
      resolveScriptStageStatus(
        {
          scopeKey,
          scriptChars: epState.scriptText.trim().length,
          draftAssetsCount: epState.assets.length,
          draftShotsCount: epState.shots.length,
          syncedToWorkbench: epState.syncedToWorkbench,
        },
        stats,
      ),
    [scopeKey, epState.scriptText, epState.assets.length, epState.shots.length, epState.syncedToWorkbench, stats],
  )

  // 响应左栏大纲跳转请求：确保切换到正文页签
  React.useEffect(() => {
    if (scrollTarget?.kind === 'script-line') {
      setActiveTab('script')
    }
  }, [scrollTarget])

  // 若服务端草稿有历史正文而本地尚空，温和回填一次
  React.useEffect(() => {
    if (!draftState.draft) return
    setEpState((prev) => {
      let next = prev
      if (!prev.scriptText && draftState.draft?.screenplay) {
        next = { ...next, scriptText: draftState.draft.screenplay }
      }
      if (!prev.rawJson && draftState.draft?.rawJSON) {
        const hydrated = hydrateStructuredFromJson(draftState.draft.rawJSON, msxSettings.aspect)
        if (hydrated) {
          next = {
            ...next,
            title: next.title || hydrated.title,
            scriptText: next.scriptText || hydrated.scriptText,
            assets: next.assets.length > 0 ? next.assets : hydrated.assets,
            episodes: next.episodes.length > 0 ? next.episodes : hydrated.episodes,
            shots: next.shots.length > 0 ? next.shots : hydrated.shots,
            selfCheck: next.selfCheck || hydrated.selfCheck,
            rawJson: draftState.draft.rawJSON,
          }
        }
      }
      return next
    })
  }, [draftState.draft, msxSettings.aspect])

  // 弹窗状态（所有常用参数已常驻底部一体化创作坞，不再折叠隐藏）
  const [styleModalOpen, setStyleModalOpen] = React.useState(false)
  const [directorModalOpen, setDirectorModalOpen] = React.useState(false)
  const [jsonToolOpen, setJsonToolOpen] = React.useState(false)
  const [jsonImportText, setJsonImportText] = React.useState('')
  const [jsonImportNotice, setJsonImportNotice] = React.useState<JsonImportNotice | null>(null)

  // 推理模型列表与设置
  const [textModelOptions, setTextModelOptions] = React.useState<ModelOption[]>([])
  const [selectedModelValue, setSelectedModelValue] = React.useState<string | null>(() =>
    readStoredChatModelValue(),
  )
  const [modelLabel, setModelLabel] = React.useState('选择文字模型')
  const [loadingModels, setLoadingModels] = React.useState(false)
  const { settings: chatModelSettings, setSettings: setChatModelSettings } = useChatModelSettings()

  const refreshTextModels = React.useCallback(async () => {
    setLoadingModels(true)
    try {
      const options = await preloadModelOptions('text')
      setTextModelOptions(options)
      const stored = readStoredChatModelValue()
      const matched =
        options.find((opt) => opt.value === stored || opt.modelKey === stored || opt.modelAlias === stored) ??
        options[0] ??
        null
      if (matched) {
        const id = matched.modelKey || matched.value
        setSelectedModelValue(id)
        setModelLabel(matched.label || id)
        if (!stored) persistChatModelValue(id)
      } else {
        setModelLabel('未配置文字模型')
      }
    } catch {
      try {
        const res = await loadSelectedChatModel(readStoredChatModelValue())
        if (res?.option) setModelLabel(res.option.label || res.request.model || '已配置文字模型')
      } catch {
        setModelLabel('点击配置文字模型')
      }
    } finally {
      setLoadingModels(false)
    }
  }, [])

  React.useEffect(() => {
    void refreshTextModels()
  }, [refreshTextModels])

  const runner = useSkillRunner(onNotify)
  const fileInputRef = React.useRef<HTMLInputElement | null>(null)
  const jsonFileInputRef = React.useRef<HTMLInputElement | null>(null)
  const effectiveStyle = selectedStyle ?? msxSettings.style
  const busy = runner.running || syncing || draftState.busy
  const activity = runner.running ? runner.orbitLabel : syncing ? '同步数据' : ''
  useOrbitReport(activity ? [{ kind:'script', id:activity, label:activity }] : [])

  // 自动组装并同步到本集工作台（② 资产生图 + ③ 分镜表），全程零手动复制 JSON
  const syncJsonToWorkbench = React.useCallback(
    async (
      rawJson: string,
      options?: {
        navigateOnDone?: boolean
        hydratedPatch?: Partial<EpisodeScriptWorkspaceState>
      },
    ) => {
      if (!scope) throw new Error('请先在左上角选择或新建项目')
      setSyncing(true)
      try {
        let normalized = rawJson.trim()
        try {
          parseProductionImportDocument(normalized)
        } catch {
          const fixed = tryRepairProductionJsonText(normalized, {
            fallbackScript: options?.hydratedPatch?.scriptText || epStateRef.current.scriptText,
            fallbackAspect: msxSettings.aspect,
          })
          if (fixed) normalized = fixed.repaired
        }
        const styleToUse = ProductionStyleSchema.parse(effectiveStyle)
        // 自动扫描同项目其他分集已定版资产，同名同分类资产自动启用跨集复用，免重复生图
        const projectCatalog = await fetchProjectAssetCatalog(scope).catch(() => [])
        const autoReused = autoMatchCrossEpisodeReuse(normalized, projectCatalog, scope)
        const finalJson = autoReused.enrichedJson
        const reuseSnapshot =
          Object.keys(autoReused.reuseSnapshot).length > 0 ? autoReused.reuseSnapshot : undefined
        const result = await importProductionJSON(
          scope,
          finalJson,
          styleToUse,
          reuseSnapshot,
          msxSettings.aspect,
          undefined,
        )
        // 同步写入本地持久化与全局进度状态，避免 navigateOnDone 立即卸载组件导致 syncedToWorkbench: true 来不及落盘
        const nextEpState: EpisodeScriptWorkspaceState = {
          ...epStateRef.current,
          ...options?.hydratedPatch,
          rawJson: finalJson,
          syncedToWorkbench: true,
        }
        epStateRef.current = nextEpState
        setEpState(nextEpState)
        if (scopeKey) {
          saveEpisodeWorkspaceState(scopeKey, nextEpState)
          setEpisodeScriptProgress({
            scopeKey,
            scriptChars: nextEpState.scriptText.trim().length,
            draftAssetsCount: nextEpState.assets.length,
            draftShotsCount: nextEpState.shots.length,
            syncedToWorkbench: true,
          })
          setScriptTextSnapshot(nextEpState.scriptText)
        }
        const reuseTip =
          autoReused.matchedCount > 0
            ? `（已自动复用同项目 ${autoReused.matchedCount} 项同名资产：${autoReused.matchedNames.slice(0, 3).join('、')}${autoReused.matchedCount > 3 ? '等' : ''}）`
            : ''
        onNotify(
          result.alreadyImported
            ? `本集资产与分镜已同步就绪，可直接进入 ② 资产生图${reuseTip}`
            : `已自动同步 ${result.createdNodeIds.length} 项资产与分镜到本集工作台${reuseTip}`,
          'success',
        )
        if (options?.navigateOnDone) onImportedToAssets()
      } finally {
        setSyncing(false)
      }
    },
    [
      scope,
      scopeKey,
      msxSettings.aspect,
      effectiveStyle,
      setEpisodeScriptProgress,
      setScriptTextSnapshot,
      onNotify,
      onImportedToAssets,
    ],
  )

  const handleResyncCurrentState = async (navigateOnDone = false) => {
    runner.setError('')
    try {
      if (epState.assets.length > 0 && epState.shots.length > 0) {
        const assembled = assembleCreationDocumentV2({
          title: epState.title || projectName || '未命名剧集',
          scriptText: epState.scriptText,
          assets: epState.assets,
          episodes: epState.episodes,
          shots: epState.shots,
          selfCheck: epState.selfCheck,
        })
        await syncJsonToWorkbench(assembled.jsonText, { navigateOnDone })
      } else if (epState.rawJson.trim()) {
        await syncJsonToWorkbench(epState.rawJson, { navigateOnDone })
      } else {
        throw new Error('当前暂无可同步的资产与分镜数据')
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err)
      runner.setError(msg)
      onNotify(msg, 'warn')
    }
  }

  // 1. 小说转剧本（纯文本流式实时写入「剧本正文」，可选改完后自动继续拆解分镜）
  const handleRunNovelToScript = async (autoDecompose = autoDecomposeAfterNovel) => {
    if (busy) return
    const rawNovel = novelInput.trim()
    if (!rawNovel) {
      onNotify('请先粘贴或上传小说原文', 'warn')
      return
    }
    if (!scope) {
      onNotify('请先在左上角新建或选择项目', 'warn')
      return
    }
    const skillKey = selectedScreenplaySkillKey || DEFAULT_SCREENPLAY_SKILL_KEY
    const skillName = screenplaySkills.find((s) => s.key === skillKey)?.name || '小说转剧本'
    const hint =
      adaptationMode === 'reconstruct'
        ? '【改编要求：允许适度重构节奏、增强爽点钩子与冲突张力】\n\n'
        : ''

    setNovelInput('')
    setInputSource('script')
    setActiveTab('script')
    setStageBanner(`正在使用「${skillName}」改编小说为剧本…`)
    setEpState((prev) => ({ ...prev, scriptText: '', syncedToWorkbench: false }))

    let pendingScriptText: string | null = null
    let deltaRafId: number | null = null
    const flushDelta = () => {
      deltaRafId = null
      if (pendingScriptText === null) return
      const nextText = pendingScriptText
      pendingScriptText = null
      setEpState((prev) => (prev.scriptText === nextText ? prev : { ...prev, scriptText: nextText }))
    }

    try {
      const output = await runner.runTurn({
        scope,
        projectName,
        skillKey,
        prompt: `${hint}${rawNovel}`,
        displayPrompt: `使用「${skillName}」改编小说为剧本`,
        waitingLabel: '等待 API 中转返回首包（剧本正文）…',
        streamingLabel: '正在流式生成可阅读剧本',
        orbitLabel: '改编剧本', sessionPrefix: 'studio-script',
        onDelta: (text) => {
          pendingScriptText = text
          if (deltaRafId === null) {
            deltaRafId = window.requestAnimationFrame(flushDelta)
          }
        },
      })
      if (deltaRafId !== null) {
        window.cancelAnimationFrame(deltaRafId)
        deltaRafId = null
      }
      pendingScriptText = null
      const firstLineTitle = output.text
        .split('\n')
        .map((l) => l.trim().replace(/^[《「#\s]+|[》」\s]+$/g, ''))
        .find((l) => l.length > 0 && l.length <= 36)
      setEpState((prev) => ({
        ...prev,
        title: prev.title || firstLineTitle || projectName || '第 01 集',
        scriptText: output.text,
      }))
      const activePipeline =
        pipelines.find((p) => p.id === epStateRef.current.activePipelineId) ?? pipelines[0]
      if (autoDecompose && activePipeline && output.text.trim()) {
        onNotify(`剧本已生成（${output.text.length} 字 · ${output.elapsedSec}s），正在自动继续拆解分镜…`, 'info')
        if (activePipeline.supportsAtomicPipeline && executionMode === 'atomic') {
          const stageA = await runStageAExtractAssets(output.text.trim())
          onNotify(`阶段 1/2 完成（${stageA.assets.length} 项资产 · ${stageA.elapsedSec}s），自动进入阶段 2/2 拆分镜…`, 'info')
          await runStageBShotsAndSync(activePipeline, output.text.trim(), stageA.assets, stageA.title)
        } else {
          await runLegacySingleShotPipeline(activePipeline, output.text.trim())
        }
      } else {
        onNotify(`剧本已生成（${output.text.length} 字 · 耗时 ${output.elapsedSec}s），确认无误后点击右下角「开始拆解」即可！`, 'success')
      }
    } catch (err: unknown) {
      if (err instanceof SkillRunAbortedError) return
      const msg = err instanceof Error ? err.message : String(err)
      runner.setError(msg)
      onNotify(msg, 'warn')
    } finally {
      setStageBanner('')
    }
  }

  // 2. 阶段 A：单独提取资产设定卡
  const runStageAExtractAssets = async (scriptSource: string) => {
    if (!scope) throw new Error('请先选择或创建项目')
    setStageBanner('阶段 1/2 · 正在从剧本提取角色、场景与道具资产卡…')
    const output = await runner.runTurn({
      scope,
      projectName,
      skillKey: ATOMIC_ASSETS_SKILL_KEY,
      prompt: buildAssetsPromptPayload(msxSettings, scriptSource),
      displayPrompt: '两段式阶段 A：提取视觉资产清单',
      waitingLabel: '等待 API 中转返回资产清单…',
      streamingLabel: '正在接收视觉资产设定卡',
      orbitLabel: '提取资产', sessionPrefix: 'studio-assets',
    })
    const parsed = parseExtractedAssetsJson(
      output.text,
      msxSettings.aspect,
      epState.title || projectName || '未命名剧集',
    )
    setEpState((prev) => ({
      ...prev,
      title: parsed.title || prev.title,
      assets: parsed.assets,
      syncedToWorkbench: false,
    }))
    setActiveTab('assets')
    return { ...parsed, elapsedSec: output.elapsedSec }
  }

  // 3. 阶段 B：基于已锁定资产清单拆分分镜 + 自动组装 + 自动入库工作台
  const runStageBShotsAndSync = async (
    pipeline: StoryboardPipelineDefinition,
    scriptSource: string,
    lockedAssets: readonly ExtractedAssetDraft[],
    resolvedTitle: string,
  ) => {
    if (!scope) throw new Error('请先选择或创建项目')
    if (!pipeline.atomicShotsSkillKey) throw new Error('当前流水线未配置阶段 B 分镜技能')
    setStageBanner(`阶段 2/2 · 正在按 ${lockedAssets.length} 项锁定资产拆解「${pipeline.name}」…`)
    const output = await runner.runTurn({
      scope,
      projectName,
      skillKey: pipeline.atomicShotsSkillKey,
      prompt: buildShotsPromptPayload(msxSettings, lockedAssets, scriptSource),
      displayPrompt: `两段式阶段 B：拆解${pipeline.name}`,
      waitingLabel: `等待 API 中转返回${pipeline.shortName}分镜…`,
      streamingLabel: `正在接收${pipeline.shortName}分镜条目`,
      orbitLabel: '拆解分镜', sessionPrefix: `studio-shots-${pipeline.id}`,
    })
    const parsedShots = parseExtractedShotsJson(
      output.text,
      lockedAssets,
      resolvedTitle,
      msxSettings.segmentLimit,
    )
    const assembled = assembleCreationDocumentV2({
      title: parsedShots.title || resolvedTitle,
      scriptText: scriptSource,
      assets: lockedAssets,
      episodes: parsedShots.episodes,
      shots: parsedShots.shots,
      selfCheck: parsedShots.selfCheck,
    })

    setEpState((prev) => ({
      ...prev,
      title: parsedShots.title || prev.title,
      assets: [...lockedAssets],
      episodes: parsedShots.episodes,
      shots: parsedShots.shots,
      selfCheck: parsedShots.selfCheck,
      rawJson: assembled.jsonText,
      activePipelineId: pipeline.id,
      syncedToWorkbench: false,
    }))
    setActiveTab('shots')

    // 拆解完成后立即自动入库到本集 ② 资产生图与 ③ 分镜表
    setStageBanner('正在自动同步资产与分镜到本集工作台…')
    await syncJsonToWorkbench(assembled.jsonText)
  }

  // 4. 传统单次直出 / 自定义 MSX 技能（同样自动容错 + 自动入库）
  const runLegacySingleShotPipeline = async (
    pipeline: StoryboardPipelineDefinition,
    scriptSource: string,
  ) => {
    if (!scope) throw new Error('请先选择或创建项目')
    const payload: MsxRequest = {
      format: 'mingstudio-msx-request',
      step: 'creation',
      scope,
      settings: msxSettings,
      scriptText: scriptSource,
    }
    const validated = parseMsxRequest(JSON.stringify(payload))
    setStageBanner(`单次直出 · 正在执行「${pipeline.name}」…`)

    let rawText = ''
    try {
      const output = await runner.runTurn({
        scope,
        projectName,
        skillKey: pipeline.singleShotSkillKey,
        prompt: JSON.stringify(validated),
        displayPrompt: `单次直出：${pipeline.name}`,
        waitingLabel: `等待 API 中转返回「${pipeline.shortName}」完整 JSON…`,
        streamingLabel: `正在接收「${pipeline.shortName}」完整 JSON`,
        orbitLabel: '拆解剧本', sessionPrefix: `studio-msx-${pipeline.id}`,
      })
      rawText = output.text
    } catch (err: unknown) {
      if (err instanceof SkillRunAbortedError) throw err
      const partial = (err as Error & { partialText?: string })?.partialText
      if (partial) {
        const repaired = tryRepairProductionJsonText(partial, {
          fallbackScript: scriptSource,
          fallbackAspect: msxSettings.aspect,
        })
        if (repaired) {
          rawText = repaired.repaired
        } else {
          throw err
        }
      } else {
        throw err
      }
    }

    let finalJson = rawText
    try {
      parseProductionImportDocument(finalJson)
    } catch {
      const repaired = tryRepairProductionJsonText(finalJson, {
        fallbackScript: scriptSource,
        fallbackAspect: msxSettings.aspect,
      })
      if (!repaired) {
        throw new Error('模型返回的 JSON 未能通过结构校验（可能被截断），建议切回「两段极速」模式重试')
      }
      finalJson = repaired.repaired
    }

    const hydrated = hydrateStructuredFromJson(finalJson, msxSettings.aspect)
    if (hydrated) {
      setEpState((prev) => ({
        ...prev,
        title: hydrated.title || prev.title,
        assets: hydrated.assets,
        episodes: hydrated.episodes,
        shots: hydrated.shots,
        selfCheck: hydrated.selfCheck,
        rawJson: finalJson,
        activePipelineId: pipeline.id,
        syncedToWorkbench: false,
      }))
      setActiveTab('shots')
    }
    setStageBanner('正在自动同步资产与分镜到本集工作台…')
    await syncJsonToWorkbench(finalJson)
  }

  const handleRunExtractAssetsOnly = async () => {
    if (busy) return
    const scriptSource = epState.scriptText.trim()
    if (!scriptSource) {
      onNotify('请先在「① 剧本正文」粘贴或生成剧本', 'warn')
      return
    }
    runner.setError('')
    try {
      const res = await runStageAExtractAssets(scriptSource)
      onNotify(`阶段 A 完成：已提取 ${res.assets.length} 项视觉资产（耗时 ${res.elapsedSec}s），审阅后可一键拆分镜`, 'success')
    } catch (err: unknown) {
      if (err instanceof SkillRunAbortedError) return
      const msg = err instanceof Error ? err.message : String(err)
      runner.setError(msg)
      onNotify(msg, 'warn')
    } finally {
      setStageBanner('')
    }
  }

  const handleRunShotsOnly = async (pipeline: StoryboardPipelineDefinition) => {
    if (busy) return
    const scriptSource = epState.scriptText.trim()
    if (!scriptSource) {
      onNotify('请先准备好剧本正文', 'warn')
      return
    }
    if (epState.assets.length === 0) {
      await handleRunFullPipeline(pipeline)
      return
    }
    runner.setError('')
    setEpState((prev) => ({ ...prev, activePipelineId: pipeline.id }))
    try {
      if (pipeline.supportsAtomicPipeline && executionMode === 'atomic') {
        await runStageBShotsAndSync(
          pipeline,
          scriptSource,
          epState.assets,
          epState.title || projectName || '未命名剧集',
        )
      } else {
        await runLegacySingleShotPipeline(pipeline, scriptSource)
      }
    } catch (err: unknown) {
      if (err instanceof SkillRunAbortedError) return
      const msg = err instanceof Error ? err.message : String(err)
      runner.setError(msg)
      onNotify(msg, 'warn')
    } finally {
      setStageBanner('')
    }
  }

  const handleRunFullPipeline = async (pipeline: StoryboardPipelineDefinition) => {
    if (busy) return
    const scriptSource = epState.scriptText.trim()
    if (!scriptSource) {
      onNotify('请先在「① 剧本正文」粘贴或生成剧本', 'warn')
      return
    }
    runner.setError('')
    setEpState((prev) => ({ ...prev, activePipelineId: pipeline.id }))
    try {
      if (pipeline.supportsAtomicPipeline && executionMode === 'atomic') {
        const stageA = await runStageAExtractAssets(scriptSource)
        onNotify(`阶段 1/2 完成（${stageA.assets.length} 项资产 · ${stageA.elapsedSec}s），自动进入阶段 2/2 拆分镜…`, 'info')
        await runStageBShotsAndSync(pipeline, scriptSource, stageA.assets, stageA.title)
      } else {
        await runLegacySingleShotPipeline(pipeline, scriptSource)
      }
    } catch (err: unknown) {
      if (err instanceof SkillRunAbortedError) return
      const msg = err instanceof Error ? err.message : String(err)
      runner.setError(msg)
      onNotify(msg, 'warn')
    } finally {
      setStageBanner('')
    }
  }

  // 文档与 JSON 上传处理（支持分别导入到「剧本正文」或「小说原文」）
  const handleUploadDoc = async (files: FileList | null, target: 'script' | 'novel' = uploadTargetRef.current) => {
    const file = files?.[0]
    if (!file) return
    if (file.name.toLowerCase().endsWith('.json')) {
      await handleUploadJsonFile(files)
      return
    }
    runner.setError('')
    try {
      const text = await extractTextFromFile(file)
      if (target === 'novel') {
        setNovelInput(text)
        setEpState((prev) => ({
          ...prev,
          title: prev.title || file.name.replace(/\.[^.]+$/, ''),
        }))
        setActiveTab('script')
        onNotify(`已读取小说文档「${file.name}」（${text.length} 字），点击「开始改编成剧本」即可`, 'success')
      } else {
        setEpState((prev) => ({
          ...prev,
          title: prev.title || file.name.replace(/\.[^.]+$/, ''),
          scriptText: text,
          syncedToWorkbench: false,
        }))
        setActiveTab('script')
        onNotify(`已读取剧本文档「${file.name}」（${text.length} 字）`, 'success')
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : '读取文档失败'
      runner.setError(msg)
      onNotify(msg, 'warn')
    } finally {
      uploadTargetRef.current = 'script'
      if (fileInputRef.current) fileInputRef.current.value = ''
    }
  }

  const handleUploadJsonFile = async (files: FileList | readonly File[] | null) => {
    const picked = pickJsonImportFile(files)
    if (picked.unsupportedName) {
      const msg = `仅支持拖入 .json 或包含 JSON 内容的 .txt 文件，当前文件「${picked.unsupportedName}」不支持`
      setJsonImportNotice({ tone: 'warn', message: msg })
      onNotify(msg, 'warn')
      return
    }
    const file = picked.file
    if (!file) return
    runner.setError('')
    try {
      let text = (await file.text()).replace(/^\uFEFF/, '').trim()
      if (!text) throw new Error('所选 JSON 文件为空')
      let repaired = false
      try {
        parseProductionImportDocument(text)
      } catch {
        const fixed = tryRepairProductionJsonText(text, {
          fallbackScript: epState.scriptText,
          fallbackAspect: msxSettings.aspect,
        })
        if (fixed) {
          text = fixed.repaired
          repaired = true
        }
      }
      const hydrated = hydrateStructuredFromJson(text, msxSettings.aspect)
      const summary = hydrated
        ? `（${hydrated.assets.length} 项资产 · ${hydrated.shots.length} 条分镜${repaired ? ' · 已自动补齐缺省字段' : ''}）`
        : repaired
          ? '（已自动补齐缺省字段）'
          : ''
      const successMsg = `已自动识别 JSON 文件「${file.name}」${summary}，点击「校验并同步入库」即可载入工作台`
      setJsonImportText(text)
      setJsonImportNotice({ tone: 'success', message: successMsg })
      setJsonToolOpen(true)
      onNotify(successMsg, 'success')
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : '读取 JSON 失败'
      runner.setError(msg)
      setJsonImportNotice({ tone: 'warn', message: msg })
      onNotify(msg, 'warn')
    } finally {
      if (jsonFileInputRef.current) jsonFileInputRef.current.value = ''
    }
  }

  const handleImportExternalJson = async () => {
    const raw = jsonImportText.trim()
    if (!raw) {
      onNotify('请先上传或粘贴 JSON 内容', 'warn')
      return
    }
    runner.setError('')
    try {
      let normalized = raw
      try {
        parseProductionImportDocument(normalized)
      } catch {
        const fixed = tryRepairProductionJsonText(normalized, {
          fallbackScript: epState.scriptText,
          fallbackAspect: msxSettings.aspect,
        })
        if (!fixed) throw new Error('JSON 结构不符合规范且未能自动补齐，请检查是否截断')
        normalized = fixed.repaired
      }
      const hydrated = hydrateStructuredFromJson(normalized, msxSettings.aspect)
      const hydratedPatch: Partial<EpisodeScriptWorkspaceState> | undefined = hydrated
        ? {
            title: hydrated.title || epStateRef.current.title,
            scriptText: hydrated.scriptText || epStateRef.current.scriptText,
            assets: hydrated.assets,
            episodes: hydrated.episodes,
            shots: hydrated.shots,
            selfCheck: hydrated.selfCheck,
            rawJson: normalized,
          }
        : undefined
      if (hydratedPatch) {
        setEpState((prev) => ({
          ...prev,
          ...hydratedPatch,
          syncedToWorkbench: false,
        }))
        setActiveTab('shots')
      }
      await syncJsonToWorkbench(normalized, { navigateOnDone: true, hydratedPatch })
      setJsonToolOpen(false)
      setJsonImportText('')
      setJsonImportNotice(null)
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err)
      runner.setError(msg)
      setJsonImportNotice({ tone: 'warn', message: msg })
      onNotify(msg, 'warn')
    }
  }

  return (
    <div className="jls-stage jls-script-stage-shell">
      <input
        ref={fileInputRef}
        type="file"
        accept={SUPPORTED_TEXT_ACCEPT}
        style={{ display: 'none' }}
        onChange={(e) => void handleUploadDoc(e.currentTarget.files)}
      />
      <input
        ref={jsonFileInputRef}
        type="file"
        accept=".json,application/json,.txt,text/plain"
        style={{ display: 'none' }}
        onChange={(e) => void handleUploadJsonFile(e.currentTarget.files)}
      />

      {/* 统一 900px 纵轴：顶栏页签 + 剧本正文 + 底部悬浮创作坞四边严格对齐，同时作为顶部步骤条中线锚点 */}
      <div className="jls-script-unified-col" data-jls-nav-anchor="1">
        <ScriptWorkbenchPanels
          activeTab={activeTab}
          onChangeTab={setActiveTab}
          inputSource={inputSource}
          onChangeInputSource={setInputSource}
          scriptInbox={scopeKey && <React.Fragment key={scopeKey}>
            {epState.shots.length > 0 && <ScriptMcpInbox busy={busy} script={epState.scriptText} shots={epState.shots}
              onPrompts={(rows) => {
                try {
                  const next = applyShotPrompts(epStateRef.current, rows)
                  saveEpisodeWorkspaceState(scopeKey, next)
                  const saved = loadEpisodeWorkspaceState(scopeKey)
                  if (saved.rawJson !== next.rawJson || JSON.stringify(saved.shots) !== JSON.stringify(next.shots)) {
                    onNotify('本地存储写入失败，请检查剩余空间', 'warn')
                    return
                  }
                  setEpState(next)
                  setActiveTab('shots')
                  onNotify('已保存 ' + rows.length + ' 镜提示词，尚未同步到工作台', 'success')
                } catch (err) {
                  onNotify(err instanceof Error ? err.message : '分镜更新失败', 'warn')
                }
              }} />}
            <ScriptMcpInbox busy={busy} script={epState.scriptText}
            onApply={(text) => {
              setEpState(prev => ({ ...prev, scriptText: text, syncedToWorkbench: false }))
              setInputSource('script')
              setActiveTab('script')
              onNotify('已接收剧本，尚未拆分分镜', 'success')
            }} />
          </React.Fragment>}
          onOpenJsonTool={() => {
            setJsonImportText(epState.rawJson || '')
            setJsonImportNotice(null)
            setJsonToolOpen(true)
          }}
          title={epState.title}
          scriptText={epState.scriptText}
          onChangeTitle={(next) => setEpState((prev) => ({ ...prev, title: next }))}
          onChangeScriptText={(next) =>
            setEpState((prev) => ({ ...prev, scriptText: next, syncedToWorkbench: false }))
          }
          novelInput={novelInput}
          onChangeNovelInput={setNovelInput}
          onTriggerUploadDoc={(target = 'script') => {
            uploadTargetRef.current = target
            fileInputRef.current?.click()
          }}
          onDropFiles={(files, target = 'script') => void handleUploadDoc(files, target)}
          assets={epState.assets}
          onUpdateAsset={(id, patch) =>
            setEpState((prev) => ({
              ...prev,
              syncedToWorkbench: false,
              assets: prev.assets.map((a) => (a.id === id ? { ...a, ...patch } : a)),
            }))
          }
          onAddAsset={() =>
            setEpState((prev) => {
              const idx = prev.assets.length + 1
              const newAsset: ExtractedAssetDraft = {
                id: `char_custom_${Date.now().toString(36).slice(-4)}`,
                role: 'character',
                aspect: '16:9',
                name: `新资产 ${idx}`,
                prompt: '图片比例：16:9\n',
                voice: '',
                referenceIds: [],
                stateVersion: '',
              }
              return {
                ...prev,
                syncedToWorkbench: false,
                assets: [...prev.assets, newAsset],
              }
            })
          }
          onDeleteAsset={(id) =>
            setEpState((prev) => ({
              ...prev,
              syncedToWorkbench: false,
              assets: prev.assets.filter((a) => a.id !== id),
            }))
          }
          onRunExtractAssetsOnly={() => void handleRunExtractAssetsOnly()}
          shots={epState.shots}
          selfCheck={epState.selfCheck}
          scriptStatus={scriptStatus}
          onGoToAssetsStage={onImportedToAssets}
          onResyncToWorkbench={() => void handleResyncCurrentState(false)}
          running={runner.running || syncing}
          stageBanner={stageBanner}
          statusText={runner.statusText}
          elapsedSec={runner.elapsedSec}
          liveText={runner.liveText}
          error={runner.error || draftState.error}
          onStop={() => runner.stop(false)}
        />

        <ScriptComposerDock
          activeTab={activeTab}
          inputSource={inputSource}
          onChangeInputSource={setInputSource}
          hasScript={epState.scriptText.trim().length > 0}
          hasNovelInput={novelInput.trim().length > 0}
          hasAssets={epState.assets.length > 0}
          hasShots={epState.shots.length > 0}
          scriptStatus={scriptStatus}
          running={busy}
          pipelines={pipelines}
          activePipelineId={epState.activePipelineId}
          onSelectPipeline={(id) => setEpState((prev) => ({ ...prev, activePipelineId: id }))}
          screenplaySkills={screenplaySkills}
          selectedScreenplaySkillKey={selectedScreenplaySkillKey}
          onSelectScreenplaySkillKey={setSelectedScreenplaySkillKey}
          adaptationMode={adaptationMode}
          onChangeAdaptationMode={setAdaptationMode}
          autoDecomposeAfterNovel={autoDecomposeAfterNovel}
          onChangeAutoDecomposeAfterNovel={setAutoDecomposeAfterNovel}
          onOpenSkillStudio={onOpenSkillStudio}
          effectiveStyle={effectiveStyle}
          msxSettings={msxSettings}
          msxStepMode={msxStepMode}
          executionMode={executionMode}
          onChangeExecutionMode={setExecutionMode}
          onOpenStyleModal={() => setStyleModalOpen(true)}
          onOpenDirectorModal={() => setDirectorModalOpen(true)}
          onChangeAspect={(ratio) => setMsxSettings({ ...msxSettings, aspect: ratio })}
          textModelOptions={textModelOptions}
          selectedModelValue={selectedModelValue}
          modelLabel={modelLabel}
          loadingModels={loadingModels}
          chatModelSettings={chatModelSettings}
          onRefreshModels={() => void refreshTextModels()}
          onSelectModel={(id, label) => {
            persistChatModelValue(id)
            setSelectedModelValue(id)
            setModelLabel(label)
            onNotify(`已切换推理模型：${label}`, 'success')
          }}
          onChangeThinkingLevel={(lv) =>
            setChatModelSettings((prev) => ({ ...prev, reasoningEffort: lv }))
          }
          onOpenModelSettings={onOpenModelSettings}
          onRunNovelToScript={() => void handleRunNovelToScript()}
          onRunExtractAssetsOnly={() => void handleRunExtractAssetsOnly()}
          onRunFullPipeline={(p) => void handleRunFullPipeline(p)}
          onRunShotsOnly={(p) => void handleRunShotsOnly(p)}
          onGoToAssetsStage={onImportedToAssets}
          onResyncToWorkbench={() => void handleResyncCurrentState(true)}
        />
      </div>

      {/* 分镜导演参数弹窗 */}
      <StudioDirectorSettingsModal
        opened={directorModalOpen}
        initial={msxSettings}
        initialStepMode={msxStepMode}
        onClose={() => setDirectorModalOpen(false)}
        onSave={(nextSettings, nextStepMode) => {
          setMsxSettings(nextSettings, nextStepMode)
          onNotify('分镜导演参数已保存', 'success')
        }}
      />

      {/* 画风与视觉方向弹窗 */}
      <Modal
        opened={styleModalOpen}
        onClose={() => setStyleModalOpen(false)}
        title="画风与视觉方向"
        size="lg"
        centered
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div>
            <div className="jls-text-sm" style={{ fontWeight: 600, marginBottom: 8, color: 'var(--jls-ink-2)' }}>
              基础视觉方向（快捷选择）
            </div>
            <div className="jls-seg-group">
              {VISUAL_MEDIUMS.map((m) => {
                const active =
                  (!selectedStyle || selectedStyle.styleId === `msx-medium-${m.value}`) &&
                  msxSettings.medium === m.value
                return (
                  <button
                    key={m.value}
                    type="button"
                    className="jls-seg-btn"
                    data-active={active}
                    onClick={() => {
                      setSelectedStyle(null)
                      setMsxSettings({
                        ...msxSettings,
                        medium: m.value,
                        style: {
                          styleId: `msx-medium-${m.value}`,
                          styleName: m.label,
                          stylePrompt: m.prompt,
                          referenceImageUrl: null,
                        },
                      })
                      onNotify(`已切换视觉方向：${m.label}`, 'success')
                    }}
                  >
                    {m.shortLabel}
                  </button>
                )
              })}
            </div>
          </div>

          <div style={{ borderTop: '1px solid var(--jls-hair)', paddingTop: 12 }}>
            <div className="jls-text-sm" style={{ fontWeight: 600, marginBottom: 8, color: 'var(--jls-ink-2)' }}>
              或从本机风格库精选具体画风
            </div>
            <NovelVisualStylePicker
              value={selectedStyle}
              onChange={(nextStyle: ProductionStyle | null) => {
                setSelectedStyle(nextStyle)
                if (nextStyle) {
                  setMsxSettings({ ...msxSettings, style: nextStyle })
                  setStyleModalOpen(false)
                  onNotify(`已选择画风：${nextStyle.styleName}`, 'success')
                }
              }}
              disabled={busy}
            />
          </div>
        </div>
      </Modal>

      {/* 高级工具弹窗：导入 / 导出 JSON 与剧本下载（支持直接拖入 .json 文件自动识别） */}
      <StudioJsonToolModal
        opened={jsonToolOpen}
        value={jsonImportText}
        busy={busy}
        scriptTitle={epState.title}
        scriptText={epState.scriptText}
        rawJson={epState.rawJson}
        notice={jsonImportNotice}
        onClose={() => {
          setJsonToolOpen(false)
          setJsonImportNotice(null)
        }}
        onChange={(next) => {
          setJsonImportText(next)
          if (jsonImportNotice) setJsonImportNotice(null)
        }}
        onPickLocalFile={() => jsonFileInputRef.current?.click()}
        onDropFiles={(files) => void handleUploadJsonFile(files)}
        onImport={() => void handleImportExternalJson()}
        onDownloadScript={() =>
          downloadProductionText(`${epState.title || 'screenplay'}.txt`, epState.scriptText)
        }
        onDownloadJson={() =>
          downloadProductionText(
            `${epState.title || 'production'}.json`,
            epState.rawJson.trim() || jsonImportText.trim(),
            true,
          )
        }
      />
    </div>
  )
}
