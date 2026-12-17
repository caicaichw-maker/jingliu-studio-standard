import React from 'react'
import { Popover } from '@mantine/core'
import {
  IconArrowRight,
  IconCheck,
  IconChevronDown,
  IconSettings,
  IconX,
} from '@tabler/icons-react'
import { msxAspects, type MsxSettings } from '../../../../../packages/schemas/msx-storyboard'
import type { ProductionStyle } from '../../../../../packages/schemas/production-document'
import type { ModelOption } from '../../config/models'
import { persistChatModelValue } from '../../ui/chat/chatModelSelection'
import { THINKING_LEVELS, type ChatModelSettings } from '../../ui/chat/useChatModelSettings'
import type { ResolvedScriptStageStatus } from '../studioProjectData'
import { summarizeMsxSettings } from '../studioStore'
import {
  ASPECT_DESCRIPTIONS,
  type StoryboardPipelineDefinition,
} from './studioSkillRegistry'

export type ScriptExecutionMode = 'atomic' | 'single'

type ScriptParamsRailProps = {
  effectiveStyle: ProductionStyle
  msxSettings: MsxSettings
  msxStepMode: 'preview' | 'creation'
  executionMode: ScriptExecutionMode
  onChangeExecutionMode: (mode: ScriptExecutionMode) => void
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
  scriptStatus: ResolvedScriptStageStatus
  hasScript: boolean
  hasAssets: boolean
  hasShots: boolean
  busy: boolean
  pipelines: readonly StoryboardPipelineDefinition[]
  activePipelineId: string
  onRunPipeline: (pipeline: StoryboardPipelineDefinition) => void
  onRunShotsOnly: (pipeline: StoryboardPipelineDefinition) => void
  onGoToAssetsStage: () => void
  onResyncToWorkbench: () => void
  onClose: () => void
}

export function ScriptParamsRail({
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
  scriptStatus,
  hasScript,
  hasAssets,
  hasShots,
  busy,
  pipelines,
  activePipelineId,
  onRunPipeline,
  onRunShotsOnly,
  onGoToAssetsStage,
  onResyncToWorkbench,
  onClose,
}: ScriptParamsRailProps): JSX.Element {
  const [aspectMenuOpen, setAspectMenuOpen] = React.useState(false)
  const [modelMenuOpen, setModelMenuOpen] = React.useState(false)
  const [modelSearch, setModelSearch] = React.useState('')

  const filteredModels = React.useMemo(() => {
    const q = modelSearch.trim().toLowerCase()
    if (!q) return textModelOptions
    return textModelOptions.filter((opt) =>
      `${opt.label} ${opt.value} ${opt.modelKey ?? ''}`.toLowerCase().includes(q),
    )
  }, [textModelOptions, modelSearch])

  return (
    <aside className="jls-inspector" aria-label="剧本参数与进度检查器">
      <div className="jls-rail-header">
        <span className="jls-rail-title">参数与本集进度</span>
        <button
          type="button"
          className="jls-btn-icon"
          data-size="sm"
          title="收起检查器"
          aria-label="收起检查器"
          onClick={onClose}
        >
          <IconX size={14} />
        </button>
      </div>

      <div
        className="jls-scroll"
        style={{ flex: 1, minHeight: 0, padding: 12, display: 'flex', flexDirection: 'column', gap: 14 }}
      >
        {/* 区块 1：核心开拍与模型参数 */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <div className="jls-text-xs jls-muted" style={{ fontWeight: 600 }}>
            创作参数
          </div>

          <button
            type="button"
            onClick={onOpenStyleModal}
            className="jls-card"
            style={{ padding: '9px 11px', textAlign: 'left', cursor: 'pointer', display: 'flex', flexDirection: 'column', gap: 3 }}
          >
            <div className="jls-text-xs jls-muted" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span>画风与视觉</span>
              <IconChevronDown size={13} />
            </div>
            <div className="jls-text-md jls-truncate" style={{ fontWeight: 600, color: 'var(--jls-ink)' }}>
              {effectiveStyle.styleName}
            </div>
          </button>

          <Popover
            opened={aspectMenuOpen}
            onChange={setAspectMenuOpen}
            position="left-start"
            shadow="md"
            width={220}
            withinPortal
          >
            <Popover.Target>
              <button
                type="button"
                onClick={() => setAspectMenuOpen((v) => !v)}
                className="jls-card"
                style={{
                  padding: '9px 11px',
                  textAlign: 'left',
                  cursor: 'pointer',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 3,
                  borderColor: aspectMenuOpen ? 'var(--jls-accent)' : undefined,
                }}
              >
                <div className="jls-text-xs jls-muted" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span>成片画幅比例</span>
                  <IconChevronDown size={13} />
                </div>
                <div className="jls-text-md" style={{ fontWeight: 600, color: 'var(--jls-ink)' }}>
                  {msxSettings.aspect}{' '}
                  <span className="jls-text-xs jls-muted" style={{ fontWeight: 400 }}>
                    · {ASPECT_DESCRIPTIONS[msxSettings.aspect]}
                  </span>
                </div>
              </button>
            </Popover.Target>
            <Popover.Dropdown p={6}>
              <div className="jls-text-xs jls-muted" style={{ fontWeight: 600, padding: '4px 8px 6px' }}>
                选择成片画幅比例
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                {msxAspects.map((ratio) => (
                  <button
                    key={ratio}
                    type="button"
                    className="jls-pop-item"
                    data-active={msxSettings.aspect === ratio}
                    onClick={() => {
                      onChangeAspect(ratio)
                      setAspectMenuOpen(false)
                    }}
                  >
                    <span style={{ fontWeight: 600 }}>{ratio}</span>
                    <span className="jls-text-xs jls-muted">{ASPECT_DESCRIPTIONS[ratio]}</span>
                  </button>
                ))}
              </div>
            </Popover.Dropdown>
          </Popover>

          <button
            type="button"
            onClick={onOpenDirectorModal}
            className="jls-card"
            style={{ padding: '9px 11px', textAlign: 'left', cursor: 'pointer', display: 'flex', flexDirection: 'column', gap: 3 }}
          >
            <div className="jls-text-xs jls-muted" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span>分镜导演参数</span>
              <IconChevronDown size={13} />
            </div>
            <div className="jls-text-md" style={{ fontWeight: 600, color: 'var(--jls-ink)' }}>
              {summarizeMsxSettings(msxSettings, msxStepMode)}
            </div>
          </button>

          <Popover
            opened={modelMenuOpen}
            onChange={(next) => {
              setModelMenuOpen(next)
              if (next) onRefreshModels()
            }}
            position="left-start"
            shadow="md"
            width={300}
            withinPortal
          >
            <Popover.Target>
              <button
                type="button"
                onClick={() => {
                  const next = !modelMenuOpen
                  setModelMenuOpen(next)
                  if (next) onRefreshModels()
                }}
                className="jls-card"
                style={{
                  padding: '9px 11px',
                  textAlign: 'left',
                  cursor: 'pointer',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 3,
                  borderColor: modelMenuOpen ? 'var(--jls-accent)' : undefined,
                }}
              >
                <div className="jls-text-xs jls-muted" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span>推理模型</span>
                  <IconChevronDown size={13} />
                </div>
                <div className="jls-text-md jls-truncate" style={{ fontWeight: 600, color: 'var(--jls-ink)' }}>
                  {modelLabel}
                </div>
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
        </div>

        {/* 区块 2：拆解引擎 */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 6, borderTop: '1px solid var(--jls-hair)', paddingTop: 12 }}>
          <div className="jls-text-xs jls-muted" style={{ fontWeight: 600 }}>
            拆解引擎
          </div>
          <div className="jls-seg-track" style={{ width: '100%' }}>
            <button
              type="button"
              className="jls-seg-tab"
              style={{ flex: 1 }}
              data-active={executionMode === 'atomic'}
              data-accent="true"
              onClick={() => onChangeExecutionMode('atomic')}
              title="阶段 A 提资产 + 阶段 B 拆分镜，输出减半、防截断、自动入库"
            >
              两段极速
            </button>
            <button
              type="button"
              className="jls-seg-tab"
              style={{ flex: 1 }}
              data-active={executionMode === 'single'}
              data-accent="true"
              onClick={() => onChangeExecutionMode('single')}
              title="传统单次全量直出"
            >
              单次直出
            </button>
          </div>
        </div>

        {/* 区块 3：本集状态（与顶部步骤条 100% 单源一致） */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8, borderTop: '1px solid var(--jls-hair)', paddingTop: 12 }}>
          <div className="jls-text-xs jls-muted" style={{ fontWeight: 600 }}>
            本集进度
          </div>
          <div className="jls-card" style={{ padding: '10px 12px', display: 'flex', flexDirection: 'column', gap: 7 }}>
            <div className="jls-text-sm" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span className="jls-muted">剧本正文</span>
              <span style={{ fontWeight: 600, color: hasScript || scriptStatus.hasWorkbenchNodes ? 'var(--jls-ink)' : 'var(--jls-ink-4)' }}>
                {scriptStatus.scriptLabel}
              </span>
            </div>
            <div className="jls-text-sm" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span className="jls-muted">视觉资产</span>
              <span style={{ fontWeight: 600, color: 'var(--jls-ink-2)' }}>{scriptStatus.assetsLabel}</span>
            </div>
            <div className="jls-text-sm" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span className="jls-muted">分镜条目</span>
              <span style={{ fontWeight: 600, color: 'var(--jls-ink-2)' }}>{scriptStatus.shotsLabel}</span>
            </div>
            <div className="jls-text-sm" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span className="jls-muted">工作台入库</span>
              <span className="jls-dot-badge">
                <span className="jls-dot" data-tone={scriptStatus.syncTone} />
                <span>{scriptStatus.syncLabel}</span>
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* 检查器底部行动区（单一主色原则：最多 1 个品红主按钮，其余次级） */}
      <div style={{ padding: 12, borderTop: '1px solid var(--jls-hair)', display: 'flex', flexDirection: 'column', gap: 6 }}>
        {hasShots || scriptStatus.hasWorkbenchNodes ? (
          <>
            <button
              type="button"
              className="jls-btn-primary"
              style={{ width: '100%' }}
              disabled={busy}
              onClick={scriptStatus.effectiveSynced ? onGoToAssetsStage : onResyncToWorkbench}
            >
              <span>{scriptStatus.effectiveSynced ? '进入资产生图' : '同步到工作台并继续'}</span>
              <IconArrowRight size={14} />
            </button>
            {hasShots && scriptStatus.effectiveSynced && (
              <button
                type="button"
                className="jls-btn-ghost"
                style={{ width: '100%' }}
                disabled={busy}
                onClick={onResyncToWorkbench}
              >
                重新同步当前修改
              </button>
            )}
          </>
        ) : hasAssets && hasScript ? (
          pipelines.map((p, idx) => {
            const isPrimary = p.id === activePipelineId || (!activePipelineId && idx === 0)
            return (
              <button
                key={p.id}
                type="button"
                className={isPrimary ? 'jls-btn-primary' : 'jls-btn-ghost'}
                style={{ width: '100%' }}
                disabled={busy}
                onClick={() =>
                  p.supportsAtomicPipeline && executionMode === 'atomic'
                    ? onRunShotsOnly(p)
                    : onRunPipeline(p)
                }
              >
                <span>按资产拆分镜 · {p.shortName}</span>
                <IconArrowRight size={14} />
              </button>
            )
          })
        ) : hasScript ? (
          pipelines.map((p, idx) => {
            const isPrimary = p.id === activePipelineId || (!activePipelineId && idx === 0)
            return (
              <button
                key={p.id}
                type="button"
                className={isPrimary ? 'jls-btn-primary' : 'jls-btn-ghost'}
                style={{ width: '100%' }}
                disabled={busy}
                onClick={() => onRunPipeline(p)}
              >
                <span>一键转分镜 · {p.shortName}</span>
                <IconArrowRight size={14} />
              </button>
            )
          })
        ) : (
          <div className="jls-text-xs jls-muted" style={{ textAlign: 'center', padding: '4px 0' }}>
            粘贴剧本或小说原文即可开始拆解
          </div>
        )}
      </div>
    </aside>
  )
}
