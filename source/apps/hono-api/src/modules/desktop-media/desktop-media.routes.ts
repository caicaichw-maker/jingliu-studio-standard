import { Hono } from 'hono'
import { z } from 'zod'
import path from 'node:path'
import type { AppEnv } from '../../types'
import { authMiddleware } from '../../middleware/auth'
import { readMediaSettings, saveMediaSettings } from './media-settings'
import { loadNovelGraph } from '../creative-guide/novel-authoring.graph'
import { completedVideoUrl, orderJianyingClips } from '../../../../../packages/schemas/jianying-selection'
import { getCreativeGuide } from '../creative-guide/creative-guide.service'
import { findLocalAssetFile, resolveLocalAssetStorageConfig } from '../asset/local-asset-storage'
import { exportDraft } from '../../../../../packages/local-media/jianying-export.cjs'
import { AppError, honoErrorHandler } from '../../middleware/error'
import { LOCAL_OWNER_ID } from '../auth/local-identity'

export const desktopMediaRouter = new Hono<AppEnv>()
desktopMediaRouter.onError((error, c) => {
  if (error instanceof AppError) return honoErrorHandler(error, c)
  console.error('[desktop-media] operation_failed', { path: c.req.path, error: error.message })
  return c.json({ message: error instanceof z.ZodError ? '本机媒体操作参数无效' : error.message.slice(0, 1500), code: 'desktop_media_operation_failed' }, 400)
})
desktopMediaRouter.use('*', authMiddleware)
desktopMediaRouter.use('*', async (c, next) => {
  if (c.get('userId') !== LOCAL_OWNER_ID) throw new AppError('本机目录操作仅限本地工作区用户', { status: 403, code: 'desktop_media_local_owner_required' })
  await next()
})
desktopMediaRouter.get('/settings', c => c.json(readMediaSettings()))
desktopMediaRouter.post('/settings', async c => {
  const input = z.object({ mediaDirectory: z.string().min(1).max(4096), draftDirectory: z.string().max(4096) }).parse(await c.req.json())
  return c.json(saveMediaSettings(input))
})
desktopMediaRouter.post('/resolve-local', async c => {
  const input = z.object({ url: z.string().min(1).max(4096) }).parse(await c.req.json())
  const storage = resolveLocalAssetStorageConfig()
  if (!storage) throw new Error('本机媒体存储未配置')
  let pathname = input.url.trim()
  if (/^https?:\/\//i.test(pathname)) {
    const parsed = new URL(pathname)
    if (!['localhost', '127.0.0.1'].includes(parsed.hostname)) {
      throw new Error('该素材目前为云端外链，尚未保存到本机目录')
    }
    pathname = parsed.pathname
  }
  if (!pathname.startsWith('/assets/local/')) {
    throw new Error('该素材不是本机素材库文件')
  }
  const key = decodeURIComponent(pathname.slice('/assets/local/'.length))
  const filePath = await findLocalAssetFile(storage, key)
  return c.json({ path: filePath })
})
const clipSchema = z.object({ id: z.string().min(1), url: z.string().url() })
const timelineClipSchema = clipSchema.extend({
  instanceId: z.string().min(1).max(100),
  startUs: z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER),
  durationUs: z.number().int().positive().max(Number.MAX_SAFE_INTEGER),
})
let exporting = false
desktopMediaRouter.post('/jianying', async c => {
  const input = z.object({ projectId: z.string().min(1), flowId: z.string().min(1), chapterId: z.string().optional(), clips: z.array(clipSchema).max(300), timeline: z.array(timelineClipSchema).min(1).max(300).optional() }).parse(await c.req.json())
  if (input.timeline ? input.clips.length > 0 : !input.clips.length) throw new Error('请选择一条有效的时间线或视频选区')
  if (input.timeline && new Set(input.timeline.map(clip => clip.instanceId)).size !== input.timeline.length) throw new Error('时间线片段标识重复')
  if (new Set(input.clips.map(clip => clip.id)).size !== input.clips.length) throw new Error('视频选择重复，请重新选择')
  if (exporting) throw new Error('已有剪映草稿正在导入，请稍后重试')
  exporting = true
  try {
    const { graph, row } = await loadNovelGraph(c, c.get('userId') || '', input)
    const guide = input.timeline ? null : await getCreativeGuide(c, c.get('userId') || '', input)
    const selectedClips = input.timeline ?? orderJianyingClips(input.clips, guide?.stages.flatMap(stage => stage.nodeIds) || [])
    const settings = readMediaSettings(), storage = resolveLocalAssetStorageConfig()
    if (!settings.draftDirectory) throw new Error('请先在设置中选择剪映草稿目录')
    if (!storage) throw new Error('本机媒体存储未配置')
    const clips: Array<{ path: string; name: string; startUs?: number; durationUs?: number }> = []
    for (const [index, selected] of selectedClips.entries()) {
      const node = graph.nodes.find(node => node.id === selected.id)
      if (!node || completedVideoUrl(node) !== selected.url) throw new Error(`片段 ${index + 1}（${node?.data.label || selected.id}）的视频版本或状态已变化`)
      const url = new URL(selected.url)
      if (!['localhost','127.0.0.1'].includes(url.hostname) || !url.pathname.startsWith('/assets/local/')) throw new Error(`片段 ${index + 1}（${node.data.label || selected.id}）需要先导入本机素材库`)
      const name = typeof node.data.label === 'string' ? node.data.label : node.id
      const cut = input.timeline?.[index]
      try {
        const file = await findLocalAssetFile(storage, decodeURIComponent(url.pathname.slice('/assets/local/'.length)))
        clips.push({ path: file, name, ...(cut && { startUs: cut.startUs, durationUs: cut.durationUs }) })
      } catch (error) {
        throw new Error(`片段 ${index + 1}（${name}）素材不可用：${error instanceof Error ? error.message : String(error)}`)
      }
    }
    const result = await exportDraft({ root: settings.draftDirectory, name: row.name || 'miimTV', clips,
      toolsDirectory: process.env.MING_MEDIA_TOOLS_DIR || path.resolve('runtime/tools'),
      provenance: { projectId: input.projectId, flowId: input.flowId, nodeIds: selectedClips.map(clip => clip.id), ...(input.timeline && { timeline: input.timeline }) } })
    return c.json(result)
  } finally { exporting = false }
})
