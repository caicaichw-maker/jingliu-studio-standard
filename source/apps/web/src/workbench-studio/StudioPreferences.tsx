import React from 'react'
import { IconCheck, IconVolume, IconVolumeOff, IconX } from '@tabler/icons-react'
import type { StudioFontScale } from './studioStore'
import type { OrbitPrefs } from './studioOrbitState'
import './studioPreferences.css'

const themes = { dark: '曜石黑', charcoal: '护眼灰', light: '经典白' }
const sizes = { compact: '紧凑', standard: '标准', large: '大字' }

type Props = {
  appearance: keyof typeof themes
  font: StudioFontScale
  setFont: (value: StudioFontScale) => void
  setTheme: (value: keyof typeof themes) => void
  sound: boolean
  toggleSound: () => void
  close: () => void
  prefs: OrbitPrefs
  controls: React.ReactNode
}

export function StudioPreferences({ appearance, font, setFont, setTheme, sound, toggleSound, close }: Props) {
  return (
    <section className="jls-prefs" aria-label="工作台偏好设置">
      <div className="jls-pref-line">
        <strong>偏好设置</strong>
        <button type="button" aria-label="关闭设置" onClick={close}>
          <IconX size={16} />
        </button>
      </div>
      <div className="jls-pref-caption">界面风格</div>
      <div className="jls-pref-choices" role="group" aria-label="界面外观风格">
        {(Object.keys(themes) as (keyof typeof themes)[]).map((id) => (
          <button key={id} type="button" aria-pressed={id === appearance} onClick={() => setTheme(id)}>
            <span data-theme={id} className="jls-pref-swatch">
              {id === appearance && <IconCheck size={13} />}
            </span>
            {themes[id]}
          </button>
        ))}
      </div>
      <div className="jls-pref-line jls-pref-font">
        <span>界面字号</span>
        <div className="jls-seg-track" role="group" aria-label="界面字号大小">
          {(Object.keys(sizes) as StudioFontScale[]).map((id) => (
            <button
              key={id}
              type="button"
              className="jls-seg-tab"
              data-active={font === id}
              aria-pressed={font === id}
              onClick={() => setFont(id)}
            >
              {sizes[id]}
            </button>
          ))}
        </div>
      </div>
      <button
        type="button"
        className="jls-pref-line jls-pref-rule"
        role="switch"
        aria-label="提示音"
        aria-checked={sound}
        onClick={toggleSound}
      >
        <span>{sound ? <IconVolume size={16} /> : <IconVolumeOff size={16} />} 提示音</span>
        <i />
      </button>
    </section>
  )
}
