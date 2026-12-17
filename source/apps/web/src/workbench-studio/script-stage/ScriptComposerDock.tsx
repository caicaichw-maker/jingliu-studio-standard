import React from 'react'
import { Popover } from '@mantine/core'
import {
  IconAdjustments,
  IconArrowRight,
  IconCheck,
  IconChevronDown,
  IconCpu,
  IconCropLandscape,
  IconPalette,
  IconPlus,
  IconRefresh,
  IconSettings,
  IconSparkles,
  IconBolt,
} from '@tabler/icons-react'
import { msxAspects, type MsxSettings } from '../../../../../packages/schemas/msx-storyboard'
import type { ProductionStyle } from '../../../../../packages/schemas/production-document'
import type { ModelOption } from '../../config/models'
import { persistChatModelValue } from '../../ui/chat/chatModelSelection'
import { THINKING_LEVELS, type ChatModelSettings } from '../../ui/chat/useChatModelSettings'
import type { WorkbenchSkillCatalogItem } from '../studioSkillApi'
import type { ResolvedScriptStageStatus } from '../studioProjectData'
import { summarizeMsxSettings, type StudioScriptExecutionMode } from '../studioStore'
import type { ScriptStageSubTab } from './ScriptWorkbenchPanels'
import {
  ASPECT_DESCRIPTIONS,
  type StoryboardPipelineDefinition,
} from './studioSkillRegistry'

export type ScriptInputSource = 'script' | 'novel'

export type ScriptComposerDockProps = {
  activeTab: ScriptStageSubTab
  inputSource: ScriptInputSource
  onChangeInputSource: (next: ScriptInputSource) => void
  hasScript: boolean
  hasNovelInput: boolean
  hasAssets: boolean
  hasShots: boolean
  scriptStatus: ResolvedScriptStageStatus
  running: boolean

  // 技能选择（剧本拆解流水线 & 小说改编技能）
  pipelines: readonly StoryboardPipelineDefinition[]
  activePipelineId: string
  onSelectPipeline: (id: string) => void
  screenplaySkills: readonly WorkbenchSkillCatalogItem[]
  selectedScreenplaySkillKey: string
  onSelectScreenplaySkillKey: (key: string) => void
  adaptationMode: 'faithful' | 'reconstruct'
  onChangeAdaptationMode: (mode: 'faithful' | 'reconstruct') => void
  autoDecomposeAfterNovel: boolean
  onChangeAutoDecomposeAfterNovel: (v: boolean) => void
  onOpenSkillStudio?: () => void

  // 创作参数（常驻直显、原地弹窗修改）
  effectiveStyle: ProductionStyle
  msxSettings: MsxSettings
  msxStepMode: 'preview' | 'creation'
  executionMode: StudioScriptExecutionMode
  onChangeExecutionMode: (mode: StudioScriptExecutionMode) => void
  onOpenStyleModal: () => void
  onOpenDirectorModal: () => void
  onChangeAspect: (aspect: (typeof msxAspects)[number]) => void
  textModelOptions: ModelOption[]
  selectedModelValue: string | null
  modelLabel: string
  loadingModels: boolean
  chatModelSettings: ChatModelSettings
  onRefreshModels: () => void
  onSelectModel: (modelId: string, label: string) => void
  onChangeThinkingLevel: (level: ChatModelSettings['reasoningEffort']) => void
  onOpenModelSettings: () => void

  // 底部行动按钮
  onRunNovelToScript: () => void
  onRunExtractAssetsOnly: () => void
  onRunFullPipeline: (pipeline: StoryboardPipelineDefinition) => void
  onRunShotsOnly: (pipeline: StoryboardPipelineDefinition) => void
  onGoToAssetsStage: () => void
  onResyncToWorkbench: () => void
}

const MAX_INLINE_SKILLS = 5

/**
 * 步骤① 底部一体化双层创作坞（参考即梦 / 可灵 / Linear / Cursor 设计）：
 * - 第一行：技能显性平铺直选（内置 + 工坊新增自定义技能一目了然，自动适配当前场景）
 * - 第二行：核心创作参数常驻胶囊（画风 / 画幅 / 导演 / 模型 / 引擎，点谁原地弹泡修改，永不折叠遗忘）+ 右侧固定唯一品红主按钮
 * - 色彩纪律：95% 曜石中性灰阶 + 仅选中技能圆点与右下角唯一主 CTA 使用品牌品红，杜绝杂色堆砌
 */
export function ScriptComposerDock({
  activeTab,
  inputSource,
  onChangeInputSource,
  hasScript,
  hasNovelInput,
  hasAssets,
  hasShots,
  scriptStatus,
  running,
  pipelines,
  activePipelineId,
  onSelectPipeline,
  screenplaySkills,
  selectedScreenplaySkillKey,
  onSelectScreenplaySkillKey,
  adaptationMode,
  onChangeAdaptationMode,
  autoDecomposeAfterNovel,
  onChangeAutoDecomposeAfterNovel,
  onOpenSkillStudio,
  effectiveStyle,
  msxSettings,
  msxStepMode,
  executionMode,
  onChangeExecutionMode,
  onOpenStyleModal,
  onOpenDirectorModal,
  onChangeAspect,
  textModelOptions,
  selectedModelValue,
  modelLabel,
  loadingModels,
  chatModelSettings,
  onRefreshModels,
  onSelectModel,
  onChangeThinkingLevel,
  onOpenModelSettings,
  onRunNovelToScript,
  onRunExtractAssetsOnly,
  onRunFullPipeline,
  onRunShotsOnly,
  onGoToAssetsStage,
  onResyncToWorkbench,
}: ScriptComposerDockProps): JSX.Element {
  const [moreSkillsOpen, setMoreSkillsOpen] = React.useState(false)
  const [aspectMenuOpen, setAspectMenuOpen] = React.useState(false)
  const [modelMenuOpen, setModelMenuOpen] = React.useState(false)
  const [engineMenuOpen, setEngineMenuOpen] = React.useState(false)
  const [modelSearch, setModelSearch] = React.useState('')

  const isNovelOnlyMode = activeTab === 'script' && inputSource === 'novel'
  const showStoryboardControls = !isNovelOnlyMode || autoDecomposeAfterNovel

  const selectedPipeline =
    pipelines.find((p) => p.id === activePipelineId) ?? pipelines[0]

  const { inlinePipelines, overflowPipelines } = React.useMemo(() => {
    if (pipelines.length <= MAX_INLINE_SKILLS) {
      return { inlinePipelines: [...pipelines], overflowPipelines: [] as StoryboardPipelineDefinition[] }
    }
    const head = pipelines.slice(0, MAX_INLINE_SKILLS - 1)
    const rest = pipelines.slice(MAX_INLINE_SKILLS - 1)
    const activeInRest = rest.find((p) => p.id === selectedPipeline?.id)
    if (activeInRest) {
      return {
        inlinePipelines: [...head, activeInRest],
        overflowPipelines: rest.filter((p) => p.id !== activeInRest.id),
      }
    }
    return {
      inlinePipelines: [...head, rest[0]],
      overflowPipelines: rest.slice(1),
    }
  }, [pipelines, selectedPipeline?.id])

  const filteredModels = React.useMemo(() => {
    const q = modelSearch.trim().toLowerCase()
    if (!q) return textModelOptions
    return textModelOptions.filter((opt) =>
      `${opt.label} ${opt.value} ${opt.modelKey ?? ''}`.toLowerCase().includes(q),
    )
  }, [textModelOptions, modelSearch])

  const compactStyleName = React.useMemo(() => {
    const raw = effectiveStyle.styleName || '写实'
    return raw.replace(/（.*?）|\(.*?\)/g, '').trim() || raw
  }, [effectiveStyle.styleName])

  const directorSummary = React.useMemo(
    () => summarizeMsxSettings(msxSettings, msxStepMode),
    [msxSettings, msxStepMode],
  )

  return (
    <section className="jls-composer-dock" aria-label="剧本技能与创作控制坞">
      <div className="jls-composer-dock-inner">
        {/* 第一行：技能直选区（内置技能 + 工坊新增自定义技能平铺外露） */}
        <div className="jls-dock-row jls-dock-row--skills">
          {isNovelOnlyMode ? (
            <>
              <span className="jls-dock-label">改编技能</span>
              <div className="jls-dock-skill-strip" role="radiogroup" aria-label="选择小说改编技能">
                {screenplaySkills.map((skill) => {
                  const active = skill.key === selectedScreenplaySkillKey
                  return (
                    <button
                      key={skill.key}
                      type="button"
                      role="radio"
                      aria-checked={active}
                      className="jls-skill-chip"
                      data-active={active}
                      disabled={running}
                      title={skill.description || skill.name}
                      onClick={() => onSelectScreenplaySkillKey(skill.key)}
                    >
                      <span className="jls-skill-dot" aria-hidden="true" />
                      <span className="jls-skill-name">{skill.name}</span>
                      {!skill.builtin && <span className="jls-skill-tag">自定义</span>}
                    </button>
                  )
                })}

                <div className="jls-dock-divider" aria-hidden="true" />

                <div className="jls-seg-track" role="group" aria-label="改编忠实度">
                  <button
                    type="button"
                    className="jls-seg-tab"
                    data-active={adaptationMode === 'faithful'}
                    disabled={running}
                    onClick={() => onChangeAdaptationMode('faithful')}
                  >
                    忠实改编
                  </button>
                  <button
                    type="button"
                    className="jls-seg-tab"
                    data-active={adaptationMode === 'reconstruct'}
                    disabled={running}
                    onClick={() => onChangeAdaptationMode('reconstruct')}
                  >
                    允许重构
                  </button>
                </div>

                {autoDecomposeAfterNovel && selectedPipeline && (
                  <>
                    <div className="jls-dock-divider" aria-hidden="true" />
                    <span className="jls-dock-label">拆解</span>
                    {inlinePipelines.map((p) => {
                      const active = p.id === selectedPipeline.id
                      return (
                        <button
                          key={p.id}
                          type="button"
                          className="jls-skill-chip"
                          data-active={active}
                          disabled={running}
                          title={p.description}
                          onClick={() => onSelectPipeline(p.id)}
                        >
                          <span className="jls-skill-dot" aria-hidden="true" />
                          <span className="jls-skill-name">{p.shortName}</span>
                        </button>
                      )
                    })}
                  </>
                )}
              </div>
            </>
          ) : (
            <>
              <span className="jls-dock-label">拆解技能</span>
              <div className="jls-dock-skill-strip" role="radiogroup" aria-label="选择分镜拆解技能">
                {inlinePipelines.map((p) => {
                  const active = p.id === selectedPipeline?.id
                  return (
                    <button
                      key={p.id}
                      type="button"
                      role="radio"
                      aria-checked={active}
                      className="jls-skill-chip"
                      data-active={active}
                      disabled={running}
                      title={p.description}
                      onClick={() => onSelectPipeline(p.id)}
                    >
                      <span className="jls-skill-dot" aria-hidden="true" />
                      <span className="jls-skill-name">{p.shortName}</span>
                      <span className="jls-skill-tag">{p.isCustom ? '自定义' : p.badge}</span>
                    </button>
                  )
                })}

                {overflowPipelines.length > 0 && (
                  <Popover
                    opened={moreSkillsOpen}
                    onChange={setMoreSkillsOpen}
                    position="top-start"
                    shadow="md"
                    width={280}
                    withinPortal
                  >
                    <Popover.Target>
                      <button
                        type="button"
                        className="jls-skill-chip jls-skill-chip--more"
                        disabled={running}
                        onClick={() => setMoreSkillsOpen((v) => !v)}
                      >
                        <span>更多技能 +{overflowPipelines.length}</span>
                        <IconChevronDown size={13} />
                      </button>
                    </Popover.Target>
                    <Popover.Dropdown p={6}>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
                        {overflowPipelines.map((p) => (
                          <button
                            key={p.id}
                            type="button"
                            className="jls-pop-item"
                            style={{ flexDirection: 'column', alignItems: 'flex-start', gap: 2 }}
                            onClick={() => {
                              onSelectPipeline(p.id)
                              setMoreSkillsOpen(false)
                            }}
                          >
                            <div style={{ width: '100%', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                              <span style={{ fontWeight: 600 }}>{p.name}</span>
                              <span className="jls-skill-tag">{p.isCustom ? '自定义' : p.badge}</span>
                            </div>
                            <span className="jls-text-xs jls-muted">{p.description}</span>
                          </button>
                        ))}
                      </div>
                    </Popover.Dropdown>
                  </Popover>
                )}

                {selectedPipeline?.description && (
                  <span className="jls-dock-skill-desc jls-truncate" title={selectedPipeline.description}>
                    {selectedPipeline.description}
                  </span>
                )}
              </div>
            </>
          )}

          {onOpenSkillStudio && (
            <button
              type="button"
              className="jls-dock-manage-btn"
              disabled={running}
              onClick={onOpenSkillStudio}
              title="打开技能工坊新增或编辑自定义技能"
            >
              <IconPlus size={13} />
              <span>工坊技能</span>
            </button>
          )}
        </div>

        {/* 第二行：常驻核心参数胶囊 + 固定行动按钮区 */}
        <div className="jls-dock-row jls-dock-row--controls">
          <div className="jls-dock-params" aria-label="创作参数">
            {showStoryboardControls && (
              <>
                {/* 画风 */}
                <button
                  type="button"
                  className="jls-param-chip"
                  disabled={running}
                  onClick={onOpenStyleModal}
                  title={`画风与视觉：${effectiveStyle.styleName}`}
                >
                  <IconPalette size={13} className="jls-param-icon" />
                  <span className="jls-param-key">画风</span>
                  <span className="jls-param-val">{compactStyleName}</span>
                  <IconChevronDown size={12} className="jls-param-caret" />
                </button>

                {/* 画幅 */}
                <Popover
                  opened={aspectMenuOpen}
                  onChange={setAspectMenuOpen}
                  position="top-start"
                  shadow="md"
                  width={230}
                  withinPortal
                >
                  <Popover.Target>
                    <button
                      type="button"
                      className="jls-param-chip"
                      data-open={aspectMenuOpen || undefined}
                      disabled={running}
                      onClick={() => setAspectMenuOpen((v) => !v)}
                      title={`成片画幅比例：${msxSettings.aspect} · ${ASPECT_DESCRIPTIONS[msxSettings.aspect]}`}
                    >
                      <IconCropLandscape size={13} className="jls-param-icon" />
                      <span className="jls-param-key">画幅</span>
                      <span className="jls-param-val jls-mono">{msxSettings.aspect}</span>
                      <IconChevronDown size={12} className="jls-param-caret" />
                    </button>
                  </Popover.Target>
                  <Popover.Dropdown p={6}>
                    <div className="jls-text-xs jls-muted" style={{ fontWeight: 600, padding: '4px 8px 6px' }}>
                      成片画幅比例
                    </div>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                      {msxAspects.map((ratio) => {
                        const active = msxSettings.aspect === ratio
                        return (
                          <button
                            key={ratio}
                            type="button"
                            className="jls-pop-item"
                            data-active={active}
                            onClick={() => {
                              onChangeAspect(ratio)
                              setAspectMenuOpen(false)
                            }}
                          >
                            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                              <span className="jls-mono" style={{ fontWeight: 600, minWidth: 34 }}>{ratio}</span>
                              <span className="jls-text-xs jls-muted">{ASPECT_DESCRIPTIONS[ratio]}</span>
                            </span>
                            {active && <IconCheck size={14} style={{ color: 'var(--jls-accent)', flexShrink: 0 }} />}
                          </button>
                        )
                      })}
                    </div>
                  </Popover.Dropdown>
                </Popover>

                {/* 分镜导演参数 */}
                <button
                  type="button"
                  className="jls-param-chip"
                  disabled={running}
                  onClick={onOpenDirectorModal}
                  title={`分镜导演参数：${directorSummary}`}
                >
                  <IconAdjustments size={13} className="jls-param-icon" />
                  <span className="jls-param-key">导演</span>
                  <span className="jls-param-val">{directorSummary}</span>
                  <IconChevronDown size={12} className="jls-param-caret" />
                </button>
              </>
            )}

            {/* 推理模型 */}
            <Popover
              opened={modelMenuOpen}
              onChange={(next) => {
                setModelMenuOpen(next)
                if (next) onRefreshModels()
              }}
              position="top-start"
              shadow="md"
              width={310}
              withinPortal
            >
              <Popover.Target>
                <button
                  type="button"
                  className="jls-param-chip"
                  data-open={modelMenuOpen || undefined}
                  disabled={running}
                  onClick={() => {
                    const next = !modelMenuOpen
                    setModelMenuOpen(next)
                    if (next) onRefreshModels()
                  }}
                  title={`推理模型：${modelLabel}`}
                >
                  <IconCpu size={13} className="jls-param-icon" />
                  <span className="jls-param-key">模型</span>
                  <span className="jls-param-val jls-param-val--model">{modelLabel}</span>
                  <IconChevronDown size={12} className="jls-param-caret" />
                </button>
              </Popover.Target>
              <Popover.Dropdown p={8}>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '2px 4px' }}>
                    <span className="jls-text-sm" style={{ fontWeight: 600 }}>切换文字推理模型</span>
                    <span className="jls-text-xs jls-muted">{textModelOptions.length} 个可用</span>
                  </div>

                  {textModelOptions.length > 5 && (
                    <input
                      className="jls-input"
                      value={modelSearch}
                      onChange={(e) => setModelSearch(e.currentTarget.value)}
                      placeholder="搜索模型名称…"
                      style={{ height: 28, padding: '0 8px' }}
                    />
                  )}

                  <div className="jls-scroll" style={{ maxHeight: 210, display: 'flex', flexDirection: 'column', gap: 2 }}>
                    {loadingModels && textModelOptions.length === 0 ? (
                      <div className="jls-text-sm jls-muted" style={{ padding: 10 }}>读取模型列表中…</div>
                    ) : filteredModels.length === 0 ? (
                      <div className="jls-text-sm jls-muted" style={{ padding: 10 }}>
                        暂无可用文字模型，请点下方添加 API 连接
                      </div>
                    ) : (
                      filteredModels.map((opt) => {
                        const optId = opt.modelKey || opt.value
                        const active = selectedModelValue === optId || selectedModelValue === opt.value
                        return (
                          <button
                            key={optId}
                            type="button"
                            className="jls-pop-item"
                            data-active={active}
                            onClick={() => {
                              persistChatModelValue(optId)
                              onSelectModel(optId, opt.label || optId)
                              setModelMenuOpen(false)
                            }}
                          >
                            <span className="jls-truncate">{opt.label || optId}</span>
                            {active && <IconCheck size={14} style={{ color: 'var(--jls-accent)', flexShrink: 0 }} />}
                          </button>
                        )
                      })
                    )}
                  </div>

                  <div style={{ borderTop: '1px solid var(--jls-hair)', paddingTop: 8 }}>
                    <div className="jls-text-xs jls-muted" style={{ marginBottom: 5 }}>推理思考强度</div>
                    <div className="jls-seg-group">
                      {THINKING_LEVELS.map((lv) => (
                        <button
                          key={lv.value}
                          type="button"
                          className="jls-seg-btn"
                          style={{ height: 26, padding: '0 8px', flex: 1 }}
                          data-active={chatModelSettings.reasoningEffort === lv.value}
                          onClick={() => onChangeThinkingLevel(lv.value)}
                        >
                          {lv.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <button
                    type="button"
                    className="jls-pop-item"
                    style={{ borderTop: '1px solid var(--jls-hair)', borderRadius: '0 0 8px 8px', paddingTop: 8 }}
                    onClick={() => {
                      setModelMenuOpen(false)
                      onOpenModelSettings()
                    }}
                  >
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                      <IconSettings size={14} />
                      <span>管理 / 添加模型 API</span>
                    </span>
                    <IconArrowRight size={13} />
                  </button>
                </div>
              </Popover.Dropdown>
            </Popover>

            {/* 拆解引擎：仅在当前所选技能支持两段极速时动态显示 */}
            {showStoryboardControls && selectedPipeline?.supportsAtomicPipeline && (
              <Popover
                opened={engineMenuOpen}
                onChange={setEngineMenuOpen}
                position="top-start"
                shadow="md"
                width={250}
                withinPortal
              >
                <Popover.Target>
                  <button
                    type="button"
                    className="jls-param-chip"
                    data-open={engineMenuOpen || undefined}
                    disabled={running}
                    onClick={() => setEngineMenuOpen((v) => !v)}
                    title="拆解引擎：两段极速更稳防截断，单次直出兼容传统全量输出"
                  >
                    <IconBolt size={13} className="jls-param-icon" />
                    <span className="jls-param-key">引擎</span>
                    <span className="jls-param-val">
                      {executionMode === 'atomic' ? '两段极速' : '单次直出'}
                    </span>
                    <IconChevronDown size={12} className="jls-param-caret" />
                  </button>
                </Popover.Target>
                <Popover.Dropdown p={6}>
                  <div className="jls-text-xs jls-muted" style={{ fontWeight: 600, padding: '4px 8px 6px' }}>
                    分镜拆解引擎
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
                    <button
                      type="button"
                      className="jls-pop-item"
                      data-active={executionMode === 'atomic'}
                      style={{ flexDirection: 'column', alignItems: 'flex-start', gap: 2 }}
                      onClick={() => {
                        onChangeExecutionMode('atomic')
                        setEngineMenuOpen(false)
                      }}
                    >
                      <div style={{ width: '100%', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                        <span style={{ fontWeight: 600 }}>两段极速（推荐）</span>
                        {executionMode === 'atomic' && <IconCheck size={14} style={{ color: 'var(--jls-accent)' }} />}
                      </div>
                      <span className="jls-text-xs jls-muted">先提资产再拆分镜，输出减半、防截断、自动入库</span>
                    </button>
                    <button
                      type="button"
                      className="jls-pop-item"
                      data-active={executionMode === 'single'}
                      style={{ flexDirection: 'column', alignItems: 'flex-start', gap: 2 }}
                      onClick={() => {
                        onChangeExecutionMode('single')
                        setEngineMenuOpen(false)
                      }}
                    >
                      <div style={{ width: '100%', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                        <span style={{ fontWeight: 600 }}>单次直出</span>
                        {executionMode === 'single' && <IconCheck size={14} style={{ color: 'var(--jls-accent)' }} />}
                      </div>
                      <span className="jls-text-xs jls-muted">传统单次完整生成整套资产与分镜 JSON</span>
                    </button>
                  </div>
                </Popover.Dropdown>
              </Popover>
            )}
          </div>

          {/* 右侧：永不漂移的主行动区 */}
          <div className="jls-dock-actions">
            {isNovelOnlyMode ? (
              <>
                <label className="jls-dock-check">
                  <input
                    type="checkbox"
                    checked={autoDecomposeAfterNovel}
                    disabled={running}
                    onChange={(e) => onChangeAutoDecomposeAfterNovel(e.currentTarget.checked)}
                  />
                  <span>改完自动拆解</span>
                </label>
                <button
                  type="button"
                  className="jls-btn-primary"
                  disabled={!hasNovelInput || running}
                  onClick={() => {
                    onChangeInputSource('script')
                    onRunNovelToScript()
                  }}
                >
                  <span>
                    {autoDecomposeAfterNovel && selectedPipeline
                      ? `改编并拆解 · ${selectedPipeline.shortName}`
                      : '开始改编成剧本'}
                  </span>
                  <IconArrowRight size={14} />
                </button>
              </>
            ) : (
              <>
                {activeTab === 'script' && hasScript && !scriptStatus.effectiveSynced && !hasShots && (
                  <button
                    type="button"
                    className="jls-btn-ghost"
                    disabled={running}
                    onClick={onRunExtractAssetsOnly}
                  >
                    仅提资产卡
                  </button>
                )}

                {scriptStatus.effectiveSynced ? (
                  <>
                    {hasScript && selectedPipeline && (
                      <button
                        type="button"
                        className="jls-btn-ghost"
                        disabled={running}
                        onClick={() => onRunFullPipeline(selectedPipeline)}
                      >
                        <IconRefresh size={14} />
                        <span>重新拆解 · {selectedPipeline.shortName}</span>
                      </button>
                    )}
                    <button
                      type="button"
                      className="jls-btn-primary"
                      disabled={running}
                      onClick={onGoToAssetsStage}
                    >
                      <span>进入资产生图</span>
                      <IconArrowRight size={14} />
                    </button>
                  </>
                ) : hasShots || scriptStatus.hasWorkbenchNodes ? (
                  <>
                    {hasScript && selectedPipeline && (
                      <button
                        type="button"
                        className="jls-btn-ghost"
                        disabled={running}
                        onClick={() => onRunFullPipeline(selectedPipeline)}
                      >
                        <IconRefresh size={14} />
                        <span>重新拆解 · {selectedPipeline.shortName}</span>
                      </button>
                    )}
                    <button
                      type="button"
                      className="jls-btn-primary"
                      disabled={running}
                      onClick={onResyncToWorkbench}
                    >
                      <span>同步到工作台并继续</span>
                      <IconArrowRight size={14} />
                    </button>
                  </>
                ) : activeTab === 'assets' && hasAssets && hasScript && selectedPipeline ? (
                  <button
                    type="button"
                    className="jls-btn-primary"
                    disabled={running}
                    onClick={() =>
                      selectedPipeline.supportsAtomicPipeline && executionMode === 'atomic'
                        ? onRunShotsOnly(selectedPipeline)
                        : onRunFullPipeline(selectedPipeline)
                    }
                  >
                    <span>按当前资产拆分镜 · {selectedPipeline.shortName}</span>
                    <IconArrowRight size={14} />
                  </button>
                ) : (
                  <button
                    type="button"
                    className="jls-btn-primary"
                    disabled={!hasScript || running || !selectedPipeline}
                    onClick={() => selectedPipeline && onRunFullPipeline(selectedPipeline)}
                  >
                    <IconSparkles size={14} />
                    <span>开始拆解 · {selectedPipeline?.shortName ?? '漫剧版'}</span>
                    <IconArrowRight size={14} />
                  </button>
                )}
              </>
            )}
          </div>
        </div>
      </div>
    </section>
  )
}
