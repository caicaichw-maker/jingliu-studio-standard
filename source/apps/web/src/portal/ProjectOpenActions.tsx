import React from 'react'
import { IconChevronDown } from '@tabler/icons-react'
import { buildProjectEntryUrl } from '../projects/projectEpisodeEntry'
import { ProjectEpisodePicker } from '../projects/ProjectEpisodePicker'
import { spaNavigate } from '../utils/spaNavigate'
import './projectOpenActions.css'

export function ProjectOpenActions({ projectId, name, onOpen }: { projectId: string; name: string; onOpen?: () => void }): JSX.Element {
  const [selecting, setSelecting] = React.useState(false)
  const open = () => onOpen ? onOpen() : spaNavigate(buildProjectEntryUrl(projectId))
  return <div className="project-open-actions">
    <button className="project-open-actions__continue" type="button" aria-label={`继续创作：${name}`} onClick={open}>继续创作</button>
    <button className="project-open-actions__menu" type="button" aria-label={`选集：${name}`} aria-haspopup="dialog" onClick={() => setSelecting(true)}>选集 <IconChevronDown size={13}/></button>
    {selecting && <ProjectEpisodePicker projectId={projectId} name={name} onClose={() => setSelecting(false)}/>}
  </div>
}
