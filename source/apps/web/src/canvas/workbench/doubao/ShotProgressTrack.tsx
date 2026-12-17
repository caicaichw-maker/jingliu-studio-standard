import { useState, type CSSProperties } from 'react'
import './shotProgressTrack.css'

const segmentCount = 32

type Props = {
  value: number | null
  className: string
  label?: string
  visible?: boolean
}

export function ShotProgressTrack({ value, className, label, visible = true }: Props) {
  const [motion, setMotion] = useState({ value, visible, steps: 0 })
  if (motion.value !== value || motion.visible !== visible) {
    const delta = visible && motion.visible && value !== null && motion.value !== null
      ? value - motion.value
      : 0
    setMotion({ value, visible, steps: delta > 0 ? Math.ceil(delta * segmentCount / 100) : 0 })
  }

  const style = {
    '--dw-progress-segment-count': segmentCount,
    '--dw-progress-steps': Math.max(1, motion.steps),
    '--dw-progress-duration': motion.steps > 0 ? `${Math.min(480, 140 + motion.steps * 48)}ms` : '0ms',
  } as CSSProperties

  return <div className={className} style={style} data-indeterminate={value === null} data-visible={visible}
    role={label ? 'progressbar' : undefined} aria-hidden={label ? undefined : true} aria-label={label}
    aria-valuenow={label ? value ?? undefined : undefined} aria-valuemin={label ? 0 : undefined}
    aria-valuemax={label ? 100 : undefined}>
    {value === null ? <span className="dw-shot-signal" aria-hidden="true"/> : <>
      <div className="dw-progress-segments" aria-hidden="true">
        <span className="dw-shot-progress-fill" style={{ width: `${value}%` }}/>
      </div>
      <div className="dw-progress-head" style={{ insetInlineStart: `${value}%` }} aria-hidden="true">
        {motion.steps > 0 && <div key={value} className="dw-progress-sparks">
          <i className="dw-progress-spark"/>
          <i className="dw-progress-spark"/>
          <i className="dw-progress-spark"/>
          <i className="dw-progress-spark"/>
          <i className="dw-progress-spark"/>
        </div>}
      </div>
    </>}
  </div>
}
