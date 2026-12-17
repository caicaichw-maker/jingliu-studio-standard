import React from 'react'
import { useUIStore } from '../uiStore'
import ModelSettingsModal from './ModelSettingsModal'

export default function LocalModelPanel(): JSX.Element | null {
  const active = useUIStore(state => state.activePanel)
  const setActivePanel = useUIStore(state => state.setActivePanel)
  return active === 'models' ? <ModelSettingsModal opened onClose={() => setActivePanel(null)} /> : null
}
