import React from 'react'
import { CanvasLoadingScreen } from '../ui/CanvasLoadingScreen'
import { PortalAtmosphere } from './PortalAtmosphere'
import { loadCanvasHubPage, loadNeoTvPage, loadPromptDetailPage, loadPromptLibraryPage, loadSkillPortalPage, loadStyleLibraryPage, loadNovelStudioPage } from './portalRouteModules'
import { MingHomePage } from './MingHomePage'
import { PortalWorkspaceShell } from './PortalWorkspaceShell'
import { NOVEL_STUDIO_PAUSED, NOVEL_STUDIO_PAUSED_MESSAGE } from './novelStudioAvailability'
import './portal.css'

const NeoTvPageLazy = React.lazy(loadNeoTvPage)
const CanvasHubPageLazy = React.lazy(loadCanvasHubPage)
const StyleLibraryPageLazy = React.lazy(loadStyleLibraryPage)
const NovelStudioPageLazy = React.lazy(loadNovelStudioPage)
const SkillPortalPageLazy = React.lazy(loadSkillPortalPage)
const PromptLibraryPageLazy = React.lazy(loadPromptLibraryPage)
const PromptDetailPageLazy = React.lazy(loadPromptDetailPage)

export type PortalPageRoute = 'home' | 'prompts' | 'prompt-detail' | 'canvas-hub' | 'skills' | 'styles' | 'novels'

export function resolvePortalPageRoute(pathname: string): PortalPageRoute | null {
  if (['/', '/home', '/home/', '/projects', '/projects/', '/neo-tv', '/neo-tv/'].includes(pathname)) return 'home'
  if (pathname === '/styles' || pathname === '/styles/') return 'styles'
  if (pathname === '/novels' || pathname === '/novels/') return 'novels'
  if (pathname === '/skills' || pathname === '/skills/') return 'skills'
  if (pathname === '/prompts' || pathname === '/prompts/') return 'prompts'
  if (/^\/prompts\/[^/]+\/?$/.test(pathname)) return 'prompt-detail'
  if (
    pathname === '/canvas'
    || pathname === '/canvas/'
  ) {
    return 'canvas-hub'
  }
  return null
}

export function PortalRouter({ route }: { route: PortalPageRoute }): JSX.Element {
  return (
    <div className={`tc-portal-shell tc-portal-shell--${route}`}>
      {!['home', 'canvas-hub', 'styles', 'prompts', 'novels'].includes(route) && <PortalAtmosphere />}
      <div className="tc-portal-route">
        <React.Suspense fallback={<CanvasLoadingScreen fixed />}>
          {route === 'home' ? <MingHomePage /> : null}
          {route === 'canvas-hub' ? <CanvasHubPageLazy /> : null}
          {route === 'styles' ? <StyleLibraryPageLazy /> : null}
          {route === 'novels' && (NOVEL_STUDIO_PAUSED ? (
            <PortalWorkspaceShell active="novels">
              <section aria-labelledby="novel-studio-paused-title">
                <h1 id="novel-studio-paused-title" className="ming-home-section-title">小说创作室</h1>
                <p className="ming-home-empty">{NOVEL_STUDIO_PAUSED_MESSAGE}</p>
              </section>
            </PortalWorkspaceShell>
          ) : <NovelStudioPageLazy />)}
          {route === 'skills' ? <SkillPortalPageLazy /> : null}
          {route === 'prompts' ? <PromptLibraryPageLazy /> : null}
          {route === 'prompt-detail' ? <PromptDetailPageLazy /> : null}
        </React.Suspense>
      </div>
    </div>
  )
}
