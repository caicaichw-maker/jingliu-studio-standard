import { useRecentProjectEpisode } from '../../projects/useRecentProjectEpisode'
import React, { useMemo, useRef, useState } from 'react'
import { ActionIcon, Tooltip, UnstyledButton } from '@mantine/core'
import { IconAlertCircle } from '@tabler/icons-react'
import { listProjectChapters, listProjectFlows } from '../../api/server'
import { CHAPTER_META_UPDATED_EVENT, readChapterMetaUpdate } from '../../projects/chapterMetaEvents'
import { TapCanvasMark } from '../brand/TapCanvasMark'
import { useScopedProjectResource } from '../useScopedProjectResource'
import { buildProjectChapterCatalog, formatProjectEpisodeLabel } from './projectChapterCatalogModel'
import { openProjectChapterCatalogEntry, returnToCanvasProjectList } from './projectChapterNavigation'
import './canvasEpisodeHeader.css'

type Props = { projectId: string | null; flowId?: string | null; chapterId?: string; singleTitle?: React.ReactNode }

/** Project-owned first episode and chapter-owned episodes share one header. */
export function CanvasEpisodeHeader({ projectId, flowId, chapterId, singleTitle }: Props): JSX.Element {
  useRecentProjectEpisode(projectId, flowId, chapterId)
  const flows = useScopedProjectResource({ enabled: Boolean(projectId), projectId, load: listProjectFlows, invalidResponseMessage: '制作续集画布响应结构无效' })
  const chapters = useScopedProjectResource({ enabled: Boolean(projectId), projectId, load: listProjectChapters, invalidResponseMessage: '制作续集响应结构无效' })
  const entries = useMemo(() => projectId ? buildProjectChapterCatalog(projectId, flows.items, chapters.items) : [], [projectId, flows.items, chapters.items])
  const [busy, setBusy] = useState(false), [navigationError, setNavigationError] = useState('')
  const lock = useRef(false)
  const ready = !projectId || flows.status === 'ready' && chapters.status === 'ready'
  const error = navigationError || flows.error || chapters.error
  const selectedKey = chapterId ? `chapter:${chapterId}` : flowId ? `flow:${flowId}` : ''
  const selected = entries.find(entry => entry.key === selectedKey)
  const reload = React.useCallback(async () => { await Promise.all([flows.reload(), chapters.reload()]) }, [flows.reload, chapters.reload])
  React.useEffect(() => {
    const refresh = (event: Event) => {
      if (readChapterMetaUpdate(event)) void reload().catch((failure: unknown) => setNavigationError(failure instanceof Error ? failure.message : String(failure)))
    }
    window.addEventListener(CHAPTER_META_UPDATED_EVENT, refresh)
    return () => window.removeEventListener(CHAPTER_META_UPDATED_EVENT, refresh)
  }, [reload])
  const navigate = async (key?: string) => {
    if (lock.current) return
    lock.current = true; setBusy(true); setNavigationError('')
    try {
      if (key === undefined) await returnToCanvasProjectList(projectId)
      else {
        const entry = entries.find(item => item.key === key)
        if (!entry) throw new Error('目标制作续集已变化，请刷新列表后重试')
        await openProjectChapterCatalogEntry(entry)
      }
    } catch (failure: unknown) { setNavigationError(failure instanceof Error ? failure.message : String(failure)) }
    finally { lock.current = false; setBusy(false) }
  }
  return <div className="canvas-episode-header" aria-busy={busy}>
    <Tooltip label="返回我的项目" position="bottom" withArrow>
      <UnstyledButton className="app-home-logo canvas-episode-header__back" aria-label="返回我的项目" disabled={busy} onClick={() => { void navigate() }}>
        <TapCanvasMark className="app-home-logo-img" alt="miimTV" size={28}/>
      </UnstyledButton>
    </Tooltip>
    {projectId && entries.length > 1 ? <select className="canvas-episode-header__select" aria-label="选择制作续集" title={selected ? formatProjectEpisodeLabel(selected) : undefined} value={selectedKey} disabled={busy || !ready} onChange={event => { void navigate(event.currentTarget.value) }}>
      {!selected && <option value={selectedKey} disabled>{ready ? '当前制作续集不在列表中' : '正在读取制作续集…'}</option>}
      {entries.map(entry => <option key={entry.key} value={entry.key}>{formatProjectEpisodeLabel(entry)}</option>)}
    </select> : singleTitle || <span className="canvas-episode-header__title">{selected ? formatProjectEpisodeLabel(selected) : '正在读取制作续集…'}</span>}
    {error && <Tooltip label={error} multiline maw={320} withArrow><ActionIcon className="canvas-episode-header__error" variant="subtle" color="red" aria-label="制作续集加载或切换失败，点击重试" onClick={() => { setNavigationError(''); void reload().catch((failure: unknown) => setNavigationError(failure instanceof Error ? failure.message : String(failure))) }}><IconAlertCircle size={17}/></ActionIcon></Tooltip>}
  </div>
}
