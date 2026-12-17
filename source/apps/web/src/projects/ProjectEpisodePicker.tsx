import React from 'react'
import { Button, Modal } from '@mantine/core'
import { listProjectChapters, listProjectFlows } from '../api/server'
import { useAuth } from '../auth/store'
import { useWorkbenchViewStore } from '../canvas/workbench/workbenchViewStore'
import { buildProjectChapterCatalog, type ProjectChapterCatalogEntry } from '../ui/chapter/projectChapterCatalogModel'
import { StatePanel } from '../ui/StatePanel'
import { spaNavigate } from '../utils/spaNavigate'
import { readProjectEpisode } from './projectEpisodeEntry'
import { resolveWorkspaceEntry } from './projectWorkspaceEntry'
import { ProjectEpisodeList } from './ProjectEpisodeList'

export function ProjectEpisodePicker({ projectId, name, onClose }: { projectId: string; name: string; onClose: () => void }): JSX.Element {
  const user = useAuth(state => state.user)
  const [entries, setEntries] = React.useState<ProjectChapterCatalogEntry[] | null>(null)
  const [error, setError] = React.useState('')
  const [retry, setRetry] = React.useState(0)
  React.useEffect(() => {
    let active = true
    setEntries(null)
    setError('')
    void Promise.all([listProjectFlows(projectId), listProjectChapters(projectId)]).then(([flows, chapters]) => {
      if (active) setEntries(buildProjectChapterCatalog(projectId, flows, chapters))
    }).catch((failure: unknown) => {
      if (active) setError(failure instanceof Error ? failure.message : String(failure))
    })
    return () => { active = false }
  }, [projectId, retry])

  const open = (entry?: ProjectChapterCatalogEntry) => {
    const resolved = resolveWorkspaceEntry(projectId, entry ? [entry] : [])
    if (!resolved) return
    useWorkbenchViewStore.getState().setView('canvas')
    onClose()
    spaNavigate(resolved.url)
  }

  return <Modal opened centered title={`选集 · ${name}`} onClose={onClose} size="md">
    {error ? <StatePanel tone="error" title="选集列表加载失败" description={error} actions={<Button size="xs" variant="subtle" onClick={() => setRetry(value => value + 1)}>重试</Button>}/>
      : entries ? <ProjectEpisodeList entries={entries} recent={user ? readProjectEpisode(String(user.sub), projectId) : undefined} onOpen={open}/>
      : <StatePanel tone="loading" title="正在读取制作集…"/>}
  </Modal>
}
