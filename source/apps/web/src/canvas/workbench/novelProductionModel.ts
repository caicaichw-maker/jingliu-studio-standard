import type { Node } from '@xyflow/react'
import type { ChapterDto, MaterialAssetDto } from '../../api/server'
import type { CreativeGuide } from '../../ui/creative-guide/creativeGuideClient'
import { buildMaterialAssetCanvasNodeData } from '../../ui/materialAssetCanvasNode'
import { getMaterialAssetImageUrl } from '../../ui/materialAssetPresentation'

export type ProductionEntry = 'novel' | 'replica'

/** Entry identity is explicit; neither titles nor the absence of a guide imply replica. */
export function productionEntry(guide: CreativeGuide | null, chapterId: string | undefined, choice: ProductionEntry | null): ProductionEntry | null {
  if (guide) return guide.skillIds.includes('mingstudio-video-replica') ? 'replica' : 'novel'
  return chapterId ? 'novel' : choice
}

export function sortProductionChapters(chapters: ChapterDto[]): ChapterDto[] {
  return [...chapters].sort((left, right) => left.sortOrder - right.sortOrder || left.index - right.index)
}

export function localMaterialNode(asset: MaterialAssetDto, nodes: Node[], ownerId: string): Node | undefined {
  return nodes.find(node => asset.origin?.nodeId === node.id && ownerId === asset.origin?.ownerId)
    ?? nodes.find(node => node.data.sourceMaterialAssetId === asset.id
      && node.data.sourceMaterialAssetVersionId === asset.latestVersion?.id)
}

/** Pin an existing media version. This creates a reference node, never a media task or file copy. */
export function materialReferenceData(asset: MaterialAssetDto, projectId: string): Record<string, unknown> {
  if (asset.projectId !== projectId) throw new Error('素材不属于当前项目，未引用')
  if (!asset.latestVersion?.id) throw new Error('素材缺少可追溯版本，请刷新项目素材后重试')
  if (!getMaterialAssetImageUrl(asset)) throw new Error('素材尚无可用图片，请先在来源章节制作')
  return buildMaterialAssetCanvasNodeData({ asset, targetProjectId: projectId })
}

export function materialSourceCaption(node: Node | undefined, chapters: ChapterDto[], currentChapterTitle?: string): string {
  if (!node) return ''
  const originId = node.data.sourceProjectOwnerType === 'chapter' ? node.data.sourceProjectOwnerId : null
  const origin = originId ? chapters.find(chapter => chapter.id === originId)?.title || '来源章节' : currentChapterTitle || '当前画布'
  return typeof node.data.sourceMaterialAssetVersion === 'number' ? `${origin} · v${node.data.sourceMaterialAssetVersion}` : origin
}

export function availableProjectMaterials(assets: MaterialAssetDto[], projectId: string): MaterialAssetDto[] {
  const seen = new Set<string>()
  return assets.filter(asset => {
    if (asset.projectId !== projectId || !getMaterialAssetImageUrl(asset)) return false
    // A saved reference remains traceable to the original asset/version; do not list it twice.
    const data = asset.latestVersion?.data
    const identity = typeof data?.sourceMaterialAssetId === 'string' && typeof data.sourceMaterialAssetVersionId === 'string'
      ? `${data.sourceMaterialAssetId}:${data.sourceMaterialAssetVersionId}` : `${asset.id}:${asset.latestVersion?.id}`
    if (seen.has(identity)) return false
    seen.add(identity)
    return true
  })
}
