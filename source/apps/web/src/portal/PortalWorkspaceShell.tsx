import React from 'react'
import { NeuralPortalNavigation } from './neural/NeuralPortalNavigation'
import { NeuralDirectoryNavigation } from './neural/NeuralDirectoryNavigation'
import { PortalAtmosphere } from './PortalAtmosphere'
import { usePortalSidebarStore, type PortalSidebarPage } from './portalSidebarStore'
import './MingHomePage.css'
import './portalWorkspaceShell.css'
import './neural/neuralPortal.css'

/** Shared portal shell; all four directories keep the home graph at the left. */
export function PortalWorkspaceShell({ active, scrollRef, children }: React.PropsWithChildren<{
  active: PortalSidebarPage; scrollRef?: React.RefObject<HTMLElement>;
}>): JSX.Element {
  const directory = active !== 'home'
  const collapsed = usePortalSidebarStore(state => state.collapsed)
  const toggle = usePortalSidebarStore(state => state.toggle)
  const navigationId = React.useId()
  return <div className={`ming-home ming-neural-shell ming-portal-${active}${active === 'projects' ? ' ming-project-library' : ''}`}>
    <NeuralPortalNavigation active={active} collapsed={collapsed} onToggle={toggle} navigationId={navigationId}/>
    <div className={`ming-neural-workspace${directory ? ' ming-neural-workspace--directory' : ''}`}>
      {directory && <NeuralDirectoryNavigation active={active} collapsed={collapsed} id={navigationId}/>}
      <main className="ming-home-main" ref={scrollRef}>
        <PortalAtmosphere className="ming-home-atmosphere"/>
        <div className="ming-home-main__content">{children}</div>
      </main>
    </div>
  </div>
}
