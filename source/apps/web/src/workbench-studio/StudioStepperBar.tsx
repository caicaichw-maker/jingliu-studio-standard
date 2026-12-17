import React from 'react'
import { IconCheck } from '@tabler/icons-react'
import type { ResolvedScriptStageStatus, StudioEpisodeStats } from './studioProjectData'
import type { ProductionView, StudioStep } from './studioStore'

type StudioStepperBarProps = {
  step: StudioStep
  productionView?: ProductionView
  stats: StudioEpisodeStats
  scriptStatus: ResolvedScriptStageStatus
  variant?: 'inline' | 'standalone'
  compact?: boolean
  className?: string
  editing?: boolean
  onEdit?: () => void
  onSelectStep: (step: StudioStep) => void
}

type StepMeta = {
  n: StudioStep
  label: string
  badge: string
  tone: 'done' | 'accent' | 'amber' | 'fail' | 'running' | 'neutral'
  completed: boolean
}

export function StudioStepperBar({
  step,
  productionView,
  stats,
  scriptStatus,
  variant = 'standalone',
  compact = false,
  className,
  editing,
  onEdit,
  onSelectStep,
}: StudioStepperBarProps): JSX.Element {
  const step2Completed = stats.totalAssets > 0 && stats.missingAssets === 0
  const step3Completed = stats.totalShots > 0 && stats.doneVideos === stats.totalShots && !stats.runningVideos
  const needsRefs = !step3Completed && stats.shotsWithMissingRefs > 0

  const productionStatus = [
    productionView === 'overview' ? '当前：分镜总览' : '当前：视频制作',
    `视频完成 ${stats.doneVideos}/${stats.totalShots}`,
    stats.shotsWithMissingRefs > 0 && `${stats.shotsWithMissingRefs} 镜缺参考图`,
    stats.runningVideos > 0 && `${stats.runningVideos} 镜生成中`,
  ].filter(Boolean).join(' · ')

  const steps: StepMeta[] = [
    {
      n: 1,
      label: '剧本',
      badge: scriptStatus.stepBadge,
      tone: scriptStatus.stepTone,
      completed: scriptStatus.isStepCompleted,
    },
    {
      n: 2,
      label: '资产',
      badge: `${stats.readyAssets}/${stats.totalAssets}`,
      tone: step2Completed ? 'done' : stats.missingAssets > 0 ? 'amber' : 'neutral',
      completed: step2Completed,
    },
    {
      n: 3,
      label: '分镜制作',
      badge: `${stats.doneVideos}/${stats.totalShots}`,
      tone:
        stats.runningVideos > 0
          ? 'running'
          : needsRefs
            ? 'amber'
            : step3Completed
              ? 'done'
              : stats.doneVideos > 0
                ? 'accent'
                : 'neutral',
      completed: step3Completed,
    },
  ]

  return (
    <nav
      className={className ? `jls-stepper ${className}` : 'jls-stepper'}
      data-variant={variant}
      data-compact={compact ? 'true' : undefined}
      aria-label="创作流程步骤"
    >
      <div className="jls-stepper-track">
        {steps.map((item, idx) => {
          const isActive = !editing && step === item.n
          const prevActive = idx > 0 && !editing && step === steps[idx - 1].n
          const dotState =
            item.tone === 'running'
              ? 'running'
              : item.completed
                ? 'done'
                : item.tone === 'amber'
                  ? 'amber'
                  : isActive
                    ? 'active'
                    : 'idle'
          const sep = idx > 0 ? (
            <span
              className="jls-stepper-sep"
              data-hidden={prevActive || isActive ? 'true' : undefined}
              aria-hidden="true"
            />
          ) : null

          return (
            <React.Fragment key={item.n}>
              {sep}
              <button
                type="button"
                className="jls-stepper-step"
                data-active={isActive}
                data-completed={item.completed}
                aria-current={isActive ? 'step' : undefined}
                title={item.n === 3 ? `3 ${item.label} · ${productionStatus}` : `${item.n} ${item.label} · ${item.badge}`}
                onClick={() => onSelectStep(item.n)}
              >
                <span className="jls-stepper-dot" data-state={dotState} aria-hidden="true">
                  {dotState === 'done' && <IconCheck size={12} stroke={2.6} aria-hidden="true" />}
                </span>
                <span className="jls-stepper-num">{item.n}</span>
                <span className="jls-stepper-label">{item.label}</span>
                {item.badge && <span className="jls-stepper-meta">{item.badge}</span>}
              </button>
            </React.Fragment>
          )
        })}
        {onEdit && (
          <>
            <span
              className="jls-stepper-sep"
              data-hidden={(!editing && step === 3) || Boolean(editing) ? 'true' : undefined}
              aria-hidden="true"
            />
            <button
              type="button"
              className="jls-stepper-step jls-edit-entry"
              data-active={Boolean(editing)}
              aria-current={editing ? 'step' : undefined}
              title="4 AI 剪辑 · 接收本集已完成分镜，也可手动导入视频"
              onClick={onEdit}
            >
              <span className="jls-stepper-dot" data-state={editing ? 'active' : 'idle'} aria-hidden="true" />
              <span className="jls-stepper-num">4</span>
              <span className="jls-stepper-label">AI 剪辑<span className="jls-pro-step-tag">Pro</span></span>
            </button>
          </>
        )}
      </div>
    </nav>
  )
}
