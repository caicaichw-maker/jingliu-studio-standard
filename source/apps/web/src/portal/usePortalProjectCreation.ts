import { upsertProject } from '../api/server'
import { useNewProjectCreation } from '../projects/useNewProjectCreation'
import { buildProjectEntryUrl } from '../projects/projectEpisodeEntry'
import { useActiveTeamId } from '../ui/team/activeTeam'
import { spaNavigate } from '../utils/spaNavigate'

/** Library pages use the same explicit-confirmation flow as home and projects. */
export function usePortalProjectCreation() {
  const teamId = useActiveTeamId()
  return useNewProjectCreation<undefined>({
    create: (_payload, name) => upsertProject({ name, teamId }),
    enter: async project => { spaNavigate(buildProjectEntryUrl(project.id)) },
  })
}
