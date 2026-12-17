import React from 'react'
import { LicenseAvatar } from '../account/LicenseAvatar'
import { IconLayoutSidebarLeftCollapse, IconLayoutSidebarLeftExpand, IconSettings } from '@tabler/icons-react'
import { TapCanvasWordmark } from '../../ui/brand/TapCanvasMark'
import { STUDIO_BRAND } from '../../config/studioBrand'
import { navigateNeuralPortal } from './neuralRouteTransition'
import type { PortalSidebarPage } from '../portalSidebarStore'

const ModelSettingsModal = React.lazy(() => import('../../ui/local-models/ModelSettingsModal'))

export function NeuralPortalNavigation({ active, collapsed, onToggle, navigationId }: { active: PortalSidebarPage; collapsed: boolean; onToggle: () => void; navigationId: string }): JSX.Element {
  const [settingsOpen, setSettingsOpen] = React.useState(false)
  const navigate = (event: React.MouseEvent<HTMLAnchorElement>, href: string): void => {
    if (event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return
    event.preventDefault(); navigateNeuralPortal(href)
  }
  return <>
    <header className="ming-neural-header">
      <a className="ming-neural-header__brand" href="/" aria-label={`${STUDIO_BRAND.name} 主页`} onClick={event => navigate(event, '/')}>
        <TapCanvasWordmark className="ming-neural-header__wordmark" markClassName="ming-neural-header__mark" nameClassName="ming-neural-header__name" markSize={27}/>
      </a>
      {active !== 'home' && <button className="ming-neural-header__toggle" type="button" onClick={onToggle}
        aria-label={collapsed ? '展开左侧导航' : '收起左侧导航'} title={collapsed ? '展开左侧导航' : '收起左侧导航'}
        aria-expanded={!collapsed} aria-controls={navigationId}>
        {collapsed ? <IconLayoutSidebarLeftExpand size={19}/> : <IconLayoutSidebarLeftCollapse size={19}/>}
      </button>}
      <div className="ming-neural-header__actions">
        <button className="ming-neural-header__settings" type="button" aria-label="设置" title="设置" onClick={() => setSettingsOpen(true)}><IconSettings className="ming-neural-header__settings-icon" size={19}/></button>
        <LicenseAvatar />
      </div>
    </header>
    {settingsOpen && <React.Suspense fallback={null}><ModelSettingsModal opened onClose={() => setSettingsOpen(false)}/></React.Suspense>}
  </>
}
