import { z } from 'zod'

/** Stable destination shared by browser submissions and future API providers. */
export const VideoCanvasScopeSchema = z.object({ projectId: z.string().min(1), kind: z.enum(['flow', 'chapter']), canvasId: z.string().min(1).max(480) }).strict()
export type VideoCanvasScope = z.infer<typeof VideoCanvasScopeSchema>
export type VideoNodeTarget = VideoCanvasScope & { nodeId: string }
export const DesktopVideoTargetSchema = z.object({ projectId: z.string().min(1), episodeId: z.string().min(1).max(512), shotId: z.string().min(1).max(512) }).strict()
export type DesktopVideoTarget = z.infer<typeof DesktopVideoTargetSchema>
export function desktopCanvasId(scope: Pick<VideoCanvasScope, 'kind' | 'canvasId'>): string {
  return scope.kind === 'chapter' ? `chapter:${scope.canvasId}` : scope.canvasId
}
export function fromDesktopVideoTarget(target: DesktopVideoTarget): VideoNodeTarget {
  const chapter = target.episodeId.startsWith('chapter:')
  return { ...VideoCanvasScopeSchema.parse({ projectId: target.projectId, kind: chapter ? 'chapter' : 'flow', canvasId: chapter ? target.episodeId.slice(8) : target.episodeId }), nodeId: target.shotId }
}
export function toDesktopVideoTarget(target: VideoNodeTarget): DesktopVideoTarget {
  return { projectId: target.projectId, episodeId: desktopCanvasId(target), shotId: target.nodeId }
}

/** H3 is a reserved API port. No implementation or executable model is registered. */
export type ApiVideoRequest = { requestId: string; target: VideoNodeTarget; model: string; prompt: string; duration: number; ratio: string; references: { url: string; usage: string }[] }
export type ApiVideoReceipt = { provider: 'h3'; taskId: string; requestId: string; target: VideoNodeTarget; status: 'queued' | 'running' | 'success' | 'error'; videoUrl?: string; error?: string }
export interface ApiVideoProvider {
  readonly provider: 'h3'
  submit(request: ApiVideoRequest): Promise<ApiVideoReceipt>
  query(receipt: ApiVideoReceipt): Promise<ApiVideoReceipt>
  cancel(receipt: ApiVideoReceipt): Promise<ApiVideoReceipt>
}
