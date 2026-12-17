import React from 'react'
import { useRFStore } from '../store'
import './CanvasEmptyHint.css'

export function CanvasEmptyHint(): JSX.Element | null {
  const empty = useRFStore(state => state.nodes.length === 0)
  if (!empty) return null
  return <div className="tc-canvas-only-overlay canvas-empty-hint">右键画布 自由生成节点</div>
}
