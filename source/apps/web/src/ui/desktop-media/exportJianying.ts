import { useRFStore } from '../../canvas/store'
import { useUIStore } from '../uiStore'
import { jianyingSelection } from '../../../../../packages/schemas/jianying-selection'
import { desktopMediaApi, type JianyingReceipt } from './desktopMediaApi'
import { toast } from '../toast'
let exporting = false
export async function exportJianying(nodeIds: string[]): Promise<JianyingReceipt> {
  if (exporting) throw new Error('剪映草稿正在导入，请稍后再试')
  const ui = useUIStore.getState(), projectId = ui.currentProject?.id, flowId = ui.currentFlow.id, chapterId = ui.currentChapter?.chapterId
  if (!projectId || !flowId) throw new Error('请先保存当前画布')
  const clips = jianyingSelection(useRFStore.getState().nodes, nodeIds)
  if (!clips.length) throw new Error('请选择至少一个已有视频结果的节点')
  exporting = true
  try {
    const save = (window as Window & { silentSaveProject?: () => Promise<boolean> }).silentSaveProject
    if (!save || !await save()) throw new Error('画布保存未完成，尚未导入剪映')
    const current = useUIStore.getState()
    if (current.currentProject?.id !== projectId || current.currentFlow.id !== flowId || current.currentChapter?.chapterId !== chapterId || JSON.stringify(jianyingSelection(useRFStore.getState().nodes, nodeIds)) !== JSON.stringify(clips)) throw new Error('画布或视频版本已变化，请重新选择')
    return await desktopMediaApi.exportDraft({ projectId, flowId, ...(chapterId ? { chapterId } : {}), clips })
  } finally { exporting = false }
}
export async function importSelectedVideosToJianying(nodeIds: string[]): Promise<void> {
  try { const result = await exportJianying(nodeIds); toast(`已导入剪映草稿，共 ${result.clips} 段视频：${result.path}`, 'success') } catch (error: unknown) { toast(error instanceof Error ? error.message : String(error), 'error') }
}
