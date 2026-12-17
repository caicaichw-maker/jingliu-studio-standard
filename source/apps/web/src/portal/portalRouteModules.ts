import { NOVEL_STUDIO_PAUSED } from './novelStudioAvailability'

export const loadNeoTvPage = () => import('./NeoTvPage')
export const loadCanvasHubPage = () => import('./CanvasHubPage')
export const loadStyleLibraryPage = () => import('./StyleLibraryPage')
export const loadNovelStudioPage = () => import('./NovelStudioPage')
export const loadSkillPortalPage = () => import('./SkillPortalPage')
export const loadPromptLibraryPage = () => import('./PromptLibraryPage')
export const loadPromptDetailPage = () => import('./PromptDetailPage')

export type PortalModuleRoute = 'home' | 'prompts' | 'projects' | 'skills' | 'styles' | 'novels'

export function preloadPortalRoute(route: PortalModuleRoute): Promise<unknown> {
  if (route === 'home') return loadNeoTvPage()
  if (route === 'prompts') return loadPromptLibraryPage()
  if (route === 'styles') return loadStyleLibraryPage()
  if (route === 'novels') return NOVEL_STUDIO_PAUSED ? Promise.resolve() : loadNovelStudioPage()
  if (route === 'skills') return loadSkillPortalPage()
  return loadCanvasHubPage()
}

