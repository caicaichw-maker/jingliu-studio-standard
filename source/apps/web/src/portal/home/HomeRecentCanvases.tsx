import React from 'react'
import { IconArrowUpRight, IconLayoutGrid, IconSearch } from '@tabler/icons-react'
import type { ProjectLibrary } from '../useProjectLibrary'
import { isVisibleInMyCanvases } from '../projectVisibility'
import { buildProjectEntryUrl } from '../../projects/projectEpisodeEntry'
import { ProjectOpenActions } from '../ProjectOpenActions'
import { spaNavigate } from '../../utils/spaNavigate'
import { ManagedImage } from '../../domain/resource-runtime/components/ManagedImage'

/** Adapted from TapCanvas NeoTvProjectShelf; only local canvas navigation is exposed. */
export function HomeRecentCanvases({ library }: { library: ProjectLibrary }): JSX.Element {
  const [query, setQuery] = React.useState('')
  const projects = library.projects.filter(project => isVisibleInMyCanvases(project) && project.name.toLocaleLowerCase('zh-CN').includes(query.trim().toLocaleLowerCase('zh-CN')))
  return <section className="ming-home-recent" aria-label="最近项目">
    <header className="ming-home-section-heading"><h2 className="ming-home-section-title">最近项目</h2><label className="ming-home-search"><IconSearch className="ming-home-icon" size={15} /><input className="ming-home-search__input" aria-label="搜索最近项目" placeholder="搜索项目" value={query} onChange={event => setQuery(event.currentTarget.value)} /></label><a className="ming-home-text-button" href="/canvas" onClick={event => { if (!event.ctrlKey && !event.metaKey && !event.shiftKey) { event.preventDefault(); spaNavigate('/canvas') } }}>查看全部<IconArrowUpRight className="ming-home-icon" size={14} /></a></header>
    {library.error && <div className="ming-home-inline-error" role="alert"><span className="ming-home-error-text">{library.error}</span><button className="ming-home-text-button" type="button" onClick={library.reload}>重试</button></div>}
    {library.loading ? <p className="ming-home-empty" role="status">正在读取项目…</p> : <div className="ming-home-recent__grid">{projects.slice(0, 4).map(project => {
      const cover = library.projectCovers[project.id] || project.templateCoverUrl
      return <article className="ming-home-project ming-home-project--with-actions" key={project.id}><a className="ming-home-project__link" href={buildProjectEntryUrl(project.id)}>
        <span className="ming-home-project__cover">{cover ? <ManagedImage className="ming-home-project__image" src={cover} alt="" priority="visible" /> : <IconLayoutGrid className="ming-home-project__placeholder" size={21} />}</span><span className="ming-home-project__body"><strong className="ming-home-project__name">{project.name}</strong><time className="ming-home-project__date" dateTime={project.updatedAt}>{new Date(project.updatedAt).toLocaleDateString('zh-CN')}</time></span>
      </a><ProjectOpenActions projectId={project.id} name={project.name}/></article>
    })}{projects.length === 0 && !library.error && <p className="ming-home-empty">{query.trim() ? '没有找到匹配的项目' : '还没有项目，点击上方开始创作。'}</p>}</div>}
  </section>
}
