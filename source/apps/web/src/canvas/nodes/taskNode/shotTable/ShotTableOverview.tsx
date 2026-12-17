import React from 'react'
import { TextInput } from '@mantine/core'
import type { ShotTableData } from '@tapcanvas/shot-table-protocol'
import { compileClipSegments } from './compileClipSegments'

export type ShotTableOverviewProps = {
  className: string
  table: ShotTableData
  readOnly: boolean
  onChange: (key: string, value: string) => void
  onCommit: () => void
}

export const ShotTableOverview = React.memo(function ShotTableOverview({
  className,
  table,
  readOnly,
  onChange,
  onCommit,
}: ShotTableOverviewProps): JSX.Element {
  const compiled = React.useMemo(() => compileClipSegments(table), [table])
  const declaredRaw = String(table.overview.clipCount ?? '').trim()
  const declared = /^\d+$/u.test(declaredRaw) ? Number(declaredRaw) : null
  const summary = compiled.ok
    ? `按 15 秒编译：${compiled.segments.length} 段 · 共 ${compiled.totalSeconds}s${declared === null ? '' : ` · 表内声明 ${declared} 段${declared === compiled.segments.length ? '（一致）' : '（不一致）'}`}${compiled.oversizedShotIds.length ? ` · 超长镜头 ${compiled.oversizedShotIds.join('、')}` : ''}`
    : `按 15 秒编译：${compiled.reason}`

  return (
    <div className={`tc-shot-table__overview ${className}`}>
      {Object.entries(table.overview).map(([key, value]) => (
        <label className="tc-shot-table__overview-field" key={key}>
          <span className="tc-shot-table__overview-label">{key}</span>
          <TextInput
            className="tc-shot-table__overview-input nodrag nopan nowheel"
            size="xs"
            value={value}
            readOnly={readOnly || key === '总镜数'}
            onChange={(event) => onChange(key, event.currentTarget.value)}
            onBlur={onCommit}
            aria-label={`镜头总览：${key}`}
          />
        </label>
      ))}
      <div className={`tc-shot-table__segment-summary${compiled.ok ? '' : ' is-invalid'}`} role="status">
        {summary}
      </div>
    </div>
  )
})
