import { confirmStudioDelete } from './confirmStudioDelete'
import React from 'react'
import { Popover } from '@mantine/core'
import {
  IconCheck,
  IconChevronDown,
  IconPencil,
  IconPlus,
  IconTrash,
} from '@tabler/icons-react'
import type { ProjectDto } from '../api/server'
import type { StudioEpisodeItem } from './useStudioProjectScope'

type StudioProjectEpisodeBreadcrumbProps = {
  editTitle?: string
  onOpenPicker?: () => void
  projects: ProjectDto[]
  selectedProject: ProjectDto | null
  loadingProjects: boolean
  episodes: StudioEpisodeItem[]
  selectedEpisode: StudioEpisodeItem | null
  loadingEpisode: boolean
  onSelectProject: (projectId: string) => void
  onOpenNewProject: () => void
  onRequestDeleteProject: (target: { id: string; name: string }) => void
  onSelectEpisode: (episode: StudioEpisodeItem) => void
  onCreateEpisode: () => void
  onRenameEpisode: (episode: StudioEpisodeItem, nextTitle: string) => Promise<void>
  onDeleteEpisode: (episode: StudioEpisodeItem) => Promise<void>
}

export function StudioProjectEpisodeBreadcrumb({
  editTitle,
  onOpenPicker,
  projects,
  selectedProject,
  loadingProjects,
  episodes,
  selectedEpisode,
  loadingEpisode,
  onSelectProject,
  onOpenNewProject,
  onRequestDeleteProject,
  onSelectEpisode,
  onCreateEpisode,
  onRenameEpisode,
  onDeleteEpisode,
}: StudioProjectEpisodeBreadcrumbProps): JSX.Element {
  const [opened, setOpened] = React.useState(false)
  const [projectSearch, setProjectSearch] = React.useState('')
  const [editingKey, setEditingKey] = React.useState<string | null>(null)
  const [editingTitle, setEditingTitle] = React.useState('')
  const [savingRename, setSavingRename] = React.useState(false)

  const filteredProjects = React.useMemo(() => {
    const q = projectSearch.trim().toLowerCase()
    if (!q) return projects
    return projects.filter((p) => p.name.toLowerCase().includes(q))
  }, [projects, projectSearch])

  const beginRename = (ep: StudioEpisodeItem) => {
    setEditingKey(ep.key)
    setEditingTitle(ep.title)
  }

  const commitRename = async (ep: StudioEpisodeItem) => {
    if (savingRename) return
    const trimmed = editingTitle.trim()
    setEditingKey(null)
    if (!trimmed || trimmed === ep.title) return
    setSavingRename(true)
    try {
      await onRenameEpisode(ep, trimmed)
    } finally {
      setSavingRename(false)
    }
  }

  const projectLabel =
    selectedProject?.name ?? (loadingProjects ? '读取项目中…' : '选择或新建项目')
  const episodeLabel =
    selectedEpisode?.title ?? (loadingEpisode ? '读取剧集…' : '第 01 集')

  return (
    <Popover
      opened={opened}
      onChange={(next) => {
        setOpened(next)
        if (!next) {
          setProjectSearch('')
          setEditingKey(null)
        }
      }}
      position="bottom-start"
      shadow="md"
      width={520}
      withinPortal
    >
      <Popover.Target>
        <button
          type="button"
          className="jls-breadcrumb-btn"
          data-open={opened}
          disabled={loadingProjects}
          onClick={() => {
            // Enter the project workspace before opening a popover over the native editor.
            if (!opened) onOpenPicker?.()
            setOpened((v) => !v)
          }}
          title={editTitle ? `${editTitle} · 返回工作台切换项目与剧集` : `切换项目与剧集：${projectLabel} / ${episodeLabel}`}
        >
          {editTitle && editTitle !== `${projectLabel} / ${episodeLabel}` ? (
            <span className="jls-truncate">{editTitle}</span>
          ) : (
            <>
              <span className="jls-truncate">{projectLabel}</span>
              {selectedProject && (
                <>
                  <span className="jls-breadcrumb-sep" aria-hidden="true">/</span>
                  <span className="jls-breadcrumb-ep">{episodeLabel}</span>
                </>
              )}
            </>
          )}
          <IconChevronDown size={14} stroke={1.8} className="jls-muted" style={{ flexShrink: 0 }} />
        </button>
      </Popover.Target>

      <Popover.Dropdown p={10}>
        <div className="jls-crumb-popover">
          {/* 左列：项目切换与新建 */}
          <div className="jls-crumb-col">
            <div className="jls-crumb-col-header">
              <span>项目 ({projects.length})</span>
              <button
                type="button"
                className="jls-link-btn jls-text-xs"
                onClick={() => {
                  setOpened(false)
                  onOpenNewProject()
                }}
              >
                <IconPlus size={12} />
                <span>新建项目</span>
              </button>
            </div>

            {projects.length > 5 && (
              <input
                className="jls-input"
                value={projectSearch}
                onChange={(e) => setProjectSearch(e.currentTarget.value)}
                placeholder="搜索项目名称…"
                style={{ height: 28, padding: '0 8px' }}
              />
            )}

            <div className="jls-scroll jls-crumb-list">
              {filteredProjects.map((project) => {
                const active = project.id === selectedProject?.id
                return (
                  <div key={project.id} className="jls-crumb-row">
                    <button
                      type="button"
                      className="jls-pop-item"
                      data-active={active}
                      style={{ flex: 1, minWidth: 0 }}
                      onClick={() => {
                        onSelectProject(project.id)
                        setProjectSearch('')
                      }}
                    >
                      <span className="jls-truncate">{project.name}</span>
                      {active && <IconCheck size={14} style={{ color: 'var(--jls-accent)', flexShrink: 0 }} />}
                    </button>
                    <button
                      type="button"
                      className="jls-crumb-icon-act"
                      data-danger="true"
                      title={`删除项目「${project.name}」`}
                      aria-label={`删除项目 ${project.name}`}
                      onClick={(e) => {
                        e.stopPropagation()
                        setOpened(false)
                        onRequestDeleteProject({ id: project.id, name: project.name })
                      }}
                    >
                      <IconTrash size={13} />
                    </button>
                  </div>
                )
              })}
              {filteredProjects.length === 0 && (
                <div className="jls-text-sm jls-muted" style={{ padding: 10 }}>
                  暂无匹配项目
                </div>
              )}
            </div>
          </div>

          {/* 右列：当前项目的剧集切换、重命名与新建 */}
          <div className="jls-crumb-col">
            <div className="jls-crumb-col-header">
              <span>剧集 ({episodes.length})</span>
              <button
                type="button"
                className="jls-link-btn jls-text-xs"
                disabled={!selectedProject}
                onClick={() => {
                  setOpened(false)
                  onCreateEpisode()
                }}
              >
                <IconPlus size={12} />
                <span>新建一集</span>
              </button>
            </div>

            <div className="jls-scroll jls-crumb-list">
              {episodes.length === 0 ? (
                <div className="jls-text-sm jls-muted" style={{ padding: 10 }}>
                  {loadingEpisode ? '正在加载剧集…' : '暂无剧集，点击上方新建'}
                </div>
              ) : (
                episodes.map((ep) => {
                  const active = ep.key === selectedEpisode?.key
                  const isEditing = editingKey === ep.key
                  return (
                    <div key={ep.key} className="jls-crumb-row">
                      {isEditing ? (
                        <input
                          autoFocus
                          className="jls-input"
                          value={editingTitle}
                          onChange={(e) => setEditingTitle(e.currentTarget.value)}
                          onBlur={() => void commitRename(ep)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.preventDefault()
                              void commitRename(ep)
                            } else if (e.key === 'Escape') {
                              e.preventDefault()
                              setEditingKey(null)
                            }
                          }}
                          style={{ flex: 1, minWidth: 0, height: 28, padding: '0 8px' }}
                        />
                      ) : (
                        <>
                          <button
                            type="button"
                            className="jls-pop-item"
                            data-active={active}
                            style={{ flex: 1, minWidth: 0 }}
                            onClick={() => {
                              onSelectEpisode(ep)
                              setOpened(false)
                            }}
                            onDoubleClick={(e) => {
                              e.stopPropagation()
                              beginRename(ep)
                            }}
                          >
                            <span className="jls-truncate">{ep.title}</span>
                            {active && <IconCheck size={14} style={{ color: 'var(--jls-accent)', flexShrink: 0 }} />}
                          </button>
                          <button
                            type="button"
                            className="jls-crumb-icon-act"
                            title="重命名剧集"
                            aria-label={`重命名 ${ep.title}`}
                            onClick={(e) => {
                              e.stopPropagation()
                              beginRename(ep)
                            }}
                          >
                            <IconPencil size={13} />
                          </button>
                          {ep.kind === 'chapter' && (
                            <button
                              type="button"
                              className="jls-crumb-icon-act"
                              data-danger="true"
                              title="删除此剧集"
                              aria-label={`删除 ${ep.title}`}
                              onClick={async (e) => {
                                e.stopPropagation()
                                if (await confirmStudioDelete(`确定删除剧集「${ep.title}」吗？该操作不可撤销。`)) {
                                  void onDeleteEpisode(ep)
                                }
                              }}
                            >
                              <IconTrash size={13} />
                            </button>
                          )}
                        </>
                      )}
                    </div>
                  )
                })
              )}
            </div>
          </div>
        </div>
      </Popover.Dropdown>
    </Popover>
  )
}
