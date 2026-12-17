import type { Node } from '@xyflow/react'
import {
  extractNodePrimaryAssetReference,
  type NodePrimaryAssetReference,
  type OrderedUpstreamReferenceItem,
} from './upstreamReferences'

// A local input snapshot, never a React Flow edge or a generation dependency.
export function currentImageReferenceKey(nodeId: string): string {
  return `current-image-reference:${nodeId}`
}

export function availableCurrentImageReference(node: Node | undefined): NodePrimaryAssetReference | null {
  if (!node) return null
  const data = node.data
  if (data.kind !== 'image' && data.kind !== 'imageEdit') return null
  // Explicit operations own their source/mask contract; their previous output is not the source.
  if (data.imageOperationSpec != null || data.referenceImageStrategy === 'visible_composite_only') return null
  return extractNodePrimaryAssetReference(node)
}

export function resolveCurrentImageReference(node: Node | undefined): NodePrimaryAssetReference | null {
  if (node?.data.useCurrentImageAsReference === false) return null
  return availableCurrentImageReference(node)
}

export function withCurrentImageReference(
  items: OrderedUpstreamReferenceItem[],
  node: Node | undefined,
): OrderedUpstreamReferenceItem[] {
  const reference = resolveCurrentImageReference(node)
  if (!node || !reference) return items
  return [{
    edgeId: currentImageReferenceKey(node.id),
    sourceNodeId: node.id,
    sourceKind: node.data.kind === 'imageEdit' ? 'imageEdit' : 'image',
    label: `当前主图 · ${reference.displayName}`,
    previewUrl: reference.url,
    isCurrentImage: true,
  }, ...items.filter((item) => item.previewUrl !== reference.url)]
}

// Preserve only the selected current output, not every historical result of the node.
export function collectImageRequestReferences(input: {
  currentImage: NodePrimaryAssetReference | null
  references: string[]
  selfOwnedImageUrls: Set<string>
}): string[] {
  const currentUrl = input.currentImage?.url
  return [...new Set([
    ...(currentUrl ? [currentUrl] : []),
    ...input.references.map((url) => url.trim()).filter((url) => url && !input.selfOwnedImageUrls.has(url)),
  ])]
}
