import { desktopMediaApi, type JianyingClip, type JianyingTimelineClip } from '../../../ui/desktop-media/desktopMediaApi'
import { isDoubaoCanvasCurrent } from '../../../ui/doubao/doubaoCanvasScope'
import { persistCodexCanvasBeforeDispatch } from '../../../ui/chat/codex/codexCanvasPersistence'
import { useUIStore } from '../../../ui/uiStore'
import { useRFStore } from '../../store'
import { completedVideoUrl } from '../../../../../../packages/schemas/jianying-selection'
import type { VideoCanvasScope } from '../../../../../../packages/schemas/video-generation'

async function prepareDraftExport(scope: VideoCanvasScope) {
  let settings = await desktopMediaApi.settings()
  if (!settings.draftDirectory) {
    const desktop = window.mingDesktop
    if (!desktop) throw Error('请在桌面客户端设置剪映草稿目录')
    const draftDirectory = await desktop.chooseDirectory({ kind: 'draft', current: '' })
    if (!draftDirectory) return null
    if (!isDoubaoCanvasCurrent(scope)) throw Error('画布已切换，请重新发起导出')
    settings = await desktopMediaApi.settings()
    await desktopMediaApi.saveSettings({ ...settings, draftDirectory })
  }
  if (!isDoubaoCanvasCurrent(scope)) throw Error('画布已切换，请重新发起导出')
  const chapterId = scope.kind === 'chapter' ? scope.canvasId : null
  const flowId = scope.kind === 'flow' ? scope.canvasId : null
  // 导出前强制将当前画布最新主视频版本落盘到后端，防止切换版本或豆包回填后前后端快照不一致
  useUIStore.setState({ isDirty: true })
  await persistCodexCanvasBeforeDispatch({ chapterId, flowId })
  if (!isDoubaoCanvasCurrent(scope)) throw Error('保存期间已切换画布，请重新发起导出')
  return { chapterId, flowId }
}

/** 落盘后以当前已同步节点的权威 completedVideoUrl 对齐导出片段，避免主版本/状态偏差触发服务端拒收 */
function alignClipsWithPersistedNodes(clips: JianyingClip[]): JianyingClip[] {
  const nodes = useRFStore.getState().nodes
  if (!nodes.length) return clips
  const nodeById = new Map(nodes.map((node) => [node.id, node]))
  const aligned: JianyingClip[] = []
  for (const clip of clips) {
    const node = nodeById.get(clip.id)
    if (!node) {
      aligned.push(clip)
      continue
    }
    const authoritativeUrl = completedVideoUrl({
      id: node.id,
      data: (node.data as Record<string, unknown>) ?? {},
      position: node.position,
    })
    if (authoritativeUrl) {
      aligned.push({ id: clip.id, url: authoritativeUrl })
    }
  }
  return aligned
}

/** 落盘后以当前已同步节点的权威 completedVideoUrl 对齐时间线片段，避免重基后 URL 偏差 */
function alignTimelineWithPersistedNodes(timeline: JianyingTimelineClip[]): JianyingTimelineClip[] {
  const nodes = useRFStore.getState().nodes
  if (!nodes.length) return timeline
  const nodeById = new Map(nodes.map((node) => [node.id, node]))
  const aligned: JianyingTimelineClip[] = []
  for (const clip of timeline) {
    const node = nodeById.get(clip.id)
    if (!node) {
      aligned.push(clip)
      continue
    }
    const authoritativeUrl = completedVideoUrl({
      id: node.id,
      data: (node.data as Record<string, unknown>) ?? {},
      position: node.position,
    })
    if (authoritativeUrl) {
      aligned.push({ ...clip, url: authoritativeUrl })
    }
  }
  return aligned
}

export async function exportTimeline(scope: VideoCanvasScope, timeline: JianyingTimelineClip[]) {
  const prepared = await prepareDraftExport(scope)
  if (!prepared) return null
  const syncedTimeline = alignTimelineWithPersistedNodes(timeline)
  if (!syncedTimeline.length) {
    throw Error('当前时间线没有已完成且状态稳定的视频片段可供导出')
  }
  return desktopMediaApi.exportDraft({
    projectId: scope.projectId, flowId: prepared.flowId ?? scope.canvasId,
    ...(prepared.chapterId ? { chapterId: prepared.chapterId } : {}), clips: [], timeline: syncedTimeline,
  })
}

export async function exportCompletedShots(scope: VideoCanvasScope, clips: JianyingClip[]) {
  const prepared = await prepareDraftExport(scope)
  if (!prepared) return null
  const syncedClips = alignClipsWithPersistedNodes(clips)
  if (!syncedClips.length) {
    throw Error('当前没有已完成且状态稳定的视频片段可供导出（请等待正在生成的分镜完成）')
  }
  return desktopMediaApi.exportDraft({
    projectId: scope.projectId, flowId: prepared.flowId ?? scope.canvasId,
    ...(prepared.chapterId ? { chapterId: prepared.chapterId } : {}), clips: syncedClips,
  })
}
