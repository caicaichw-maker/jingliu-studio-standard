import { apiURL, withAuth } from '../../api/server'
import { uploadCanvasImageBlob, type HostedCanvasImage } from '../../canvas/nodes/shared/uploadCanvasImageBlob'
import { useRFStore } from '../../canvas/store'
import { buildDoubaoNodeDraft, doubaoWorkbenchModel } from './doubaoNodeDraft'

const mirroredCache = new Map<string, HostedCanvasImage>()

/** 判断图片地址是否已经是本机素材库（/assets/local/）地址，可直接交由豆包本机通道上传 */
export function isLocalAssetUrl(rawUrl: string): boolean {
  const trimmed = (rawUrl || '').trim()
  if (!trimmed) return false
  try {
    const parsed = new URL(trimmed, typeof window !== 'undefined' ? window.location.origin : 'http://localhost:5285')
    if (!['http:', 'https:'].includes(parsed.protocol)) return false
    if (!parsed.pathname.startsWith('/assets/local/')) return false
    if (typeof window !== 'undefined' && parsed.origin === window.location.origin) return true
    return ['localhost', '127.0.0.1'].includes(parsed.hostname)
  } catch {
    return false
  }
}

function inferImageMimeFromUrl(rawUrl: string): string {
  const lower = rawUrl.toLowerCase().split(/[?#]/, 1)[0] || ''
  if (lower.endsWith('.jpg') || lower.endsWith('.jpeg')) return 'image/jpeg'
  if (lower.endsWith('.webp')) return 'image/webp'
  if (lower.endsWith('.png')) return 'image/png'
  return 'image/png'
}

async function fetchRemoteImageBlobOnce(trimmed: string): Promise<Blob> {
  // 优先走后端 /assets/proxy-image，规避第三方 API 中转站的图片 CORS 限制
  const proxyUrl = apiURL('/assets/proxy-image')
  proxyUrl.searchParams.set('url', trimmed)
  let lastError = ''
  try {
    const res = await fetch(proxyUrl.toString(), withAuth({ method: 'GET' }))
    if (res.ok) {
      const blob = await res.blob()
      if (blob.size > 0) {
        const type = (blob.type || '').toLowerCase()
        if (type.startsWith('image/')) return blob
        return new Blob([blob], { type: inferImageMimeFromUrl(trimmed) })
      }
    } else {
      lastError = `代理拉取失败（HTTP ${res.status}）`
    }
  } catch (err: unknown) {
    lastError = err instanceof Error ? err.message : String(err)
  }

  // 兜底：若目标为本机内网地址（被 proxy-image SSRF 拦截）或允许 CORS，直接拉取一次
  try {
    const direct = await fetch(trimmed, { method: 'GET', mode: 'cors', credentials: 'omit' })
    if (direct.ok) {
      const blob = await direct.blob()
      if (blob.size > 0) {
        const type = (blob.type || '').toLowerCase()
        return type.startsWith('image/') ? blob : new Blob([blob], { type: inferImageMimeFromUrl(trimmed) })
      }
    }
    throw new Error(`HTTP ${direct.status}`)
  } catch (directErr: unknown) {
    const directMsg = directErr instanceof Error ? directErr.message : String(directErr)
    throw new Error(`自动转存外链参考图到本机素材库失败：${lastError || directMsg}`)
  }
}

async function fetchRemoteImageBlob(rawUrl: string): Promise<Blob> {
  const trimmed = rawUrl.trim()
  if (/^data:image\//i.test(trimmed)) {
    const res = await fetch(trimmed)
    if (!res.ok) throw new Error(`读取内联参考图失败（HTTP ${res.status}）`)
    return await res.blob()
  }

  const maxAttempts = 3
  let lastError: unknown = null
  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    try {
      return await fetchRemoteImageBlobOnce(trimmed)
    } catch (err: unknown) {
      lastError = err
      if (attempt < maxAttempts) {
        await new Promise((resolve) => setTimeout(resolve, attempt * 1200))
      }
    }
  }
  throw lastError instanceof Error ? lastError : new Error(String(lastError || '拉取外链图片失败'))
}

/** 将外链或 data: 图片转存至本机 /assets/local/ 素材库；若已在本地则返回 null */
export async function mirrorImageUrlToLocalAsset(input: {
  url: string
  label: string
  ownerNodeId: string
  projectId?: string
}): Promise<HostedCanvasImage | null> {
  const url = (input.url || '').trim()
  if (!url || isLocalAssetUrl(url)) return null
  const cached = mirroredCache.get(url)
  if (cached && isLocalAssetUrl(cached.url)) return cached

  const blob = await fetchRemoteImageBlob(url)
  const hosted = await uploadCanvasImageBlob({
    blob,
    label: input.label || '参考图',
    filePrefix: 'doubao-ref',
    ownerNodeId: input.ownerNodeId,
    projectId: input.projectId,
  })
  mirroredCache.set(url, hosted)
  return hosted
}

function replaceUrlInNodeData(
  data: Record<string, unknown>,
  urlMap: ReadonlyMap<string, HostedCanvasImage>,
): Record<string, unknown> | null {
  let changed = false
  const patch: Record<string, unknown> = {}

  for (const field of ['imageUrl', 'firstFrameUrl', 'lastFrameUrl', 'sourceImageUrl'] as const) {
    const val = data[field]
    if (typeof val === 'string' && urlMap.has(val.trim())) {
      const hosted = urlMap.get(val.trim())!
      patch[field] = hosted.url
      if (field === 'imageUrl' && hosted.assetId) patch.assetId = hosted.assetId
      changed = true
    }
  }

  if (Array.isArray(data.imageResults)) {
    let resultsChanged = false
    const nextResults = data.imageResults.map((entry) => {
      if (typeof entry === 'string' && urlMap.has(entry.trim())) {
        resultsChanged = true
        const hosted = urlMap.get(entry.trim())!
        return { url: hosted.url, ...(hosted.assetId ? { assetId: hosted.assetId } : {}) }
      }
      if (entry && typeof entry === 'object' && 'url' in entry && typeof (entry as { url?: unknown }).url === 'string') {
        const key = ((entry as { url: string }).url || '').trim()
        const hosted = urlMap.get(key)
        if (hosted) {
          resultsChanged = true
          return { ...(entry as Record<string, unknown>), url: hosted.url, ...(hosted.assetId ? { assetId: hosted.assetId } : {}) }
        }
      }
      return entry
    })
    if (resultsChanged) {
      patch.imageResults = nextResults
      changed = true
    }
  }

  if (Array.isArray(data.assetInputs)) {
    let inputsChanged = false
    const nextInputs = data.assetInputs.map((entry) => {
      if (entry && typeof entry === 'object' && 'url' in entry && typeof (entry as { url?: unknown }).url === 'string') {
        const key = ((entry as { url: string }).url || '').trim()
        const hosted = urlMap.get(key)
        if (hosted) {
          inputsChanged = true
          return { ...(entry as Record<string, unknown>), url: hosted.url, ...(hosted.assetId ? { assetId: hosted.assetId } : {}) }
        }
      }
      return entry
    })
    if (inputsChanged) {
      patch.assetInputs = nextInputs
      changed = true
    }
  }

  if (data.referenceImageDescriptions && typeof data.referenceImageDescriptions === 'object' && !Array.isArray(data.referenceImageDescriptions)) {
    const desc = data.referenceImageDescriptions as Record<string, unknown>
    let descChanged = false
    const nextDesc: Record<string, unknown> = { ...desc }
    for (const [oldUrl, hosted] of urlMap.entries()) {
      if (oldUrl in nextDesc && !(hosted.url in nextDesc)) {
        nextDesc[hosted.url] = nextDesc[oldUrl]
        delete nextDesc[oldUrl]
        descChanged = true
      }
    }
    if (descChanged) {
      patch.referenceImageDescriptions = nextDesc
      changed = true
    }
  }

  return changed ? patch : null
}

function applyMirroredUrlsToStore(urlMap: ReadonlyMap<string, HostedCanvasImage>): boolean {
  if (urlMap.size === 0) return false
  const store = useRFStore.getState()
  let updatedAny = false
  for (const node of store.nodes) {
    const data = (node.data as Record<string, unknown> | undefined) ?? {}
    const patch = replaceUrlInNodeData(data, urlMap)
    if (patch) {
      store.updateNodeData(node.id, patch)
      updatedAny = true
    }
  }
  return updatedAny
}

/** 派发豆包前，自动将该分镜引用的所有外链参考图转存到本机素材库并回写节点 */
export async function ensureLocalReferenceImagesForShot(
  shotNodeId: string,
  projectId?: string,
): Promise<boolean> {
  const graph = useRFStore.getState()
  const draft = buildDoubaoNodeDraft(shotNodeId, graph.nodes, graph.edges, doubaoWorkbenchModel)
  const externalRefs = draft.references.filter((ref) => ref.url && !isLocalAssetUrl(ref.url))
  if (externalRefs.length === 0) return false

  const urlMap = new Map<string, HostedCanvasImage>()
  const uniqueUrls = [...new Set(externalRefs.map((ref) => ref.url.trim()))]
  await Promise.all(
    uniqueUrls.map(async (url) => {
      const matched = externalRefs.find((ref) => ref.url.trim() === url)
      const hosted = await mirrorImageUrlToLocalAsset({
        url,
        label: matched?.name || '参考图',
        ownerNodeId: shotNodeId,
        projectId,
      })
      if (hosted) urlMap.set(url, hosted)
    }),
  )
  return applyMirroredUrlsToStore(urlMap)
}

/** 资产生图完成后，自动把外链图片转存为本机 /assets/local/ 永久地址 */
export async function ensureLocalAssetNodeImage(
  assetNodeId: string,
  projectId?: string,
): Promise<boolean> {
  const node = useRFStore.getState().nodes.find((item) => item.id === assetNodeId)
  const data = (node?.data as Record<string, unknown> | undefined) ?? {}
  const imageUrl = typeof data.imageUrl === 'string' ? data.imageUrl.trim() : ''
  if (!imageUrl || isLocalAssetUrl(imageUrl)) return false

  const hosted = await mirrorImageUrlToLocalAsset({
    url: imageUrl,
    label: typeof data.label === 'string' && data.label.trim() ? data.label.trim() : '资产图',
    ownerNodeId: assetNodeId,
    projectId,
  })
  if (!hosted) return false
  return applyMirroredUrlsToStore(new Map([[imageUrl, hosted]]))
}
