import React from 'react'
import { Badge, Button, Text, TextInput, UnstyledButton } from '@mantine/core'
import { IconArrowRight, IconSearch } from '@tabler/icons-react'
import { filterProjectChapterCatalog, type ProjectChapterCatalogEntry } from '../ui/chapter/projectChapterCatalogModel'
import type { ProjectEpisodeTarget } from './projectEpisodeEntry'
import './projectEpisodeList.css'

export function ProjectEpisodeList({ entries, recent, onOpen }: {
  entries: ProjectChapterCatalogEntry[]
  recent?: ProjectEpisodeTarget
  onOpen: (entry?: ProjectChapterCatalogEntry) => void
}): JSX.Element {
  const [query, setQuery] = React.useState('')
  const filtered = filterProjectChapterCatalog(entries, query)
  if (!entries.length) return <>
    <Text size="sm" c="dimmed">这个项目还没有保存的制作集。</Text>
    <Button mt="md" onClick={() => onOpen()}>打开项目画布</Button>
  </>
  return <>
    <TextInput aria-label="搜索集号或标题" placeholder="搜索集号或标题" leftSection={<IconSearch size={16}/>} data-autofocus value={query} onChange={event => setQuery(event.currentTarget.value)}/>
    <Text size="xs" c="dimmed" mt="xs">共 {entries.length} 集</Text>
    <div className="project-episode-list" aria-label="制作集列表">
      {filtered.map(entry => <UnstyledButton className="project-episode-list__row" key={entry.key} onClick={() => onOpen(entry)}>
        <span className="project-episode-list__number">第{entry.number}集</span>
        <span className="project-episode-list__title" title={entry.title}>{entry.title}</span>
        {entry.key === `${recent?.kind}:${recent?.id}` && <Badge variant="light" size="sm">上次打开</Badge>}
        <IconArrowRight className="project-episode-list__arrow" size={16} aria-hidden="true"/>
      </UnstyledButton>)}
      {!filtered.length && <Text size="sm" c="dimmed" py="md">没有找到匹配的集。</Text>}
    </div>
  </>
}
