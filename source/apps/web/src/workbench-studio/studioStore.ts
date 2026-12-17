import { create } from 'zustand'
import { msxSettingsSchema, type MsxPreview, type MsxSettings } from '../../../../packages/schemas/msx-storyboard'
import { ProductionStyleSchema, type ProductionStyle } from '../../../../packages/schemas/production-document'
import type { EpisodeScriptProgress, StudioAssetType } from './studioProjectData'

export type StudioStep = 1 | 2 | 3
export type ProductionView = 'overview' | 'video'
export type VideoOverviewLayout = 'scene' | 'list'
export type StudioAgentMode = 'novel' | 'msx_drama' | 'msx_commerce' | 'import_json'
export type StudioVideoEngine = 'doubao' | 'api'
export type StudioScriptExecutionMode = 'atomic' | 'single'
export type StudioFontScale = 'compact' | 'standard' | 'large'
export type ShotsDensity = 'comfortable' | 'compact'
export type StudioAssetFilter = 'all' | StudioAssetType
export type StudioAssetStatusFilter = 'all' | 'missing' | 'ready'
export type AssetBatchConcurrency = number
export type StudioImageModelBrief = { key: string; label: string }

export type StudioScrollTarget = {
  kind: 'script-line' | 'asset' | 'shot' | 'scene'
  id: string
  charOffset?: number
  expandPrompt?: boolean
  seq: number
}

export type StudioPromptEditorTarget = {
  nodeId: string
  kind: 'asset' | 'shot'
  assetType?: StudioAssetType
  title: string
  prompt: string
  previewImageUrl?: string | null
  referenceImages?: string[]
}

const ACTIVE_STEP_STORAGE_KEY = 'jls_active_step_v1'
const LEFT_RAIL_BY_STEP_KEY = 'jls_left_rail_collapsed_by_step'
const SHOTS_DENSITY_KEY = 'jls_shots_density'
const ASSET_CONCURRENCY_KEY = 'jls_asset_batch_concurrency'
export const MSX_SETTINGS_STORAGE_KEY = 'jls_msx_settings_v1'
export const MSX_STEP_MODE_STORAGE_KEY = 'jls_msx_step_mode_v1'
export const SELECTED_STYLE_STORAGE_KEY = 'jls_selected_style_v1'
export const SCRIPT_EXECUTION_MODE_STORAGE_KEY = 'jls_script_execution_mode_v1'
export const ASSET_MODEL_STORAGE_KEY = 'jls_asset_selected_model_key_v1'
export const VIDEO_ENGINE_STORAGE_KEY = 'jls_video_engine_v1'
export const UI_FONT_SCALE_STORAGE_KEY = 'jls_ui_font_scale_v1'

const DEFAULT_RAIL_COLLAPSED: Record<StudioStep, boolean> = {
  1: false,
  2: false,
  3: false,
}

const PRODUCTION_VIEW_KEY = 'jls_production_view_v1'
const VIDEO_LAYOUT_KEY = 'jls_video_overview_layout_v1'

function readStoredVideoOverviewLayout(): VideoOverviewLayout {
  try {
    return typeof window !== 'undefined' && window.localStorage.getItem(VIDEO_LAYOUT_KEY) === 'list'
      ? 'list'
      : 'scene'
  } catch {
    return 'scene'
  }
}

export function readStudioNavigation(): { step: StudioStep; productionView: ProductionView } {
  const initial = { step: 1, productionView: 'video' } as const
  try {
    if (typeof window === 'undefined') return initial
    const raw = window.localStorage.getItem(ACTIVE_STEP_STORAGE_KEY)
    // 老版 4 对应成片。AI 剪辑仍需主动进入，以便核对分集后再加载素材。
    if (raw === '4') return { step: 3, productionView: 'video' }
    const saved = window.localStorage.getItem(PRODUCTION_VIEW_KEY)
    return {
      step: raw === '3' ? 3 : raw === '2' ? 2 : 1,
      productionView: saved === 'overview' || (!saved && raw === '3') ? 'overview' : 'video',
    }
  } catch {
    return initial
  }
}

function persistStep(step: StudioStep): void {
  try {
    window.localStorage.setItem(ACTIVE_STEP_STORAGE_KEY, String(step))
  } catch {
    /* ignore */
  }
}

function readStoredLeftRailByStep(): Record<StudioStep, boolean> {
  try {
    if (typeof window === 'undefined') return { ...DEFAULT_RAIL_COLLAPSED }
    const raw = window.localStorage.getItem(LEFT_RAIL_BY_STEP_KEY)
    if (!raw) return { ...DEFAULT_RAIL_COLLAPSED }
    const parsed = JSON.parse(raw) as Record<string, unknown>
    return {
      1: Boolean(parsed['1']),
      2: Boolean(parsed['2']),
      3: Boolean(parsed['3']),
    }
  } catch {
    return { ...DEFAULT_RAIL_COLLAPSED }
  }
}

function persistLeftRailByStep(next: Record<StudioStep, boolean>): void {
  try {
    window.localStorage.setItem(LEFT_RAIL_BY_STEP_KEY, JSON.stringify(next))
  } catch {
    /* ignore */
  }
}

function readStoredShotsDensity(): ShotsDensity {
  try {
    return typeof window !== 'undefined' && window.localStorage.getItem(SHOTS_DENSITY_KEY) === 'compact'
      ? 'compact'
      : 'comfortable'
  } catch {
    return 'comfortable'
  }
}

export function readStoredUiFontScale(): StudioFontScale {
  try {
    const raw = typeof window !== 'undefined' ? window.localStorage.getItem(UI_FONT_SCALE_STORAGE_KEY) : null
    if (raw === 'compact' || raw === 'standard' || raw === 'large') return raw
  } catch {
    /* ignore */
  }
  return 'standard'
}

function readStoredAssetConcurrency(): AssetBatchConcurrency {
  try {
    const raw = typeof window !== 'undefined' ? Number(window.localStorage.getItem(ASSET_CONCURRENCY_KEY)) : 4
    if (Number.isFinite(raw) && raw >= 1 && raw <= 6) return Math.trunc(raw)
  } catch {
    /* ignore */
  }
  return 4
}

const DEFAULT_MSX_SETTINGS: MsxSettings = {
  language: '普通话',
  timing: { mode: 'natural' },
  pace: 'standard',
  medium: 'cg',
  aspect: '9:16',
  segmentLimit: 15,
  promptFormat: 'seedance-2.0',
  style: {
    styleId: 'msx-medium-cg',
    styleName: 'CG（三维动画）',
    stylePrompt: '三维动画，清楚的体积与材质、自然的全局照明、可读的空间纵深和有重量的运动。',
    referenceImageUrl: null,
  },
}

export function readStoredMsxSettings(): MsxSettings {
  try {
    if (typeof window === 'undefined') return DEFAULT_MSX_SETTINGS
    const raw = window.localStorage.getItem(MSX_SETTINGS_STORAGE_KEY)
    if (!raw) return DEFAULT_MSX_SETTINGS
    const parsed = msxSettingsSchema.safeParse(JSON.parse(raw))
    return parsed.success ? parsed.data : DEFAULT_MSX_SETTINGS
  } catch {
    return DEFAULT_MSX_SETTINGS
  }
}

function persistMsxSettings(settings: MsxSettings): void {
  try {
    window.localStorage.setItem(MSX_SETTINGS_STORAGE_KEY, JSON.stringify(settings))
  } catch {
    /* ignore */
  }
}

export function readStoredMsxStepMode(): 'preview' | 'creation' {
  try {
    return typeof window !== 'undefined' && window.localStorage.getItem(MSX_STEP_MODE_STORAGE_KEY) === 'preview'
      ? 'preview'
      : 'creation'
  } catch {
    return 'creation'
  }
}

function persistMsxStepMode(mode: 'preview' | 'creation'): void {
  try {
    window.localStorage.setItem(MSX_STEP_MODE_STORAGE_KEY, mode)
  } catch {
    /* ignore */
  }
}

export function readStoredSelectedStyle(): ProductionStyle | null {
  try {
    if (typeof window === 'undefined') return null
    const raw = window.localStorage.getItem(SELECTED_STYLE_STORAGE_KEY)
    if (!raw) return null
    const parsed = ProductionStyleSchema.safeParse(JSON.parse(raw))
    return parsed.success ? parsed.data : null
  } catch {
    return null
  }
}

function persistSelectedStyle(style: ProductionStyle | null): void {
  try {
    if (style) window.localStorage.setItem(SELECTED_STYLE_STORAGE_KEY, JSON.stringify(style))
    else window.localStorage.removeItem(SELECTED_STYLE_STORAGE_KEY)
  } catch {
    /* ignore */
  }
}

export function readStoredScriptExecutionMode(): StudioScriptExecutionMode {
  try {
    return typeof window !== 'undefined' &&
      window.localStorage.getItem(SCRIPT_EXECUTION_MODE_STORAGE_KEY) === 'single'
      ? 'single'
      : 'atomic'
  } catch {
    return 'atomic'
  }
}

function persistScriptExecutionMode(mode: StudioScriptExecutionMode): void {
  try {
    window.localStorage.setItem(SCRIPT_EXECUTION_MODE_STORAGE_KEY, mode)
  } catch {
    /* ignore */
  }
}

function readStoredAssetModelKey(): string {
  try {
    return typeof window !== 'undefined' ? (window.localStorage.getItem(ASSET_MODEL_STORAGE_KEY) ?? '').trim() : ''
  } catch {
    return ''
  }
}

function readStoredVideoEngine(): StudioVideoEngine {
  try {
    return typeof window !== 'undefined' && window.localStorage.getItem(VIDEO_ENGINE_STORAGE_KEY) === 'api'
      ? 'api'
      : 'doubao'
  } catch {
    return 'doubao'
  }
}

type StudioStoreState = {
  step: StudioStep
  productionView: ProductionView
  agentMode: StudioAgentMode
  videoEngine: StudioVideoEngine
  msxSettings: MsxSettings
  msxStepMode: 'preview' | 'creation'
  scriptExecutionMode: StudioScriptExecutionMode
  msxPreview: MsxPreview | null
  msxRawJson: string
  selectedStyle: ProductionStyle | null
  promptEditor: StudioPromptEditorTarget | null
  selectedMsxSkillKey: string
  selectedScreenplaySkillKey: string
  skillCatalogRevision: number
  // 左栏按步骤独立记忆折叠
  leftRailCollapsedByStep: Record<StudioStep, boolean>
  // 主区滚动同步（scroll-spy）与步骤③当前聚焦分镜
  activeScrollItemId: string
  focusedShotId: string | null
  // 步骤②筛选与生图通道/并发（主区与左栏共享）
  assetFilter: StudioAssetFilter
  assetStatusFilter: StudioAssetStatusFilter
  assetImageModels: StudioImageModelBrief[]
  assetSelectedModelKey: string
  assetBatchConcurrency: AssetBatchConcurrency
  // 步骤③密度与问题快捷筛选
  shotsDensity: ShotsDensity
  videoOverviewLayout: VideoOverviewLayout
  // 全局界面字号档位（紧凑 / 标准 / 大字）
  uiFontScale: StudioFontScale
  shotsOnlyMissing: boolean
  shotsOnlyEmptyDialogue: boolean
  // 步骤①状态单源与正文快照
  episodeScriptProgress: EpisodeScriptProgress | null
  scriptTextSnapshot: string
  // 跨栏定位与动作触发
  scrollTarget: StudioScrollTarget | null
  retryVideoShotRequest: { shotId: string; seq: number } | null
  setStep: (step: StudioStep) => void
  openProduction: (view: ProductionView, layout?: VideoOverviewLayout) => void
  setVideoOverviewLayout: (layout: VideoOverviewLayout) => void
  setAgentMode: (mode: StudioAgentMode) => void
  setVideoEngine: (engine: StudioVideoEngine) => void
  setMsxSettings: (settings: MsxSettings, stepMode?: 'preview' | 'creation') => void
  setScriptExecutionMode: (mode: StudioScriptExecutionMode) => void
  setMsxPreview: (preview: MsxPreview | null) => void
  setMsxRawJson: (raw: string) => void
  setSelectedStyle: (style: ProductionStyle | null) => void
  setSelectedMsxSkillKey: (key: string) => void
  setSelectedScreenplaySkillKey: (key: string) => void
  bumpSkillCatalogRevision: () => void
  setLeftRailCollapsedForStep: (step: StudioStep, collapsed: boolean) => void
  toggleLeftRailCollapsedForStep: (step: StudioStep) => void
  setActiveScrollItemId: (id: string) => void
  setFocusedShotId: (id: string | null) => void
  setAssetFilter: (filter: StudioAssetFilter) => void
  setAssetStatusFilter: (filter: StudioAssetStatusFilter) => void
  setAssetImageModels: (models: StudioImageModelBrief[]) => void
  setAssetSelectedModelKey: (key: string) => void
  setAssetBatchConcurrency: (count: AssetBatchConcurrency) => void
  setShotsDensity: (density: ShotsDensity) => void
  setUiFontScale: (scale: StudioFontScale) => void
  setShotsOnlyMissing: (v: boolean) => void
  setShotsOnlyEmptyDialogue: (v: boolean) => void
  setEpisodeScriptProgress: (progress: EpisodeScriptProgress | null) => void
  setScriptTextSnapshot: (text: string) => void
  requestScrollTo: (target: Omit<StudioScrollTarget, 'seq'>) => void
  requestRetryVideoShot: (shotId: string) => void
  openPromptEditor: (target: StudioPromptEditorTarget) => void
  closePromptEditor: () => void
}

export const useStudioStore = create<StudioStoreState>((set, get) => ({
  ...readStudioNavigation(),
  videoOverviewLayout: readStoredVideoOverviewLayout(),
  agentMode: 'msx_drama',
  videoEngine: readStoredVideoEngine(),
  msxSettings: readStoredMsxSettings(),
  msxStepMode: readStoredMsxStepMode(),
  scriptExecutionMode: readStoredScriptExecutionMode(),
  msxPreview: null,
  msxRawJson: '',
  selectedStyle: readStoredSelectedStyle(),
  promptEditor: null,
  selectedMsxSkillKey: 'mingstudio-msx-creation',
  selectedScreenplaySkillKey: 'mingstudio-plus-screenplay',
  skillCatalogRevision: 0,
  leftRailCollapsedByStep: readStoredLeftRailByStep(),
  activeScrollItemId: '',
  focusedShotId: null,
  assetFilter: 'all',
  assetStatusFilter: 'all',
  assetImageModels: [],
  assetSelectedModelKey: readStoredAssetModelKey(),
  assetBatchConcurrency: readStoredAssetConcurrency(),
  shotsDensity: readStoredShotsDensity(),
  uiFontScale: readStoredUiFontScale(),
  shotsOnlyMissing: false,
  shotsOnlyEmptyDialogue: false,
  episodeScriptProgress: null,
  scriptTextSnapshot: '',
  scrollTarget: null,
  retryVideoShotRequest: null,
  setStep: (step) => {
    if (step === 3) return get().openProduction(get().productionView)
    persistStep(step)
    set({ step, activeScrollItemId: '' })
  },
  openProduction: (productionView, layout) => {
    try {
      window.localStorage.setItem(PRODUCTION_VIEW_KEY, productionView)
      if (layout) window.localStorage.setItem(VIDEO_LAYOUT_KEY, layout)
    } catch {
      // 无法持久化时仍允许在本次会话内切换。
    }
    persistStep(3)
    set((prev) => ({
      step: 3,
      productionView,
      videoOverviewLayout: layout ?? prev.videoOverviewLayout,
      activeScrollItemId: '',
    }))
  },
  setVideoOverviewLayout: (videoOverviewLayout) => {
    try {
      window.localStorage.setItem(VIDEO_LAYOUT_KEY, videoOverviewLayout)
    } catch {
      /* ignore */
    }
    set({ videoOverviewLayout })
  },
  setAgentMode: (agentMode) => set({ agentMode }),
  setVideoEngine: (videoEngine) => {
    try {
      window.localStorage.setItem(VIDEO_ENGINE_STORAGE_KEY, videoEngine)
    } catch {
      /* ignore */
    }
    set({ videoEngine })
  },
  setMsxSettings: (msxSettings, msxStepMode) =>
    set((prev) => {
      const nextStepMode = msxStepMode ?? prev.msxStepMode
      persistMsxSettings(msxSettings)
      if (msxStepMode !== undefined) persistMsxStepMode(nextStepMode)
      return {
        msxSettings,
        msxStepMode: nextStepMode,
      }
    }),
  setScriptExecutionMode: (scriptExecutionMode) => {
    persistScriptExecutionMode(scriptExecutionMode)
    set({ scriptExecutionMode })
  },
  setMsxPreview: (msxPreview) => set({ msxPreview }),
  setMsxRawJson: (msxRawJson) => set({ msxRawJson }),
  setSelectedStyle: (selectedStyle) => {
    persistSelectedStyle(selectedStyle)
    set({ selectedStyle })
  },
  setSelectedMsxSkillKey: (selectedMsxSkillKey) => set({ selectedMsxSkillKey }),
  setSelectedScreenplaySkillKey: (selectedScreenplaySkillKey) => set({ selectedScreenplaySkillKey }),
  bumpSkillCatalogRevision: () => set((prev) => ({ skillCatalogRevision: prev.skillCatalogRevision + 1 })),
  setLeftRailCollapsedForStep: (step, collapsed) =>
    set((prev) => {
      const next = { ...prev.leftRailCollapsedByStep, [step]: collapsed }
      persistLeftRailByStep(next)
      return { leftRailCollapsedByStep: next }
    }),
  toggleLeftRailCollapsedForStep: (step) =>
    set((prev) => {
      const next = { ...prev.leftRailCollapsedByStep, [step]: !prev.leftRailCollapsedByStep[step] }
      persistLeftRailByStep(next)
      return { leftRailCollapsedByStep: next }
    }),
  setActiveScrollItemId: (activeScrollItemId) => set({ activeScrollItemId }),
  setFocusedShotId: (focusedShotId) => set({ focusedShotId }),
  setAssetFilter: (assetFilter) => set({ assetFilter }),
  setAssetStatusFilter: (assetStatusFilter) => set({ assetStatusFilter }),
  setAssetImageModels: (assetImageModels) => set({ assetImageModels }),
  setAssetSelectedModelKey: (assetSelectedModelKey) => {
    try {
      if (assetSelectedModelKey.trim()) {
        window.localStorage.setItem(ASSET_MODEL_STORAGE_KEY, assetSelectedModelKey.trim())
      } else {
        window.localStorage.removeItem(ASSET_MODEL_STORAGE_KEY)
      }
    } catch {
      /* ignore */
    }
    set({ assetSelectedModelKey })
  },
  setAssetBatchConcurrency: (assetBatchConcurrency) => {
    try {
      window.localStorage.setItem(ASSET_CONCURRENCY_KEY, String(assetBatchConcurrency))
    } catch {
      /* ignore */
    }
    set({ assetBatchConcurrency })
  },
  setShotsDensity: (shotsDensity) => {
    try {
      window.localStorage.setItem(SHOTS_DENSITY_KEY, shotsDensity)
    } catch {
      /* ignore */
    }
    set({ shotsDensity })
  },
  setUiFontScale: (uiFontScale) => {
    try {
      window.localStorage.setItem(UI_FONT_SCALE_STORAGE_KEY, uiFontScale)
    } catch {
      /* ignore */
    }
    set({ uiFontScale })
  },
  setShotsOnlyMissing: (shotsOnlyMissing) => set({ shotsOnlyMissing }),
  setShotsOnlyEmptyDialogue: (shotsOnlyEmptyDialogue) => set({ shotsOnlyEmptyDialogue }),
  setEpisodeScriptProgress: (episodeScriptProgress) => set({ episodeScriptProgress }),
  setScriptTextSnapshot: (scriptTextSnapshot) => set({ scriptTextSnapshot }),
  requestScrollTo: (target) =>
    set((prev) => ({
      activeScrollItemId: target.id,
      scrollTarget: { ...target, seq: (prev.scrollTarget?.seq ?? 0) + 1 },
    })),
  requestRetryVideoShot: (shotId) =>
    set((prev) => ({
      retryVideoShotRequest: { shotId, seq: (prev.retryVideoShotRequest?.seq ?? 0) + 1 },
    })),
  openPromptEditor: (promptEditor) => set({ promptEditor }),
  closePromptEditor: () => set({ promptEditor: null }),
}))

export function summarizeMsxSettings(settings: MsxSettings, stepMode: 'preview' | 'creation'): string {
  const paceLabel = settings.pace === 'compact' ? '紧凑' : settings.pace === 'relaxed' ? '舒缓' : '标准'
  const formatLabel =
    settings.promptFormat === 'seedance-2.0'
      ? 'Seedance 2.0'
      : settings.promptFormat === 'seedance-2.5'
        ? 'Seedance 2.5'
        : '通用'
  return stepMode === 'preview'
    ? `${paceLabel} · ${formatLabel} · 含预览`
    : `${paceLabel} · ${formatLabel}`
}
