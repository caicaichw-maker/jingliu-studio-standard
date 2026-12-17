import React from 'react'
import { fetchHomepageDecoration, EMPTY_HOMEPAGE_DECORATION, type HomepageDecoration } from '../api/server'
import { useProjectLibrary } from './useProjectLibrary'
export type UserShortFilmDto = {
  id: string
  name: string
  projectId: string | null
  projectName: string | null
  videoUrl: string
  thumbnailUrl: string | null
  createdAt: string
}

export function useNeoTvData(authToken: string | null) {
  const projectLibrary = useProjectLibrary(authToken, 18)
  const [decoration, setDecoration] = React.useState<HomepageDecoration>(EMPTY_HOMEPAGE_DECORATION)
  const [decorationLoading, setDecorationLoading] = React.useState(true)
  const [decorationError, setDecorationError] = React.useState('')
  React.useEffect(() => {
    let active = true
    void fetchHomepageDecoration().then(value => {
      if (active) setDecoration(value)
    }).catch((error: unknown) => {
      if (active) setDecorationError(error instanceof Error ? error.message : '首页配置加载失败')
    }).finally(() => { if (active) setDecorationLoading(false) })
    return () => { active = false }
  }, [])
  return {
    projects: projectLibrary.projects, projectCovers: projectLibrary.projectCovers,
    projectsLoading: projectLibrary.loading, projectsError: projectLibrary.error,
    decoration, decorationLoading, decorationError,
    createProject: projectLibrary.createProject, registerProject: projectLibrary.registerProject,
    unregisterProject: projectLibrary.unregisterProject, reloadProjects: projectLibrary.reload,
  }
}
