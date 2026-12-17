import React from 'react'
import { Popover } from '@mantine/core'
import { IconAdjustmentsHorizontal, IconPlayerPause, IconPlayerPlay, IconRotateClockwise } from '@tabler/icons-react'
import { useNeuralSceneSettings } from './neuralSceneSettings'

export function NeuralSceneControls(): JSX.Element {
  const playback = useNeuralSceneSettings(state => state.playback)
  const speed = useNeuralSceneSettings(state => state.speed)
  const glow = useNeuralSceneSettings(state => state.glow)
  const stopped = playback === 'paused'
  const [opened, setOpened] = React.useState(false)
  const id = React.useId()
  return <section className="ming-neural-controls" aria-label="场景动效控制">
    <div className="ming-neural-controls__toolbar">
      <button className="ming-neural-controls__play" type="button" aria-label={stopped ? '播放场景动画' : '暂停场景动画'}
        onClick={() => useNeuralSceneSettings.getState().togglePlayback()}>
        {stopped ? <IconPlayerPlay size={15}/> : <IconPlayerPause size={15}/>}<span>{stopped ? '播放' : '暂停'}</span>
      </button>
      <Popover opened={opened} onChange={setOpened} position="top-end" offset={8} trapFocus returnFocus>
        <Popover.Target><button type="button" onClick={() => setOpened(!opened)} aria-expanded={opened} aria-label="动效设置">
          <IconAdjustmentsHorizontal size={16}/>动效设置
        </button></Popover.Target>
        <Popover.Dropdown className="ming-neural-controls__settings" aria-label="动效设置">
      <div className="ming-neural-controls__field">
        <label htmlFor={`${id}-speed`}>流动速度</label>
        <input id={`${id}-speed`} type="range" min="0.2" max="2" step="0.1" value={speed} aria-valuetext={`${speed.toFixed(1)} 倍`}
          style={{ '--range-fill': `${(speed - .2) / 1.8 * 100}%` } as React.CSSProperties} onChange={event => useNeuralSceneSettings.getState().setSpeed(event.currentTarget.valueAsNumber)}/>
        <output htmlFor={`${id}-speed`}>{speed.toFixed(1)}×</output>
      </div>
      <div className="ming-neural-controls__field">
        <label htmlFor={`${id}-glow`}>光晕强度</label>
        <input id={`${id}-glow`} type="range" min="0" max="100" step="1" value={Math.round(glow * 100)} aria-valuetext={`${Math.round(glow * 100)}%`}
          style={{ '--range-fill': `${glow * 100}%` } as React.CSSProperties} onChange={event => useNeuralSceneSettings.getState().setGlow(event.currentTarget.valueAsNumber / 100)}/>
        <output htmlFor={`${id}-glow`}>{Math.round(glow * 100)}%</output>
      </div>
      <button className="ming-neural-controls__reset" type="button" aria-label="重置场景" onClick={() => useNeuralSceneSettings.getState().reset()}><IconRotateClockwise size={15}/><span>重置</span></button>
        </Popover.Dropdown>
      </Popover>
    </div>
    <div className="ming-neural-controls__copy">
      <h2>让连接，像生命一样。</h2>
      <p id="ming-neural-scene-help">拖动球体旋转 · 点击水母进入</p>
    </div>
  </section>
}
