import type { ProProjectAsset } from '../../../../packages/schemas/novel-pro'
import type { CreativeGuideScope } from '../ui/creative-guide/creativeGuideClient'
import { productionRequest } from '../ui/production/productionClient'
import type { ProductionImportContext } from '../ui/production/useProductionImportContext'
import type { StudioAssetType } from './studioProjectData'

/** 规范化资产名称，用于同项目跨分集严格同名匹配（忽略空白、大小写与全半角括号差异） */
export function normalizeAssetMatchName(name: string): string {
  return String(name || '')
    .trim()
    .toLowerCase()
    .replace(/（/g, '(')
    .replace(/）/g, ')')
    .replace(/\s+/g, '')
}

/** 将后端 ProProjectAsset 的 role 映射到工作台三分类 */
export function toStudioAssetType(role: ProProjectAsset['role']): StudioAssetType {
  if (role === 'scene') return 'scene'
  if (role === 'prop') return 'prop'
  return 'character'
}

/** 判断某条项目资产是否属于当前正在编辑的分集 */
export function isAssetFromCurrentScope(
  asset: Pick<ProProjectAsset, 'scope'>,
  currentScope: CreativeGuideScope | null,
): boolean {
  if (!currentScope) return false
  if (asset.scope.projectId !== currentScope.projectId) return false
  if (currentScope.chapterId) {
    return asset.scope.chapterId === currentScope.chapterId
  }
  return !asset.scope.chapterId && asset.scope.flowId === currentScope.flowId
}

/** 查询当前项目下全部分集已出图的资产目录（后端直接按项目扫描各分集画布） */
export async function fetchProjectAssetCatalog(
  scope: CreativeGuideScope | null,
): Promise<ProProjectAsset[]> {
  if (!scope?.projectId || !scope?.flowId) return []
  const params = new URLSearchParams({
    projectId: scope.projectId,
    flowId: scope.flowId,
    ...(scope.chapterId ? { chapterId: scope.chapterId } : {}),
  })
  const context = await productionRequest<ProductionImportContext>(`/context?${params.toString()}`)
  const list = Array.isArray(context?.projectAssets) ? context.projectAssets : []
  return list.filter((item) => Boolean(item?.sourceId && item?.imageUrl?.trim()))
}

export type AutoMatchReuseResult = {
  enrichedJson: string
  reuseSnapshot: Record<string, string>
  matchedCount: number
  matchedNames: string[]
}

/**
 * 在步骤①剧本拆解同步到本集前，自动匹配同项目其他分集的同名同分类定版资产：
 * - 仅对 mingstudio-production v2 JSON 生效；
 * - 若资产已显式声明 reuse，保留其声明并补齐 reuseSnapshot；
 * - 若资产未声明 reuse，则按「role + 规范化名称」自动匹配其他分集已有成品图并写入 reuse: { sourceId, mode: 'reuse' }；
 * - 不会匹配当前分集自身，也不会跨类别误匹配。
 */
export function autoMatchCrossEpisodeReuse(
  rawJson: string,
  projectAssets: readonly ProProjectAsset[],
  currentScope: CreativeGuideScope | null,
): AutoMatchReuseResult {
  const empty: AutoMatchReuseResult = {
    enrichedJson: rawJson,
    reuseSnapshot: {},
    matchedCount: 0,
    matchedNames: [],
  }
  if (!rawJson.trim() || projectAssets.length === 0) return empty

  let parsed: unknown
  try {
    parsed = JSON.parse(rawJson)
  } catch {
    return empty
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return empty
  const doc = parsed as Record<string, unknown>
  if (doc.format !== 'mingstudio-production' || doc.version !== 2 || !Array.isArray(doc.assets)) {
    return empty
  }

  const bySourceId = new Map<string, ProProjectAsset>()
  const otherEpisodeByKey = new Map<string, ProProjectAsset>()
  for (const item of projectAssets) {
    if (!item.sourceId || !item.imageUrl?.trim()) continue
    bySourceId.set(item.sourceId, item)
    if (isAssetFromCurrentScope(item, currentScope)) continue
    const norm = normalizeAssetMatchName(item.name)
    if (!norm) continue
    // 同名同类别如有多集版本，保留较后出现（通常为最新分集）的成品图
    otherEpisodeByKey.set(`${item.role}::${norm}`, item)
  }

  const reuseSnapshot: Record<string, string> = {}
  const matchedNames: string[] = []
  let changed = false

  const nextAssets = doc.assets.map((entry) => {
    if (!entry || typeof entry !== 'object' || Array.isArray(entry)) return entry
    const asset = entry as Record<string, unknown>
    const role = typeof asset.role === 'string' ? asset.role : ''
    const name = typeof asset.name === 'string' ? asset.name : ''
    const existingReuse =
      asset.reuse && typeof asset.reuse === 'object' && !Array.isArray(asset.reuse)
        ? (asset.reuse as Record<string, unknown>)
        : null

    if (existingReuse && typeof existingReuse.sourceId === 'string') {
      const existingSource = bySourceId.get(existingReuse.sourceId)
      if (existingSource && existingSource.role === role) {
        reuseSnapshot[existingSource.sourceId] = existingSource.imageUrl
        return entry
      }
    }

    const norm = normalizeAssetMatchName(name)
    if (!role || !norm) return entry
    const matched = otherEpisodeByKey.get(`${role}::${norm}`)
    if (!matched) return entry

    reuseSnapshot[matched.sourceId] = matched.imageUrl
    matchedNames.push(name.trim() || matched.name)
    changed = true
    return {
      ...asset,
      reuse: {
        sourceId: matched.sourceId,
        mode: 'reuse',
      },
    }
  })

  if (!changed) {
    return {
      enrichedJson: rawJson,
      reuseSnapshot,
      matchedCount: 0,
      matchedNames: [],
    }
  }

  return {
    enrichedJson: JSON.stringify({ ...doc, assets: nextAssets }, null, 2),
    reuseSnapshot,
    matchedCount: matchedNames.length,
    matchedNames,
  }
}
