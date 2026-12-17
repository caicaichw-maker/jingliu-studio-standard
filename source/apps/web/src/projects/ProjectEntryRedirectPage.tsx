import React from 'react'
import { AppShell, Button, Modal, Text } from '@mantine/core'
import { listProjectChapters, listProjectFlows } from '../api/server'
import { useAuth } from '../auth/store'
import { useWorkbenchViewStore } from '../canvas/workbench/workbenchViewStore'
import { spaReplace } from '../utils/spaNavigate'
import { CanvasLoadingScreen } from '../ui/CanvasLoadingScreen'
import { StatePanel } from '../ui/StatePanel'
import { buildProjectChapterCatalog, type ProjectChapterCatalogEntry } from '../ui/chapter/projectChapterCatalogModel'
import { readProjectEpisode } from './projectEpisodeEntry'
import { ProjectEpisodeList } from './ProjectEpisodeList'
import { resolveWorkspaceEntry } from './projectWorkspaceEntry'

export default function ProjectEntryRedirectPage({ projectId }: { projectId: string }): JSX.Element {
  const user = useAuth(state => state.user)
  const userId = user ? String(user.sub) : null
  const [retry, setRetry] = React.useState(0)
  const [error, setError] = React.useState('')
  const [missing, setMissing] = React.useState<ProjectChapterCatalogEntry[] | null>(null)

  const enter = React.useCallback((url: string) => {
    useWorkbenchViewStore.getState().setView('canvas')
    spaReplace(url)
  }, [])

  React.useEffect(() => {
    let active = true
    setError('')
    setMissing(null)
    void (async () => {
      if (!userId) throw new Error('当前账号未就绪，请重新登录')
      const [flows, chapters] = await Promise.all([listProjectFlows(projectId), listProjectChapters(projectId)])
      if (!active) return
      const entries = buildProjectChapterCatalog(projectId, flows, chapters)
      const resolved = resolveWorkspaceEntry(projectId, entries, readProjectEpisode(userId, projectId))
      if (resolved) enter(resolved.url)
      else setMissing(entries)
    })().catch((failure: unknown) => { if (active) setError(failure instanceof Error ? failure.message : String(failure)) })
    return () => { active = false }
  }, [projectId, userId, retry, enter])

  if (missing) return <Modal opened centered title="选择制作集" onClose={() => spaReplace('/canvas')}>
    <Text size="sm" c="dimmed" mb="sm">上次打开的制作集已不在列表中。</Text>
    <ProjectEpisodeList entries={missing} onOpen={entry => {
      const resolved = resolveWorkspaceEntry(projectId, entry ? [entry] : [])
      if (resolved) enter(resolved.url)
    }}/>
  </Modal>
  if (!error) return <CanvasLoadingScreen fixed/>
  return <AppShell className="project-entry-redirect" padding="md"><AppShell.Main>
    <StatePanel title="无法打开项目" description={error} tone="error" actions={<>
      <Button size="xs" variant="subtle" onClick={() => setRetry(value => value + 1)}>重试</Button>
      <Button size="xs" variant="default" onClick={() => spaReplace('/canvas')}>返回我的项目</Button>
    </>}/>
  </AppShell.Main></AppShell>
}
