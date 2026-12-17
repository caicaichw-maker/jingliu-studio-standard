import { NeuralHome } from './neural/NeuralHome'
import { NeuralSceneControls } from './neural/NeuralSceneControls'
import { useAuth } from '../auth/store'
import { buildProjectEntryUrl } from '../projects/projectEpisodeEntry'
import { spaNavigate } from '../utils/spaNavigate'
import { useNewProjectCreation } from '../projects/useNewProjectCreation'
import { NewProjectDialog } from '../projects/NewProjectDialog'
import { useProjectLibrary } from './useProjectLibrary'
import { PortalWorkspaceShell } from './PortalWorkspaceShell'
import './MingHomePage.css'

export function MingHomePage(): JSX.Element {
  const token = useAuth(state => state.token)
  const library = useProjectLibrary(token, 6)
  const creation = useNewProjectCreation<undefined>({
    create: (_payload, name) => library.createProject(name),
    enter: async project => { spaNavigate(buildProjectEntryUrl(project.id)) },
  })
  return <PortalWorkspaceShell active="home">
    <NeuralHome busy={creation.pending} onCreate={() => creation.request(undefined)}/>
    {creation.error && !creation.dialogProps && <p className="ming-home-inline-error ming-home-start-error" role="alert">{creation.error}</p>}
    <NeuralSceneControls/>
    {creation.dialogProps && <NewProjectDialog {...creation.dialogProps}/>}
  </PortalWorkspaceShell>
}
