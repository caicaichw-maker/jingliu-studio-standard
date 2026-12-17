import type { Node } from '@xyflow/react'
import { getTaskNodeCoreType } from './nodes/taskNodeSchema'

function readText(value: unknown): string {
  return typeof value === 'string' ? value.trim() : ''
}

function readImageResults(data: Record<string, unknown>): Record<string, unknown>[] {
  const results: unknown[] = Array.isArray(data.imageResults) ? data.imageResults : []
  return results.filter((entry): entry is Record<string, unknown> =>
    !!entry && typeof entry === 'object' && Boolean(readText((entry as Record<string, unknown>).url)),
  )
}

export function hasReusedCanvasImage(data: Record<string, unknown>, url?: string): boolean {
  return readImageResults(data).some(result =>
    typeof result.sourceNodeId === 'string' && (url === undefined || readText(result.url) === url),
  )
}

export function isCanvasImageNode(node: Node | undefined): node is Node {
  return node?.type === 'taskNode' && getTaskNodeCoreType(readText(node.data.kind)) === 'image'
}

export function readCanvasReplacementImage(node: Node | undefined) {
  if (!isCanvasImageNode(node)) return null
  const { data } = node
  const results = readImageResults(data)
  const directUrl = readText(data.imageUrl)
  const index = data.imagePrimaryIndex
  const result = typeof index === 'number' && Number.isInteger(index)
    ? results[Math.max(0, Math.min(index, results.length - 1))]
    : results.find(entry => readText(entry.url) === directUrl) ?? results[0]
  const url = readText(result?.url) || directUrl
  if (!url || url.startsWith('blob:')) return null
  return {
    url,
    title: readText(result?.title) || readText(data.label),
    assetId: readText(result?.assetId) || (url === directUrl ? readText(data.serverAssetId) : '') || null,
    thumbnailUrl: readText(result?.thumbnailUrl) || (url === directUrl ? readText(data.imageThumbnailUrl) || readText(data.thumbnailUrl) : '') || null,
    sourceNodeId: node.id,
  }
}

export function buildImageReplacementPatch(target: Node, image: NonNullable<ReturnType<typeof readCanvasReplacementImage>>) {
  const { data } = target
  const imageResults = readImageResults(data)
  const previousUrl = readText(data.imageUrl)
  if (previousUrl) {
    const previousIndex = imageResults.findIndex(entry => readText(entry.url) === previousUrl)
    const previous = imageResults[previousIndex]
    const previousResult = {
      ...previous,
      url: previousUrl,
      assetId: readText(previous?.assetId) || readText(data.serverAssetId) || null,
      thumbnailUrl: readText(previous?.thumbnailUrl) || readText(data.imageThumbnailUrl) || readText(data.thumbnailUrl) || null,
    }
    if (previousIndex < 0) imageResults.push(previousResult)
    else imageResults[previousIndex] = previousResult
  }

  let imagePrimaryIndex = imageResults.findIndex(entry => readText(entry.url) === image.url)
  if (imagePrimaryIndex < 0) {
    imagePrimaryIndex = imageResults.length
    imageResults.push(image)
  }
  const selected = imageResults[imagePrimaryIndex]
  imageResults[imagePrimaryIndex] = {
    ...image,
    ...selected,
    assetId: readText(selected.assetId) || image.assetId,
    thumbnailUrl: readText(selected.thumbnailUrl) || image.thumbnailUrl,
    sourceNodeId: readText(selected.sourceNodeId) || image.sourceNodeId,
  }
  return {
    imageUrl: image.url,
    imageResults,
    imagePrimaryIndex,
    imageThumbnailUrl: null,
    thumbnailUrl: null,
    serverAssetId: readText(selected.assetId) || image.assetId,
  }
}
