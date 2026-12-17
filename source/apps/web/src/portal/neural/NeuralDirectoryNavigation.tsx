import React from 'react'
import { navigateNeuralPortal } from './neuralRouteTransition'
import type { PortalSidebarPage } from '../portalSidebarStore'
import { NeuralHomeScene } from './NeuralHomeScene'
import { NovelStudioPreviewButton } from './NovelStudioPreviewButton'
import { NOVEL_STUDIO_PAUSED } from '../novelStudioAvailability'
import { directoryDestinations, measureNeuralScene } from './neuralSceneLayout'

/** The home graph moves left to become navigation across all four directories. */
export function NeuralDirectoryNavigation({ active, collapsed, id }: { active: PortalSidebarPage; collapsed: boolean; id: string }): JSX.Element {
  const [layout, setLayout] = React.useState(() => measureNeuralScene(280, 640, 'directory'))
  const navigate = (event: React.MouseEvent<HTMLAnchorElement>, href: string): void => {
    if (event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return
    event.preventDefault(); navigateNeuralPortal(href)
  }
  return <aside className="ming-neural-directory" aria-label="球体导航区域" id={id} hidden={collapsed}>
    <div className="ming-neural-directory__scene">
      <NeuralHomeScene variant="directory" active={directoryDestinations.findIndex(destination => destination.key === active)} onLayout={setLayout}/>
      <a className="ming-neural-directory__home" href="/" aria-label="球体：返回主页"
        style={{ left: layout.cx, top: layout.cy, width: layout.r * 2.2, height: layout.r * 2.2 }} onClick={event => navigate(event, '/')}>
        <span className="ming-neural-directory__home-label" style={{ top: layout.r * 2.2 + 8 }}>主页</span>
      </a>
      <nav className="ming-neural-directory__destinations" aria-label="球体导航">
        {directoryDestinations.map((destination, index) => {
          const props = {
            className: 'ming-neural-directory__destination',
            style: { left: layout.destinations[index].x, top: layout.destinations[index].y, '--directory-jelly-size': `${layout.jellySize}px` } as React.CSSProperties,
          }
          const label = <><span className="ming-neural-directory__hit"/><span className="ming-neural-directory__label">{destination.label}</span></>
          return destination.key === 'novels' && NOVEL_STUDIO_PAUSED
            ? <NovelStudioPreviewButton key={destination.key} {...props}>{label}</NovelStudioPreviewButton>
            : <a key={destination.key} {...props} href={destination.href} aria-current={destination.key === active ? 'page' : undefined}
              onClick={event => navigate(event, destination.href)}>{label}</a>
        })}
      </nav>
    </div>
  </aside>
}
