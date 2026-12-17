import { z } from 'zod'
import { VideoCanvasScopeSchema } from './video-generation'

export const NovelEpisodeContextSchema = z.object({
  previousCanvas: VideoCanvasScopeSchema.nullable(),
  handoffNote: z.string().max(8000),
}).strict()
export type NovelEpisodeContext = z.infer<typeof NovelEpisodeContextSchema>

export function buildNovelEpisodeCanvas(chapterId: string, context: NovelEpisodeContext) {
  return {
    nodes: [{
      id: `episode-context-${chapterId}`,
      type: 'taskNode',
      position: { x: 0, y: 0 },
      data: {
        kind: 'text',
        label: '跨集承接设置',
        content: context.handoffNote || (context.previousCanvas
          ? '编写本集时读取上一集已确认剧本，并带入已有制作画风。'
          : '本集独立创作，可从项目素材库引用已有资产。'),
        readOnly: true,
        novelEpisodeContext: context,
      },
    }],
    edges: [],
  }
}
