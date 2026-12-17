import React, { useMemo, useRef, useState } from 'react'
import { ActionIcon, Button, Menu, TextInput } from '@mantine/core'
import { IconArrowRight, IconDots, IconFileText, IconFolderOpen, IconPencil, IconRefresh, IconSearch } from '@tabler/icons-react'
import { listProjectFlows, type ChapterDto, type FlowDto } from '../../api/server'
import { useUIStore } from '../uiStore'
import { useScopedProjectResource } from '../useScopedProjectResource'
import { StatePanel } from '../StatePanel'
import { buildProjectChapterCatalog, filterProjectChapterCatalog, formatProjectEpisodeLabel, type ProjectChapterCatalogEntry } from './projectChapterCatalogModel'
import { openProjectChapterCatalogEntry } from './projectChapterNavigation'
import './projectChapterCatalog.css'

type Props = { projectId: string; chapters: ChapterDto[]; loading: boolean; error: string | null; onRefresh: () => Promise<unknown>; onEdit: (chapter: ChapterDto) => void; onLoad: (chapter: ChapterDto) => void; loadingChapterId: string | null; compact?: boolean }

export function ProjectChapterCatalog({ projectId, chapters, loading, error, onRefresh, onEdit, onLoad, loadingChapterId, compact = false }: Props): JSX.Element | null {
  const flows = useScopedProjectResource<FlowDto>({ enabled: true, projectId, load: listProjectFlows, invalidResponseMessage: '制作续集响应结构无效' })
  const currentChapter = useUIStore(state => state.currentChapter)
  const currentFlowId = useUIStore(state => state.currentFlow.id)
  const readOnly = useUIStore(state => state.viewOnly)
  const [query, setQuery] = useState(''), [navigationError, setNavigationError] = useState(''), [opening, setOpening] = useState(false)
  const lock = useRef(false)
  const entries = useMemo(() => buildProjectChapterCatalog(projectId, flows.items, chapters), [projectId, flows.items, chapters])
  const filtered = useMemo(() => filterProjectChapterCatalog(entries, query), [entries, query])
  const open = async (entry: ProjectChapterCatalogEntry) => {
    if (lock.current) return
    lock.current = true; setOpening(true); setNavigationError('')
    try { await openProjectChapterCatalogEntry(entry) }
    catch (failure: unknown) { setNavigationError(failure instanceof Error ? failure.message : String(failure)) }
    finally { lock.current = false; setOpening(false) }
  }
  const retry = () => { setNavigationError(''); void Promise.all([flows.reload(), onRefresh()]).catch((failure: unknown) => setNavigationError(failure instanceof Error ? failure.message : String(failure))) }
  const failure = error || flows.error
  if (failure) return <StatePanel tone="error" title="制作续集加载失败" description={failure} actions={<Button size="compact-xs" variant="subtle" leftSection={<IconRefresh size={14}/>} onClick={retry}>重新加载</Button>}/>
  if (loading || flows.status !== 'ready') return <StatePanel tone="loading" title="正在读取制作续集…"/>
  if (!entries.length) return null
  return <section className="project-chapter-catalog" data-compact={compact} aria-label="项目制作续集">
    <TextInput className="asset-manager-drawer__search" size="xs" leftSection={<IconSearch size={12}/>} placeholder="搜索制作续集" aria-label="搜索制作续集" value={query} onChange={event => setQuery(event.currentTarget.value)}/>
    {navigationError && <p className="project-chapter-catalog__error" role="alert">{navigationError}</p>}
    <div className="project-chapter-catalog__list">
      {filtered.map(entry => {
        const active = currentChapter?.chapterId ? entry.kind === 'chapter' && entry.chapter.id === currentChapter.chapterId : entry.kind === 'flow' && entry.flow.id === currentFlowId
        return <div className="project-chapter-catalog__row" key={entry.key} data-active={active || undefined}>
          <button className="project-chapter-catalog__open" type="button" disabled={opening} aria-current={active ? 'page' : undefined} onClick={() => { void open(entry) }} title={formatProjectEpisodeLabel(entry)}>
            <IconFileText size={15} stroke={1.6}/><span>{formatProjectEpisodeLabel(entry)}</span>
          </button>
          {entry.kind === 'chapter' && <Menu shadow="md" position="bottom-end" withinPortal zIndex={500}>
            <Menu.Target><ActionIcon className="project-chapter-catalog__menu" size="sm" variant="subtle" color="gray" aria-label={`${entry.title}的制作续集操作`} disabled={opening}><IconDots size={16}/></ActionIcon></Menu.Target>
            <Menu.Dropdown>
              <Menu.Item leftSection={<IconArrowRight size={14}/>} onClick={() => { void open(entry) }}>跳转本集</Menu.Item>
              {!entry.chapter.sourceBookId && <Menu.Item leftSection={<IconPencil size={14}/>} disabled={readOnly} onClick={() => onEdit(entry.chapter)}>修改本集名称</Menu.Item>}
              <Menu.Item leftSection={<IconFolderOpen size={14}/>} disabled={Boolean(currentChapter?.chapterId) || loadingChapterId !== null} onClick={() => onLoad(entry.chapter)}>{loadingChapterId === entry.chapter.id ? '载入中…' : '载入本集画布'}</Menu.Item>
            </Menu.Dropdown>
          </Menu>}
        </div>
      })}
      {!filtered.length && <p className="project-chapter-catalog__empty">无匹配制作续集</p>}
    </div>
    <div className="asset-manager-drawer__count">{opening ? '正在保存并切换…' : `共 ${entries.length} 集`}</div>
  </section>
}
