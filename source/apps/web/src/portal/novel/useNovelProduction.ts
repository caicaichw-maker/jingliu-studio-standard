import { upsertProject, saveProjectFlow, listProjectFlows } from '../../api/server'
import { useNewProjectCreation } from '../../projects/useNewProjectCreation'
import { buildProjectEntryUrl } from '../../projects/projectEpisodeEntry'
import { useActiveTeamId } from '../../ui/team/activeTeam'
import { spaNavigate } from '../../utils/spaNavigate'

export type NovelProductionSnapshot = { title: string; body: string; bookId: string; documentId: string; saved: boolean }
export function useNovelProduction() {
  const teamId = useActiveTeamId()
  return useNewProjectCreation<NovelProductionSnapshot>({
    prepare: async snapshot => { if (!snapshot.body.trim()) throw new Error('当前章节没有正文，请先完成正文再送去制作') },
    create: (_snapshot, name) => upsertProject({ name, teamId }),
    enter: async (project, snapshot, navigation) => {
      if (!snapshot.saved) {
        const nodeId = `novel-source-${snapshot.documentId}`
        const flows = await listProjectFlows(project.id)
        const matches = flows.filter(flow => flow.data.nodes.some(node => node.id === nodeId))
        if (matches.length > 1) throw new Error('发现多份同源正文画布，请先到我的项目核对')
        if (matches.length && !matches[0].data.nodes.some(node => node.id === nodeId && node.data.content === snapshot.body)) throw new Error('项目中的正文已被修改，停止重复写入')
        if (!matches.length) await saveProjectFlow({ projectId: project.id, name: snapshot.title, edges: [],
          nodes: [{ id: nodeId, type: 'taskNode', position: { x: 0, y: 0 }, data: {
            kind: 'text', label: snapshot.title, content: snapshot.body, prompt: snapshot.body, workbenchSource: true, workbenchEntry: 'novel',
            novelSource: { bookId: snapshot.bookId, documentId: snapshot.documentId },
          } }], viewport: { x: 80, y: 80, zoom: 0.8 },
        })
        snapshot.saved = true
      }
      if (navigation.isCurrent()) spaNavigate(buildProjectEntryUrl(project.id))
    },
  })
}
