import type { CreativeGuide } from './creative-guide'
import type { ProductionManifest } from './production-import'
import { z } from 'zod/v4'

const manifestSchema=z.object({version:z.literal(1),packageId:z.string(),title:z.string(),origin:z.enum(['novel','script','replica']),sourceNodeIds:z.array(z.string()),assetNodeIds:z.array(z.string()),shotNodeIds:z.array(z.string()),importedAt:z.string()})

/** Persisted node metadata owns the view; importing does not run a creative workflow. */
export function productionManifestGuide(nodes: readonly { id: string; data: Record<string, unknown> }[]): CreativeGuide | null {
  const candidates = nodes.flatMap(node => {
    const value = manifestSchema.safeParse(node.data.productionManifest)
    return value.success ? [value.data as ProductionManifest] : []
  })
  const manifest = candidates.at(-1)
  if (!manifest) return null
  const present = new Set(nodes.map(n => n.id)), sources = manifest.sourceNodeIds.filter(id => present.has(id))
  const stage = (id: string, title: string, nodeIds: string[]) => ({ id, title, purpose: '查看已导入制作内容', completion: 'review' as const, status: 'confirmed' as const, summary: '', nodeIds: nodeIds.filter(n => present.has(n)), contentHash: manifest.packageId })
  return { version: 1, id: manifest.packageId, revision: 1, title: manifest.title, mode: 'build_all', sourceNodeIds: sources, sourceHash: manifest.packageId, skillIds: [manifest.origin === 'replica' ? 'mingstudio-video-replica' : 'mingstudio-production-document'], activeStageId: null, updatedAt: manifest.importedAt,
    stages: [...(sources.length ? [stage('script', '剧本', sources)] : []), stage('production', '制作文件', [...manifest.assetNodeIds, ...manifest.shotNodeIds])] }
}
