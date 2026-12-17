import React from 'react'
import { NodeToolbar, Position } from '@xyflow/react'
import { IconSparkles, IconPlayerStop } from '@tabler/icons-react'
import './hoverQuickActions.css'

type Props = {
  visible: boolean
  selected: boolean
  label: string
  busy: boolean
  statusLabel: string
  onEnter: () => void
  onLeave: () => void
  onRun: () => void
  onStop: () => void
}

export function HoverQuickActions(p: Props) {
  if (p.selected) return null
  return <NodeToolbar isVisible={p.visible} position={Position.Bottom} offset={6}>
    <div className="tc-hover-actions nodrag nopan nowheel" role="toolbar" aria-label={`${p.label}快捷操作`}
      onMouseEnter={p.onEnter} onMouseLeave={p.onLeave} onFocus={p.onEnter}
      onBlur={event => { if (!event.currentTarget.contains(event.relatedTarget)) p.onLeave() }}
      onPointerDown={event => event.stopPropagation()} onClick={event => event.stopPropagation()}
      onDoubleClick={event => event.stopPropagation()}>
      <span className="tc-hover-actions__name" title={p.label}>{p.label}</span>
      {p.busy ? <>
        <span className="tc-hover-actions__status">{p.statusLabel}</span>
        <button type="button" title="停止任务" aria-label="停止任务" onClick={p.onStop}><IconPlayerStop size={16}/></button>
      </> : <button type="button" className="tc-hover-actions__generate" onClick={p.onRun}><IconSparkles size={16} stroke={1.7} aria-hidden="true"/><span>生成</span></button>}
    </div>
  </NodeToolbar>
}
