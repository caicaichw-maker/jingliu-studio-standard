import { useWorkbenchWindow } from '../detachedWorkbench'
import { useEffect, useRef } from 'react'
import { shotOrbSize, subscribeShotOrb } from './shotOrbFrames'
import { useNeuralSceneSettings } from '../../../portal/neural/neuralSceneSettings'
import { ShotProgressTrack } from './ShotProgressTrack'

export function ShotGenerationEffect({ label, visible }: { label: string; visible: boolean }) {
  const playing = useNeuralSceneSettings(state => state.playback === 'playing')
  const display = useWorkbenchWindow()
  const canvas = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    if (visible && playing && canvas.current) return subscribeShotOrb(canvas.current, display.document)
  }, [visible, playing, display])
  return <div className="dw-shot-generation">
    <div className="dw-shot-generation-content">
      <canvas className="dw-shot-orb" ref={canvas} {...shotOrbSize} aria-hidden="true" />
      <span className="dw-shot-generation-label">{label}</span>
    </div>
  </div>
}

export function ShotProgress({ value, label }: { value: number | null; label: string }) {
  return <div className="dw-card-progress" data-generating={label==='生成中'}>
    <div className="dw-progress-label"><span>{label}</span>{value !== null && <b>{value}%</b>}</div>
    <ShotProgressTrack className="dw-card-progress-track" value={value} label={label}/>
  </div>
}
