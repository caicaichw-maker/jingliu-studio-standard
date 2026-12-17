import type { Node } from '@xyflow/react'
import { useRFStore } from '../canvas/store'
import { useUIStore } from '../ui/uiStore'
import { preloadModelOptions } from '../config/useModelOptions'
import { uploadCanvasImageBlob } from '../canvas/nodes/shared/uploadCanvasImageBlob'
import { syncImageNodeOnce } from '../runner/remoteRunner'
import { ensureLocalAssetNodeImage, isLocalAssetUrl } from '../ui/doubao/localizeDoubaoReferences'
import { persistCodexCanvasBeforeDispatch } from '../ui/chat/codex/codexCanvasPersistence'
import type { CreativeGuideScope } from '../ui/creative-guide/creativeGuideClient'
import type { ProProjectAsset } from '../../../../packages/schemas/novel-pro'
import type { StudioAssetType } from './studioProjectData'
import { toStudioAssetType } from './studioCrossEpisodeAssets'
import { fetchAssetDownloadBlob } from '../api/server'
import { downloadBlob } from '../utils/download'

async function persistScope(scope: CreativeGuideScope | null): Promise<void> {
  if (!scope) return
  useUIStore.setState({ isDirty: true })
  await persistCodexCanvasBeforeDispatch({
    flowId: scope.chapterId ? null : scope.flowId,
    chapterId: scope.chapterId ?? null,
  }).catch((cause: unknown) => {
    console.error('[studio-asset] 保存资产改动失败：', cause)
  })
}

function makeAssetNodeId(): string {
  const rand = typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID().slice(0, 8)
    : Math.random().toString(36).slice(2, 10)
  return `studio_asset_${Date.now().toString(36)}_${rand}`
}

/** 更新资产节点数据（提示词 / 画幅 / 生图模型 / 主图）并触发持久化 */
export async function patchStudioAssetNode(
  nodeId: string,
  patch: Record<string, unknown>,
  scope: CreativeGuideScope | null,
): Promise<void> {
  useRFStore.setState((state) => ({
    nodes: state.nodes.map((node) =>
      node.id === nodeId
        ? { ...node, data: { ...(node.data as Record<string, unknown>), ...patch } }
        : node,
    ),
  }))
  await persistScope(scope)
}

/** 将某张新图片写入资产节点主图，并追加保留到 imageResults 历史列表 */
export async function applyHostedImageToAssetNode(
  nodeId: string,
  hosted: { url: string; assetId?: string },
  scope: CreativeGuideScope | null,
): Promise<void> {
  useRFStore.setState((state) => ({
    nodes: state.nodes.map((node) => {
      if (node.id !== nodeId) return node
      const data = (node.data as Record<string, unknown>) ?? {}
      const prevResults = Array.isArray(data.imageResults) ? data.imageResults : []
      const existingIndex = prevResults.findIndex((entry) => {
        if (typeof entry === 'string') return entry === hosted.url
        return Boolean(entry && typeof entry === 'object' && (entry as Record<string, unknown>).url === hosted.url)
      })
      const nextResults =
        existingIndex >= 0
          ? prevResults
          : [...prevResults, { url: hosted.url, ...(hosted.assetId ? { assetId: hosted.assetId } : {}) }]
      const primaryIndex = existingIndex >= 0 ? existingIndex : nextResults.length - 1
      return {
        ...node,
        data: {
          ...data,
          imageUrl: hosted.url,
          imageResults: nextResults,
          imagePrimaryIndex: primaryIndex,
          status: 'success',
          lastError: undefined,
        },
      }
    }),
  }))
  await persistScope(scope)
}

/** 在当前剧集里创建一张新的资产卡片节点（用于手动新增资产，或把裁剪/宫格切片/其他分集资产导入本集） */
export async function createStudioAssetNode(
  input: {
    name: string
    type: StudioAssetType
    prompt: string
    ratio?: string
    imageUrl?: string
    assetId?: string
    modelKey?: string
    modelLabel?: string
    reusedSourceId?: string
    reusedCanvasName?: string
  },
  scope: CreativeGuideScope | null,
): Promise<Node> {
  const existing = useRFStore.getState().nodes
  const maxX = existing.reduce((acc, node) => {
    const x = typeof node.position?.x === 'number' ? node.position.x : 0
    return Math.max(acc, x)
  }, 0)
  const id = makeAssetNodeId()
  const imageResults = input.imageUrl
    ? [{ url: input.imageUrl, ...(input.assetId ? { assetId: input.assetId } : {}) }]
    : []

  const node: Node = {
    id,
    type: 'taskNode',
    position: { x: existing.length ? maxX + 340 : 0, y: 0 },
    data: {
      kind: 'image',
      label: input.name.trim() || '新建资产',
      productionCategory: input.type,
      referenceType: input.type,
      prompt: input.prompt.trim(),
      aspect: input.ratio || '9:16',
      ...(input.modelKey ? { imageModel: input.modelKey, model: input.modelKey } : {}),
      ...(input.modelLabel ? { modelLabel: input.modelLabel } : {}),
      ...(input.reusedSourceId ? { productionReusedSourceId: input.reusedSourceId } : {}),
      ...(input.reusedCanvasName ? { productionReusedCanvasName: input.reusedCanvasName } : {}),
      ...(input.imageUrl ? { imageUrl: input.imageUrl, imageResults, imagePrimaryIndex: 0, status: 'success' } : { status: 'idle' }),
    },
  }

  useRFStore.setState((state) => ({
    nodes: [...state.nodes, node],
  }))
  await persistScope(scope)
  return node
}

/** 将同项目已有资产的成品图直接复用到目标资产卡片（不消耗生图，保留原历史图可切回） */
export async function applyReusedProjectAssetToNode(
  nodeId: string,
  source: {
    imageUrl: string
    sourceId?: string
    canvasName?: string
    fromOtherEpisode?: boolean
  },
  scope: CreativeGuideScope | null,
): Promise<void> {
  const url = source.imageUrl.trim()
  if (!url) throw new Error('所选资产没有可用成品图')
  useRFStore.setState((state) => ({
    nodes: state.nodes.map((node) => {
      if (node.id !== nodeId) return node
      const data = (node.data as Record<string, unknown>) ?? {}
      const prevResults = Array.isArray(data.imageResults) ? data.imageResults : []
      const existingIndex = prevResults.findIndex((entry) => {
        if (typeof entry === 'string') return entry === url
        return Boolean(entry && typeof entry === 'object' && (entry as Record<string, unknown>).url === url)
      })
      const nextResults = existingIndex >= 0 ? prevResults : [...prevResults, { url }]
      const primaryIndex = existingIndex >= 0 ? existingIndex : nextResults.length - 1
      return {
        ...node,
        data: {
          ...data,
          imageUrl: url,
          imageResults: nextResults,
          imagePrimaryIndex: primaryIndex,
          status: 'success',
          lastError: undefined,
          ...(source.fromOtherEpisode && source.sourceId
            ? {
                productionReusedSourceId: source.sourceId,
                ...(source.canvasName ? { productionReusedCanvasName: source.canvasName } : {}),
              }
            : {}),
        },
      }
    }),
  }))
  await persistScope(scope)
}

/** 批量将同项目其他分集的已有资产导入到当前分集（跳过已导入的同源资产） */
export async function importProjectAssetsToCurrentEpisode(
  sources: readonly ProProjectAsset[],
  scope: CreativeGuideScope | null,
): Promise<{ imported: number; skipped: number }> {
  if (sources.length === 0) return { imported: 0, skipped: 0 }
  const existingNodes = useRFStore.getState().nodes
  const existingReusedIds = new Set<string>()
  let nextX = existingNodes.reduce((acc, node) => {
    const data = (node.data as Record<string, unknown> | undefined) ?? {}
    if (typeof data.productionReusedSourceId === 'string' && data.productionReusedSourceId) {
      existingReusedIds.add(data.productionReusedSourceId)
    }
    const x = typeof node.position?.x === 'number' ? node.position.x : 0
    return Math.max(acc, x)
  }, -340)

  const createdNodes: Node[] = []
  let skipped = 0
  for (const source of sources) {
    if (!source.imageUrl?.trim() || existingReusedIds.has(source.sourceId)) {
      skipped += 1
      continue
    }
    existingReusedIds.add(source.sourceId)
    nextX += 340
    const type = toStudioAssetType(source.role)
    createdNodes.push({
      id: makeAssetNodeId(),
      type: 'taskNode',
      position: { x: nextX, y: 0 },
      data: {
        kind: 'image',
        label: source.name.trim() || '复用资产',
        productionCategory: type,
        referenceType: type,
        novelAssetRole: source.role,
        prompt: source.prompt?.trim() || '',
        aspect: source.aspect?.trim() || '9:16',
        ...(source.voice ? { voice: source.voice } : {}),
        ...(source.stateVersion ? { stateVersion: source.stateVersion } : {}),
        imageUrl: source.imageUrl,
        imageResults: [{ url: source.imageUrl }],
        imagePrimaryIndex: 0,
        status: 'success',
        productionReusedSourceId: source.sourceId,
        productionReusedCanvasName: source.canvasName,
      },
    })
  }

  if (createdNodes.length > 0) {
    useRFStore.setState((state) => ({
      nodes: [...state.nodes, ...createdNodes],
    }))
    await persistScope(scope)
  }
  return { imported: createdNodes.length, skipped }
}

export const MAX_ASSET_REFERENCE_IMAGES = 3

/** 上传本地图片文件并替换到目标资产卡片（直接定版成品，不消耗生图） */
export async function uploadLocalFileToAsset(
  nodeId: string,
  file: File,
  label: string,
  scope: CreativeGuideScope | null,
): Promise<{ url: string; assetId: string }> {
  if (!file.type.toLowerCase().startsWith('image/')) {
    throw new Error('请选择 PNG / JPG / WebP 图片文件')
  }
  const hosted = await uploadCanvasImageBlob({
    blob: file,
    label,
    filePrefix: 'studio-upload',
    ownerNodeId: nodeId,
    projectId: scope?.projectId,
  })
  await applyHostedImageToAssetNode(nodeId, hosted, scope)
  return hosted
}

/** 读取节点当前已挂载的参考图列表 */
function readNodeReferenceImages(nodeId: string): string[] {
  const node = useRFStore.getState().nodes.find((n) => n.id === nodeId)
  const raw = (node?.data as Record<string, unknown> | undefined)?.referenceImages
  if (!Array.isArray(raw)) return []
  return raw.map((item) => (typeof item === 'string' ? item.trim() : '')).filter(Boolean)
}

/** 给资产卡片追加一张参考图 URL（用于图生图垫图，不会覆盖当前成品图） */
export async function addReferenceUrlToAsset(
  nodeId: string,
  url: string,
  scope: CreativeGuideScope | null,
): Promise<string[]> {
  const trimmed = url.trim()
  if (!trimmed) throw new Error('参考图地址为空')
  const prev = readNodeReferenceImages(nodeId)
  if (prev.includes(trimmed)) return prev
  if (prev.length >= MAX_ASSET_REFERENCE_IMAGES) {
    throw new Error(`单张资产最多挂载 ${MAX_ASSET_REFERENCE_IMAGES} 张参考图，请先移除一张再添加`)
  }
  const next = [...prev, trimmed]
  await patchStudioAssetNode(nodeId, { referenceImages: next }, scope)
  return next
}

/** 上传本地图片作为该资产卡片的生图参考图（垫图，生成时会随提示词一起发给 API 中转） */
export async function uploadLocalReferenceToAsset(
  nodeId: string,
  file: File,
  label: string,
  scope: CreativeGuideScope | null,
): Promise<{ url: string; assetId: string }> {
  if (!file.type.toLowerCase().startsWith('image/')) {
    throw new Error('请选择 PNG / JPG / WebP 图片文件')
  }
  const prev = readNodeReferenceImages(nodeId)
  if (prev.length >= MAX_ASSET_REFERENCE_IMAGES) {
    throw new Error(`单张资产最多挂载 ${MAX_ASSET_REFERENCE_IMAGES} 张参考图，请先移除一张再添加`)
  }
  const hosted = await uploadCanvasImageBlob({
    blob: file,
    label: `${label}-参考图`,
    filePrefix: 'studio-ref',
    ownerNodeId: nodeId,
    projectId: scope?.projectId,
  })
  await addReferenceUrlToAsset(nodeId, hosted.url, scope)
  return hosted
}

/** 从资产卡片移除指定参考图 */
export async function removeReferenceUrlFromAsset(
  nodeId: string,
  url: string,
  scope: CreativeGuideScope | null,
): Promise<string[]> {
  const prev = readNodeReferenceImages(nodeId)
  const next = prev.filter((item) => item !== url)
  await patchStudioAssetNode(nodeId, { referenceImages: next }, scope)
  return next
}

/**
 * 上传或复用参考脸图片到资产参考图列表：
 * - 若传入 replaceUrl 且在原列表中存在，则原地替换该槽位，避免反复换脸占满 3 个参考图名额
 * - 若图片本身已是本机 /assets/local/ 地址，则直接复用免重复上传
 * 返回最终挂载 URL、1-based 图号及最新 referenceImages 列表
 */
export async function applyFaceReferenceToAsset(
  nodeId: string,
  source: { file?: File; existingUrl?: string; label: string },
  scope: CreativeGuideScope | null,
  replaceUrl?: string | null,
): Promise<{ url: string; refIndex: number; referenceImages: string[] }> {
  const prev = readNodeReferenceImages(nodeId)
  const replaceIdx = replaceUrl ? prev.indexOf(replaceUrl) : -1
  if (replaceIdx < 0 && prev.length >= MAX_ASSET_REFERENCE_IMAGES) {
    throw new Error(`单张资产最多挂载 ${MAX_ASSET_REFERENCE_IMAGES} 张参考图，请先移除一张再选脸`)
  }

  let finalUrl = ''
  if (source.existingUrl && isLocalAssetUrl(source.existingUrl)) {
    finalUrl = source.existingUrl.trim()
  } else if (source.file) {
    const hosted = await uploadCanvasImageBlob({
      blob: source.file,
      label: `${source.label}-参考脸`,
      filePrefix: 'studio-face-ref',
      ownerNodeId: nodeId,
      projectId: scope?.projectId,
    })
    finalUrl = hosted.url
  } else if (source.existingUrl) {
    finalUrl = source.existingUrl.trim()
  }
  if (!finalUrl) throw new Error('未能获取到可用的参考脸图片地址')

  let next: string[]
  if (replaceIdx >= 0) {
    next = [...prev]
    next[replaceIdx] = finalUrl
    // 去重保持顺序
    next = Array.from(new Set(next))
  } else if (prev.includes(finalUrl)) {
    next = prev
  } else {
    next = [...prev, finalUrl]
  }
  await patchStudioAssetNode(nodeId, { referenceImages: next }, scope)
  const refIndex = Math.max(1, next.indexOf(finalUrl) + 1)
  return { url: finalUrl, refIndex, referenceImages: next }
}

/** 尝试将指定资产卡片的外链图片永久转存到本机 /assets/local/ 并落盘 */
export async function persistExternalAssetToLocal(
  nodeId: string,
  scope: CreativeGuideScope | null,
): Promise<boolean> {
  const mirrored = await ensureLocalAssetNodeImage(nodeId, scope?.projectId)
  if (mirrored) {
    await persistScope(scope)
  }
  return mirrored
}

/** 触发单张资产图真实生成（复用现有 useRFStore.runNodeById 通道） */
export async function generateStudioAsset(
  nodeId: string,
  scope: CreativeGuideScope | null,
  options?: {
    modelKey?: string
    modelLabel?: string
    ratio?: string
    discardCurrentImageUrl?: string
    onStage?: (id: string, label: string) => void
  },
): Promise<{ localSaved: boolean; warning?: string; canceled?: boolean }> {
  const currentNode = useRFStore.getState().nodes.find((n) => n.id === nodeId)
  const currentData = (currentNode?.data as Record<string, unknown> | undefined) ?? {}
  let modelKey = options?.modelKey || (typeof currentData.imageModel === 'string' ? currentData.imageModel : '')
  let modelLabel = options?.modelLabel || (typeof currentData.modelLabel === 'string' ? currentData.modelLabel : '')
  if (!modelKey) {
    const imageOpts = await preloadModelOptions('image').catch(() => [])
    const picked =
      imageOpts.find((opt) => /gpt-image-2-1k|nano-banana/i.test(opt.modelKey || opt.value)) ?? imageOpts[0]
    if (picked) {
      modelKey = picked.modelKey || picked.value
      modelLabel = picked.label || modelKey
    }
  }
  const patch: Record<string, unknown> = {
    // 工作台资产生图仅使用用户显式挂载的 referenceImages 垫图，
    // 禁止把旧成品图（尤其是已过期 404 的外链图）自动当成底图参考送去生成，避免 404 死循环
    useCurrentImageAsReference: false,
  }
  if (modelKey) {
    patch.imageModel = modelKey
    patch.model = modelKey
  }
  if (modelLabel) patch.modelLabel = modelLabel
  if (options?.ratio) patch.aspect = options.ratio

  options?.onStage?.(nodeId,'准备生图')
  const discardUrl = options?.discardCurrentImageUrl?.trim()
  if (discardUrl) {
    const prevResults = Array.isArray(currentData.imageResults) ? currentData.imageResults : []
    const cleanedResults = prevResults.filter((entry) => {
      if (typeof entry === 'string') return entry.trim() !== discardUrl
      if (entry && typeof entry === 'object' && 'url' in entry) {
        return String((entry as Record<string, unknown>).url || '').trim() !== discardUrl
      }
      return true
    })
    patch.imageResults = cleanedResults
    patch.imageUrl = ''
    patch.imagePrimaryIndex = 0
    patch.lastError = undefined
  }
  await patchStudioAssetNode(nodeId, patch, scope)

  const prevImageUrl = discardUrl ? '' : typeof currentData.imageUrl === 'string' ? currentData.imageUrl : ''
  options?.onStage?.(nodeId,'生成图片')
  await useRFStore.getState().runNodeById(nodeId)
  await persistScope(scope)

  // runNodeById 内部会捕获异常并写入 status='error' / lastError，需二次校验避免假成功提示
  const afterNode = useRFStore.getState().nodes.find((n) => n.id === nodeId)
  const afterData = (afterNode?.data as Record<string, unknown> | undefined) ?? {}
  const afterStatus = typeof afterData.status === 'string' ? afterData.status : ''
  const afterError = typeof afterData.lastError === 'string' ? afterData.lastError.trim() : ''
  const afterImageUrl = typeof afterData.imageUrl === 'string' ? afterData.imageUrl.trim() : ''
  if (afterData.canceled === true || afterError === '任务已取消') {
    return { localSaved: true, canceled: true }
  }
  if (afterStatus === 'error' || afterError) {
    throw new Error(afterError || '图片生成任务执行失败，请检查模型配置或重试')
  }
  if (!afterImageUrl && !prevImageUrl) {
    throw new Error('生图任务已结束但未返回图片结果，请检查所选图片模型是否可用')
  }
  if (!afterImageUrl || isLocalAssetUrl(afterImageUrl)) {
    return { localSaved: true }
  }
  // 将 API 中转返回的外链资产图自动转存进本机 /assets/local/，防止中转站临时链接过期或断流
  try {
    options?.onStage?.(nodeId,'保存图片')
    await persistExternalAssetToLocal(nodeId, scope)
    const latestNode = useRFStore.getState().nodes.find((n) => n.id === nodeId)
    const latestUrl = typeof (latestNode?.data as Record<string, unknown> | undefined)?.imageUrl === 'string'
      ? String((latestNode?.data as Record<string, unknown>).imageUrl)
      : ''
    if (latestUrl && isLocalAssetUrl(latestUrl)) {
      return { localSaved: true }
    }
  } catch (err: unknown) {
    console.warn('[studio-asset] 自动转存本机参考图失败：', err)
  }
  return {
    localSaved: false,
    warning: '图片已生成，但中转站下载断流导致尚未存入本机硬盘；建议点卡片「外链 · 存本机」以免链接过期',
  }
}

/** 主动向后端再取回一次已提交的图像任务结果（用于刷新/断线后手动或自动拉回已完成图片） */
export async function recoverStudioAssetTask(
  nodeId: string,
  scope: CreativeGuideScope | null,
): Promise<
  | { outcome: 'succeeded'; localSaved: boolean }
  | { outcome: 'running' }
  | { outcome: 'failed'; message: string }
  | { outcome: 'no_task'; message: string }
> {
  const beforeNode = useRFStore.getState().nodes.find((n) => n.id === nodeId)
  const beforeData = (beforeNode?.data as Record<string, unknown> | undefined) ?? {}
  const imageTaskId = typeof beforeData.imageTaskId === 'string' ? beforeData.imageTaskId.trim() : ''
  if (!imageTaskId) {
    return { outcome: 'no_task', message: '该卡片暂无云端任务回执编号，可直接点击「取消」后重新生成' }
  }

  await syncImageNodeOnce(nodeId, useRFStore.getState)

  const afterNode = useRFStore.getState().nodes.find((n) => n.id === nodeId)
  const afterData = (afterNode?.data as Record<string, unknown> | undefined) ?? {}
  const afterStatus = typeof afterData.status === 'string' ? afterData.status : ''
  const afterError = typeof afterData.lastError === 'string' ? afterData.lastError.trim() : ''
  const afterImageUrl = typeof afterData.imageUrl === 'string' ? afterData.imageUrl.trim() : ''

  if (afterStatus === 'success' && afterImageUrl) {
    let localSaved = isLocalAssetUrl(afterImageUrl)
    if (!localSaved) {
      try {
        localSaved = await persistExternalAssetToLocal(nodeId, scope)
      } catch {
        localSaved = false
      }
    }
    await persistScope(scope)
    return { outcome: 'succeeded', localSaved }
  }

  if (afterStatus === 'error' || afterError) {
    await persistScope(scope)
    return { outcome: 'failed', message: afterError || '云端任务执行失败' }
  }

  return { outcome: 'running' }
}

/** 强制取消卡在生成中的资产节点（立刻解锁卡片并落盘，避免刷新后再次陷入转圈） */
export async function cancelStudioAssetGeneration(
  nodeId: string,
  scope: CreativeGuideScope | null,
): Promise<void> {
  useRFStore.getState().cancelNode(nodeId)
  useRFStore.setState((state) => ({
    nodes: state.nodes.map((node) => {
      if (node.id !== nodeId) return node
      const data = (node.data as Record<string, unknown>) ?? {}
      const existingUrl = typeof data.imageUrl === 'string' ? data.imageUrl.trim() : ''
      return {
        ...node,
        data: {
          ...data,
          status: existingUrl ? 'success' : 'idle',
          progress: existingUrl ? 100 : 0,
          canceled: true,
          runToken: '',
          imageTaskId: '',
          lastError: undefined,
        },
      }
    }),
  }))
  await persistScope(scope)
}

/** 有限并发批量补全缺失资产图（默认 4 路并发，上限 6 路，支持单卡模型覆盖并逐张独立汇报成败） */
export async function batchGenerateStudioAssets(
  nodeIds: readonly string[],
  scope: CreativeGuideScope | null,
  options?: {
    concurrency?: number
    modelKey?: string
    modelLabel?: string
    resolveModelForNode?: (nodeId: string) => { modelKey?: string; modelLabel?: string } | null
    onStage?: (id: string, label: string) => void
    onProgress?: (done: number, total: number) => void
  },
): Promise<{ succeeded: number; failed: number; errors: string[] }> {
  const queue = [...nodeIds]
  const total = queue.length
  const requestedConcurrency = Number.isFinite(options?.concurrency)
    ? Math.trunc(options!.concurrency as number)
    : 4
  const concurrency = Math.max(1, Math.min(requestedConcurrency, 6, total || 1))
  let completed = 0
  let succeeded = 0
  let failed = 0
  const errors: string[] = []

  const worker = async () => {
    while (queue.length > 0) {
      const nextId = queue.shift()
      if (!nextId) break
      try {
        const resolved = options?.resolveModelForNode?.(nextId)
        options?.onStage?.(nextId,'准备生图')
        await generateStudioAsset(nextId, scope, {
          onStage: options?.onStage,
          modelKey: resolved?.modelKey || options?.modelKey,
          modelLabel: resolved?.modelLabel || options?.modelLabel,
        })
        succeeded += 1
      } catch (cause: unknown) {
        failed += 1
        errors.push(cause instanceof Error ? cause.message : String(cause))
      } finally {
        options?.onStage?.(nextId,'')
        completed += 1
        options?.onProgress?.(completed, total)
      }
    }
  }

  await Promise.all(Array.from({ length: concurrency }, () => worker()))
  return { succeeded, failed, errors }
}

const IMAGE_EXTENSION_BY_MIME: Record<string, string> = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/jpg': 'jpg',
  'image/webp': 'webp',
  'image/gif': 'gif',
  'image/avif': 'avif',
  'image/bmp': 'bmp',
}

function sanitizeImageFilename(rawTitle: string): string {
  const cleaned = String(rawTitle || '')
    .replace(/\.(png|jpe?g|webp|gif|avif|bmp)$/i, '')
    .replace(/[\\/:*?"<>|]+/g, '-')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 120)
    .replace(/[. ]+$/, '')
  return cleaned || `asset-${Date.now()}`
}

function resolveImageExtension(url: string, blob?: Blob): string {
  const mime = blob?.type.split(';')[0].trim().toLowerCase() ?? ''
  if (mime && IMAGE_EXTENSION_BY_MIME[mime]) return IMAGE_EXTENSION_BY_MIME[mime]
  const cleanPath = url.split('?')[0].split('#')[0]
  const match = cleanPath.match(/\.(png|jpe?g|webp|gif|avif|bmp)$/i)
  if (match) return match[1].toLowerCase() === 'jpeg' ? 'jpg' : match[1].toLowerCase()
  return 'png'
}

/** 将资产图或参考图以原图二进制下载到本地磁盘（优先直拉，跨域受限时走同源代理兜底） */
export async function downloadStudioImage(url: string, title?: string): Promise<string> {
  const targetUrl = String(url || '').trim()
  if (!targetUrl) throw new Error('图片地址为空，无法下载')
  let blob: Blob | null = null
  try {
    const response = await fetch(targetUrl, { method: 'GET', credentials: 'omit' })
    if (response.ok) {
      blob = await response.blob()
    }
  } catch {
    // 跨域直拉失败时改走本机同源代理
  }
  if (!blob) {
    try {
      blob = await fetchAssetDownloadBlob(targetUrl)
    } catch {
      throw new Error('图片下载失败，请确认图片链接有效后重试')
    }
  }
  const ext = resolveImageExtension(targetUrl, blob)
  const filename = `${sanitizeImageFilename(title || '资产图')}.${ext}`
  downloadBlob(blob, filename)
  return filename
}
