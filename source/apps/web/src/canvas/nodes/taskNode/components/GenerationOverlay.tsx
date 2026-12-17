import React from 'react'
import { shotOrbSize, subscribeShotOrb } from '../../../workbench/doubao/shotOrbFrames'
import { useNeuralSceneSettings } from '../../../../portal/neural/neuralSceneSettings'
import './GenerationOverlay.css'

type GenerationOverlayProps = {
  visible: boolean
  status: 'idle' | 'queued' | 'running' | 'success' | 'error' | 'canceled'
  progress?: number | null
  label?: string
  orbLayout?: 'center' | 'badge'
  animate?: boolean
}

/** Shared by focused bodies and unfocused preview shells. No generation work runs here. */
export function GenerationOverlay({ visible, status, progress, label: explicitLabel, animate = true, orbLayout = 'badge' }: GenerationOverlayProps): JSX.Element | null {
  const ref = React.useRef<HTMLDivElement>(null)
  const orb = React.useRef<HTMLCanvasElement>(null)
  const playing = useNeuralSceneSettings(state => state.playback === 'playing')
  const [moving, setMoving] = React.useState(false)
  const running = status === 'running'
  React.useEffect(() => {
    const element = ref.current
    if (!visible || !running || !animate || !playing || !element) { setMoving(false); return }
    let intersects = false
    const sync = (): void => setMoving(intersects && !document.hidden)
    const observer = new IntersectionObserver(entries => { intersects = entries[0]?.isIntersecting ?? false; sync() }, { root: element.closest('.react-flow') })
    observer.observe(element)
    document.addEventListener('visibilitychange', sync)
    return () => {
      observer.disconnect(); document.removeEventListener('visibilitychange', sync)
    }
  }, [visible, running, animate, playing])
  React.useEffect(() => {
    if (running && visible && moving && orb.current) return subscribeShotOrb(orb.current)
  }, [running, visible, moving, orbLayout])
  if (!visible || (status !== 'running' && status !== 'queued')) return null
  const pct = typeof progress === 'number' && Number.isFinite(progress) ? Math.max(0, Math.min(100, progress)) : null
  const label = explicitLabel || (running ? '生成中' : '排队中')
  return <div ref={ref} className="tc-task-node__gen-overlay" data-state={status} data-layout={animate ? orbLayout : 'badge'} data-motion={moving ? 'active' : 'paused'} aria-label="generation-overlay">
    <div className="tc-task-node__gen-overlay-status" role="status">
      {running && moving ? <canvas ref={orb} {...shotOrbSize} className="tc-gen-core" aria-hidden="true"/> :
        <span className="tc-task-node__gen-overlay-dot" aria-hidden="true"/>}
      <span className="tc-gen-caption"><span>{label}</span>{running && pct !== null && <span>{pct}%</span>}</span>
    </div>
    {running && <div className="tc-task-node__gen-overlay-progress" role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct ?? undefined}>
      <span className={pct === null ? 'tc-task-node__gen-overlay-indeterminate' : 'tc-task-node__gen-overlay-value'} style={pct === null ? undefined : { width: `${pct}%` }}/>
    </div>}
  </div>
}

export default React.memo(GenerationOverlay)
