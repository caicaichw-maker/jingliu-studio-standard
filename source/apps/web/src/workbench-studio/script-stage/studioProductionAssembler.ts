import {
  parseProductionImportDocument,
  type CreationDocument,
} from '../../../../../packages/schemas/creation-document'
import { msxAspects, type MsxSettings } from '../../../../../packages/schemas/msx-storyboard'

export type ExtractedAssetRole = 'character' | 'pet' | 'scene' | 'prop'
export type ValidAspect = (typeof msxAspects)[number]

export type ExtractedAssetDraft = {
  id: string
  role: ExtractedAssetRole
  aspect: ValidAspect
  name: string
  prompt: string
  voice: string
  referenceIds: string[]
  stateVersion: string
}

export type ExtractedSceneDraft = {
  id: string
  title: string
}

export type ExtractedEpisodeDraft = {
  id: string
  title: string
  scenes: ExtractedSceneDraft[]
}

export type ExtractedShotDraft = {
  id: string
  episodeId: string
  sceneIds: string[]
  label: string
  duration: number
  prompt: string
  referenceIds: string[]
}

const VALID_ASSET_ROLES = new Set<string>(['character', 'pet', 'scene', 'prop'])
const VALID_ASSET_ASPECTS = new Set<string>(msxAspects)
const ALLOWED_ASSET_KEYS = new Set([
  'id',
  'role',
  'aspect',
  'name',
  'prompt',
  'referenceIds',
  'voice',
  'stateVersion',
  'reuse',
])
const ALLOWED_SHOT_KEYS = new Set([
  'id',
  'episodeId',
  'sceneIds',
  'label',
  'duration',
  'prompt',
  'referenceIds',
])

function safeAspect(value: unknown, fallback: string): ValidAspect {
  if (typeof value === 'string' && VALID_ASSET_ASPECTS.has(value.trim())) {
    return value.trim() as ValidAspect
  }
  if (VALID_ASSET_ASPECTS.has(fallback)) return fallback as ValidAspect
  return '16:9'
}

function inferAssetRole(rawRole: unknown, rawId: string): ExtractedAssetRole {
  const role = typeof rawRole === 'string' ? rawRole.trim().toLowerCase() : ''
  if (VALID_ASSET_ROLES.has(role)) return role as ExtractedAssetRole
  const tokens = role.match(/\b(character|pet|scene|prop)\b/g)
  if (tokens?.length) return tokens[tokens.length - 1] as ExtractedAssetRole
  const lowerId = rawId.toLowerCase()
  if (lowerId.includes('scene') || lowerId.includes('sc_') || lowerId.includes('loc_')) return 'scene'
  if (lowerId.includes('prop') || lowerId.includes('item_')) return 'prop'
  if (lowerId.includes('pet') || lowerId.includes('animal_')) return 'pet'
  return 'character'
}

function sanitizeId(raw: unknown, prefix: string, index: number, used: Set<string>): string {
  const cleaned =
    typeof raw === 'string'
      ? raw
          .trim()
          .replace(/[^\w-]/g, '_')
          .replace(/^_+|_+$/g, '')
      : ''
  let candidate = cleaned || `${prefix}_${String(index + 1).padStart(2, '0')}`
  let suffix = 2
  while (used.has(candidate)) {
    candidate = `${cleaned || prefix}_${suffix}`
    suffix += 1
  }
  used.add(candidate)
  return candidate
}

function ensureAspectLine(prompt: string, aspect: ValidAspect): string {
  const trimmed = prompt.trim()
  if (!trimmed) return `图片比例：${aspect}\n主体视觉设定参考图`
  if (/^图片比例[：:]/.test(trimmed)) return trimmed
  return `图片比例：${aspect}\n${trimmed}`
}

/** 从模型原始回复中尽量容错地提取出主体 JSON 对象（移除围栏、前后说明与尾逗号） */
export function extractJsonObjectFromText(raw: string): Record<string, unknown> {
  let candidate = raw.replace(/^\uFEFF/, '').trim()
  if (!candidate) throw new Error('模型返回内容为空')
  const fenced = candidate.match(/```(?:json)?\s*([\s\S]*?)\s*```/i)
  if (fenced?.[1]) {
    candidate = fenced[1].trim()
  }
  const start = candidate.indexOf('{')
  const end = candidate.lastIndexOf('}')
  if (start >= 0 && end > start) {
    candidate = candidate.slice(start, end + 1)
  }
  const attempts = [
    candidate,
    candidate.replace(/,\s*([}\]])/g, '$1'),
  ]
  let lastErr: unknown = null
  for (const text of attempts) {
    try {
      const parsed: unknown = JSON.parse(text)
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        return parsed as Record<string, unknown>
      }
    } catch (err) {
      lastErr = err
    }
  }
  throw new Error(
    `未能解析模型返回的 JSON：${lastErr instanceof Error ? lastErr.message : '结构可能被截断'}`,
  )
}

/** 阶段 A 解析器：宽容提取资产列表，自动补齐缺省字段与唯一 ID */
export function parseExtractedAssetsJson(
  raw: string,
  fallbackAspect: string,
  fallbackTitle = '未命名剧集',
): { title: string; assets: ExtractedAssetDraft[] } {
  const doc = extractJsonObjectFromText(raw)
  const title =
    typeof doc.title === 'string' && doc.title.trim() ? doc.title.trim() : fallbackTitle
  const rawAssets = Array.isArray(doc.assets) ? doc.assets : []
  if (rawAssets.length === 0) {
    throw new Error('模型未返回任何资产条目（assets 为空）')
  }
  const usedIds = new Set<string>()
  const assets: ExtractedAssetDraft[] = []
  for (let i = 0; i < rawAssets.length; i += 1) {
    const item = rawAssets[i]
    if (!item || typeof item !== 'object' || Array.isArray(item)) continue
    const rec = item as Record<string, unknown>
    const rawId = typeof rec.id === 'string' ? rec.id.trim() : ''
    const role = inferAssetRole(rec.role, rawId)
    const idPrefix =
      role === 'scene' ? 'scene' : role === 'prop' ? 'prop' : role === 'pet' ? 'pet' : 'char'
    const id = sanitizeId(rawId, idPrefix, i, usedIds)
    const defaultAssetAspect = role === 'character' || role === 'prop' ? '16:9' : fallbackAspect
    const aspect = safeAspect(rec.aspect, defaultAssetAspect)
    const name =
      typeof rec.name === 'string' && rec.name.trim()
        ? rec.name.trim().slice(0, 80)
        : `${role === 'scene' ? '场景' : role === 'prop' ? '道具' : '角色'}${i + 1}`
    const prompt = ensureAspectLine(
      typeof rec.prompt === 'string' ? rec.prompt : '',
      aspect,
    )
    const voice = typeof rec.voice === 'string' ? rec.voice.trim() : ''
    const stateVersion = typeof rec.stateVersion === 'string' ? rec.stateVersion.trim() : ''
    assets.push({
      id,
      role,
      aspect,
      name,
      prompt,
      voice,
      referenceIds: [],
      stateVersion,
    })
  }
  if (assets.length === 0) {
    throw new Error('提取到的资产条目全部无效，请重试')
  }
  return { title, assets }
}

/** 阶段 B 解析器：宽容提取分镜与场次，自动剔除无效引用并确保场次全覆盖 */
export function parseExtractedShotsJson(
  raw: string,
  lockedAssets: readonly ExtractedAssetDraft[],
  fallbackTitle = '未命名剧集',
  segmentLimit: number | null = 15,
): {
  title: string
  episodes: ExtractedEpisodeDraft[]
  shots: ExtractedShotDraft[]
  selfCheck: string
} {
  const doc = extractJsonObjectFromText(raw)
  const title =
    typeof doc.title === 'string' && doc.title.trim() ? doc.title.trim() : fallbackTitle
  const selfCheck = typeof doc.selfCheck === 'string' ? doc.selfCheck.trim() : ''
  const validAssetIds = new Set(lockedAssets.map((a) => a.id))
  const assetNameToId = new Map(lockedAssets.map((a) => [a.name.trim(), a.id]))

  const rawShots = Array.isArray(doc.shots) ? doc.shots : []
  if (rawShots.length === 0) {
    throw new Error('模型未返回任何分镜条目（shots 为空）')
  }

  // 先解析 episodes，若缺省则构造默认第 1 集
  const parsedEpisodes: ExtractedEpisodeDraft[] = []
  const epIdSet = new Set<string>()
  const sceneIdToEpisodeId = new Map<string, string>()

  if (Array.isArray(doc.episodes)) {
    for (let i = 0; i < doc.episodes.length; i += 1) {
      const ep = doc.episodes[i]
      if (!ep || typeof ep !== 'object' || Array.isArray(ep)) continue
      const rec = ep as Record<string, unknown>
      const epId = sanitizeId(rec.id, 'ep', i, epIdSet)
      const epTitle =
        typeof rec.title === 'string' && rec.title.trim() ? rec.title.trim() : title
      const sceneSet = new Set<string>()
      const scenes: ExtractedSceneDraft[] = []
      if (Array.isArray(rec.scenes)) {
        for (let j = 0; j < rec.scenes.length; j += 1) {
          const sc = rec.scenes[j]
          if (!sc || typeof sc !== 'object' || Array.isArray(sc)) continue
          const scRec = sc as Record<string, unknown>
          const scId = sanitizeId(scRec.id, 'sc', j, sceneSet)
          const scTitle =
            typeof scRec.title === 'string' && scRec.title.trim()
              ? scRec.title.trim()
              : `场${j + 1}`
          scenes.push({ id: scId, title: scTitle })
          sceneIdToEpisodeId.set(scId, epId)
        }
      }
      if (scenes.length === 0) {
        const scId = `sc-${i + 1}-01`
        scenes.push({ id: scId, title: '场1' })
        sceneIdToEpisodeId.set(scId, epId)
      }
      parsedEpisodes.push({ id: epId, title: epTitle, scenes })
    }
  }

  if (parsedEpisodes.length === 0) {
    const defaultEp: ExtractedEpisodeDraft = {
      id: 'ep-01',
      title,
      scenes: [{ id: 'sc-01', title: '场1' }],
    }
    parsedEpisodes.push(defaultEp)
    epIdSet.add('ep-01')
    sceneIdToEpisodeId.set('sc-01', 'ep-01')
  }

  const firstEp = parsedEpisodes[0]
  const firstSceneId = firstEp.scenes[0].id
  const usedShotIds = new Set<string>()
  const referencedSceneIds = new Set<string>()
  const maxDur = segmentLimit ?? 120
  const shots: ExtractedShotDraft[] = []

  for (let i = 0; i < rawShots.length; i += 1) {
    const item = rawShots[i]
    if (!item || typeof item !== 'object' || Array.isArray(item)) continue
    const rec = item as Record<string, unknown>
    const id = sanitizeId(rec.id, 'shot', i, usedShotIds)
    const rawEpId = typeof rec.episodeId === 'string' ? rec.episodeId.trim() : ''
    const episodeId = epIdSet.has(rawEpId) ? rawEpId : firstEp.id

    const rawSceneIds = Array.isArray(rec.sceneIds)
      ? rec.sceneIds
          .filter((s): s is string => typeof s === 'string' && s.trim().length > 0)
          .map((s) => s.trim())
      : []
    const validScenes: string[] = []
    for (const sid of rawSceneIds) {
      if (sceneIdToEpisodeId.has(sid)) {
        if (!validScenes.includes(sid)) validScenes.push(sid)
      } else {
        // 自动补录该场次，防止模型引用了未在 episodes 中声明的场号
        const targetEp = parsedEpisodes.find((e) => e.id === episodeId) ?? firstEp
        targetEp.scenes.push({ id: sid, title: sid })
        sceneIdToEpisodeId.set(sid, targetEp.id)
        if (!validScenes.includes(sid)) validScenes.push(sid)
      }
    }
    if (validScenes.length === 0) validScenes.push(firstSceneId)
    for (const sid of validScenes) referencedSceneIds.add(sid)

    const label =
      typeof rec.label === 'string' && rec.label.trim()
        ? rec.label.trim().slice(0, 120)
        : `第 ${i + 1} 镜`
    const rawDur = Number(rec.duration)
    const duration =
      Number.isFinite(rawDur) && rawDur > 0
        ? Math.min(Math.round(rawDur * 10) / 10, maxDur)
        : Math.min(10, maxDur)
    const prompt =
      typeof rec.prompt === 'string' && rec.prompt.trim()
        ? rec.prompt.trim()
        : `${label}`

    const rawRefs = Array.isArray(rec.referenceIds) ? rec.referenceIds : []
    const referenceIds: string[] = []
    for (const r of rawRefs) {
      if (typeof r !== 'string') continue
      const trimmed = r.trim()
      const resolved = validAssetIds.has(trimmed)
        ? trimmed
        : assetNameToId.get(trimmed) ?? ''
      if (resolved && !referenceIds.includes(resolved)) {
        referenceIds.push(resolved)
      }
    }

    shots.push({
      id,
      episodeId,
      sceneIds: validScenes,
      label,
      duration,
      prompt,
      referenceIds,
    })
  }

  if (shots.length === 0) {
    throw new Error('解析后的分镜列表为空，请重试')
  }

  // 裁剪未被任何分镜引用的多余 scene，避免后端严格校验拦截
  for (const ep of parsedEpisodes) {
    const kept = ep.scenes.filter((sc) => referencedSceneIds.has(sc.id))
    if (kept.length > 0) ep.scenes = kept
  }

  return { title, episodes: parsedEpisodes, shots, selfCheck }
}

/** 将阶段 A 资产 + 阶段 B 分镜 + 原始剧本正文确定性组装为 100% 合法的 CreationDocument v2 JSON */
export function assembleCreationDocumentV2(input: {
  title: string
  scriptText: string
  assets: readonly ExtractedAssetDraft[]
  episodes: readonly ExtractedEpisodeDraft[]
  shots: readonly ExtractedShotDraft[]
  selfCheck?: string
}): { document: CreationDocument; jsonText: string } {
  const safeTitle = input.title.trim() || '未命名剧集'
  const safeScript = input.scriptText.trim() || safeTitle
  const validAssetIds = new Set(input.assets.map((a) => a.id))

  const normalizedAssets = input.assets.map((asset) => ({
    id: asset.id,
    role: asset.role,
    aspect: asset.aspect,
    name: asset.name.trim() || asset.id,
    prompt: ensureAspectLine(asset.prompt, asset.aspect),
    referenceIds: asset.referenceIds.filter((r) => r !== asset.id && validAssetIds.has(r)),
    voice: asset.voice || '',
    stateVersion: asset.stateVersion || '',
  }))

  const referencedScenes = new Set<string>()
  for (const shot of input.shots) {
    for (const sid of shot.sceneIds) referencedScenes.add(sid)
  }

  const normalizedEpisodes = input.episodes
    .map((ep) => ({
      id: ep.id,
      title: ep.title.trim() || safeTitle,
      scenes: ep.scenes
        .filter((sc) => referencedScenes.has(sc.id))
        .map((sc) => ({ id: sc.id, title: sc.title.trim() || sc.id })),
    }))
    .filter((ep) => ep.scenes.length > 0)

  const fallbackEpId = normalizedEpisodes[0]?.id ?? 'ep-01'
  const fallbackSceneId = normalizedEpisodes[0]?.scenes[0]?.id ?? 'sc-01'
  if (normalizedEpisodes.length === 0) {
    normalizedEpisodes.push({
      id: fallbackEpId,
      title: safeTitle,
      scenes: [{ id: fallbackSceneId, title: '场1' }],
    })
  }

  const normalizedShots = input.shots.map((shot) => ({
    id: shot.id,
    episodeId: normalizedEpisodes.some((e) => e.id === shot.episodeId)
      ? shot.episodeId
      : fallbackEpId,
    sceneIds: shot.sceneIds.length > 0 ? shot.sceneIds : [fallbackSceneId],
    label: shot.label.trim() || shot.id,
    duration: Number.isFinite(shot.duration) && shot.duration > 0 ? shot.duration : 10,
    prompt: shot.prompt.trim() || shot.label,
    referenceIds: Array.from(new Set(shot.referenceIds.filter((r) => validAssetIds.has(r)))),
  }))

  const payload = {
    format: 'mingstudio-production',
    version: 2,
    origin: 'script',
    title: safeTitle,
    scriptText: safeScript,
    episodes: normalizedEpisodes,
    assets: normalizedAssets,
    shots: normalizedShots,
    selfCheck: (input.selfCheck || '').trim(),
  }

  const jsonText = JSON.stringify(payload, null, 2)
  const parsed = parseProductionImportDocument(jsonText)
  if (parsed.document.version !== 2) {
    throw new Error('组装后的制作文档版本异常')
  }
  return { document: parsed.document, jsonText }
}

/** 兼容旧版单次 JSON 与外部导入 JSON 的自动容错修复 */
export function tryRepairProductionJsonText(
  raw: string,
  options?: { fallbackScript?: string; fallbackAspect?: string },
): { repaired: string; fixes: string[] } | null {
  let candidate = raw.replace(/^\uFEFF/, '').trim()
  if (!candidate) return null
  const fixes: string[] = []
  const fenced = candidate.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i)
  if (fenced) {
    candidate = fenced[1].trim()
    fixes.push('移除 Markdown 代码围栏')
  }
  const start = candidate.indexOf('{')
  const end = candidate.lastIndexOf('}')
  if (start >= 0 && end > start && (start > 0 || end < candidate.length - 1)) {
    candidate = candidate.slice(start, end + 1)
    fixes.push('截取主体 JSON 对象')
  }
  let parsed: unknown
  try {
    parsed = JSON.parse(candidate)
  } catch {
    try {
      parsed = JSON.parse(candidate.replace(/,\s*([}\]])/g, '$1'))
      fixes.push('清理多余尾逗号')
    } catch {
      return null
    }
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return null
  const doc = parsed as Record<string, unknown>
  const defaultAspect = safeAspect(options?.fallbackAspect, '16:9')

  if (!doc.format) {
    doc.format = 'mingstudio-production'
    fixes.push('补全 format')
  }
  if (doc.version !== 1 && doc.version !== 2) {
    doc.version = 2
    fixes.push('补全 version = 2')
  }
  if (doc.origin !== 'novel' && doc.origin !== 'script' && doc.origin !== 'replica') {
    doc.origin = 'script'
    fixes.push('补全 origin = "script"')
  }
  if (typeof doc.title !== 'string' || !doc.title.trim()) {
    doc.title = '未命名剧集'
    fixes.push('补全 title')
  }
  if (typeof doc.selfCheck !== 'string') {
    doc.selfCheck = ''
    fixes.push('补全 selfCheck')
  }
  if (doc.version === 2 && (typeof doc.scriptText !== 'string' || !doc.scriptText.trim())) {
    doc.scriptText = (options?.fallbackScript || '').trim() || String(doc.title || '剧本正文')
    fixes.push('补全 scriptText')
  }
  if (!Array.isArray(doc.episodes) || doc.episodes.length === 0) {
    doc.episodes = [{ id: 'ep-01', title: String(doc.title), scenes: [{ id: 'sc-01', title: '场1' }] }]
    fixes.push('补全默认 episodes/scenes')
  }

  const assetIds = new Set<string>()
  if (Array.isArray(doc.assets)) {
    for (const item of doc.assets) {
      if (item && typeof item === 'object' && !Array.isArray(item) && typeof (item as Record<string, unknown>).id === 'string') {
        assetIds.add(String((item as Record<string, unknown>).id).trim())
      }
    }
    for (let i = 0; i < doc.assets.length; i += 1) {
      const item = doc.assets[i]
      if (!item || typeof item !== 'object' || Array.isArray(item)) continue
      const asset = item as Record<string, unknown>
      const assetId = typeof asset.id === 'string' ? asset.id.trim() : ''
      const role = typeof asset.role === 'string' ? asset.role.trim() : ''
      if (!VALID_ASSET_ROLES.has(role)) {
        const inferred = inferAssetRole(role, assetId)
        asset.role = inferred
        fixes.push(`修正 assets[${i}].role → "${inferred}"`)
      }
      if (typeof asset.aspect !== 'string' || !VALID_ASSET_ASPECTS.has(asset.aspect)) {
        asset.aspect = defaultAspect
        fixes.push(`补全 assets[${i}].aspect → "${defaultAspect}"`)
      }
      if (!Array.isArray(asset.referenceIds)) {
        asset.referenceIds = []
        fixes.push(`补全 assets[${i}].referenceIds = []`)
      } else {
        const cleaned = Array.from(
          new Set(
            asset.referenceIds
              .filter((r): r is string => typeof r === 'string' && r.trim().length > 0)
              .map((r) => r.trim())
              .filter((r) => r !== assetId && assetIds.has(r)),
          ),
        )
        if (cleaned.length !== asset.referenceIds.length) {
          asset.referenceIds = cleaned
          fixes.push(`清理 assets[${i}].referenceIds 无效引用`)
        }
      }
      if (typeof asset.voice !== 'string') {
        asset.voice = ''
        fixes.push(`补全 assets[${i}].voice = ""`)
      }
      if (typeof asset.stateVersion !== 'string') {
        asset.stateVersion = ''
        fixes.push(`补全 assets[${i}].stateVersion = ""`)
      }
      for (const key of Object.keys(asset)) {
        if (!ALLOWED_ASSET_KEYS.has(key)) {
          delete asset[key]
          fixes.push(`移除 assets[${i}] 多余字段 ${key}`)
        }
      }
    }
  }

  const episodes = Array.isArray(doc.episodes) ? (doc.episodes as Array<Record<string, unknown>>) : []
  const firstEpisode = episodes[0]
  const firstEpisodeId = typeof firstEpisode?.id === 'string' ? firstEpisode.id : ''
  const firstScenes = Array.isArray(firstEpisode?.scenes) ? (firstEpisode.scenes as Array<Record<string, unknown>>) : []
  const firstSceneId = typeof firstScenes[0]?.id === 'string' ? firstScenes[0].id : ''

  if (Array.isArray(doc.shots)) {
    for (let i = 0; i < doc.shots.length; i += 1) {
      const item = doc.shots[i]
      if (!item || typeof item !== 'object' || Array.isArray(item)) continue
      const shot = item as Record<string, unknown>
      if ((typeof shot.episodeId !== 'string' || !shot.episodeId.trim()) && firstEpisodeId) {
        shot.episodeId = firstEpisodeId
        fixes.push(`补全 shots[${i}].episodeId`)
      }
      if (!Array.isArray(shot.sceneIds) || shot.sceneIds.length === 0) {
        if (firstSceneId) {
          shot.sceneIds = [firstSceneId]
          fixes.push(`补全 shots[${i}].sceneIds`)
        }
      } else {
        const dedupScenes = Array.from(
          new Set(shot.sceneIds.filter((s): s is string => typeof s === 'string' && s.trim().length > 0).map((s) => s.trim())),
        )
        if (dedupScenes.length !== shot.sceneIds.length) shot.sceneIds = dedupScenes
      }
      if (!Array.isArray(shot.referenceIds)) {
        shot.referenceIds = []
        fixes.push(`补全 shots[${i}].referenceIds = []`)
      } else {
        const cleaned = Array.from(
          new Set(
            shot.referenceIds
              .filter((r): r is string => typeof r === 'string' && r.trim().length > 0)
              .map((r) => r.trim())
              .filter((r) => assetIds.has(r)),
          ),
        )
        if (cleaned.length !== shot.referenceIds.length) {
          shot.referenceIds = cleaned
          fixes.push(`清理 shots[${i}].referenceIds 无效引用`)
        }
      }
      if (typeof shot.duration !== 'number' || !Number.isFinite(shot.duration) || shot.duration <= 0) {
        shot.duration = 5
        fixes.push(`补全 shots[${i}].duration = 5`)
      }
      for (const key of Object.keys(shot)) {
        if (!ALLOWED_SHOT_KEYS.has(key)) {
          delete shot[key]
          fixes.push(`移除 shots[${i}] 多余字段 ${key}`)
        }
      }
    }
  }

  if (Array.isArray(doc.episodes) && Array.isArray(doc.shots)) {
    const referencedScenes = new Set<string>()
    for (const s of doc.shots as Array<Record<string, unknown>>) {
      if (Array.isArray(s?.sceneIds)) {
        for (const sid of s.sceneIds) {
          if (typeof sid === 'string') referencedScenes.add(sid)
        }
      }
    }
    if (referencedScenes.size > 0) {
      for (const ep of doc.episodes as Array<Record<string, unknown>>) {
        if (Array.isArray(ep?.scenes)) {
          const kept = (ep.scenes as Array<Record<string, unknown>>).filter(
            (sc) => typeof sc?.id === 'string' && referencedScenes.has(sc.id),
          )
          if (kept.length > 0 && kept.length < ep.scenes.length) {
            ep.scenes = kept
            fixes.push('清理未被分镜引用的冗余场景')
          }
        }
      }
    }
  }

  const repaired = JSON.stringify(doc, null, 2)
  try {
    parseProductionImportDocument(repaired)
    return { repaired, fixes }
  } catch {
    return null
  }
}

/** 从完整的 CreationDocument v2 JSON 反向拆出结构化资产/分镜，用于单次直出或外部 JSON 导入后的可视化预览 */
export function hydrateStructuredFromJson(
  rawJson: string,
  fallbackAspect: string,
): {
  title: string
  scriptText: string
  assets: ExtractedAssetDraft[]
  episodes: ExtractedEpisodeDraft[]
  shots: ExtractedShotDraft[]
  selfCheck: string
} | null {
  try {
    const { document } = parseProductionImportDocument(rawJson)
    const assets: ExtractedAssetDraft[] = document.assets.map((a) => ({
      id: a.id,
      role: a.role as ExtractedAssetRole,
      aspect: safeAspect(a.aspect, fallbackAspect),
      name: a.name,
      prompt: a.prompt,
      voice: a.voice || '',
      referenceIds: [...a.referenceIds],
      stateVersion: a.stateVersion || '',
    }))
    const episodes: ExtractedEpisodeDraft[] = document.episodes.map((ep) => ({
      id: ep.id,
      title: ep.title,
      scenes: ep.scenes.map((sc) => ({ id: sc.id, title: sc.title })),
    }))
    const shots: ExtractedShotDraft[] = document.shots.map((s) => ({
      id: s.id,
      episodeId: s.episodeId,
      sceneIds: [...s.sceneIds],
      label: s.label,
      duration: s.duration,
      prompt: s.prompt,
      referenceIds: [...s.referenceIds],
    }))
    return {
      title: document.title,
      scriptText: document.version === 2 ? document.scriptText : '',
      assets,
      episodes,
      shots,
      selfCheck: document.selfCheck || '',
    }
  } catch {
    return null
  }
}

export const CHARACTER_FACE_DIVERSITY_RULE =
  '每个主要角色必须具备差异化的具体面部骨相（脸型轮廓、眉眼形态、鼻唇特征、年龄肤质印记与发型刘海），严禁使用“帅气/漂亮/精致五官”等空泛词，同集主要角色脸型与发型必须明显区分防撞脸。'

export function buildAssetsPromptPayload(settings: MsxSettings, scriptText: string): string {
  return JSON.stringify({
    settings: {
      language: settings.language,
      medium: settings.medium,
      aspect: settings.aspect,
      style: {
        styleName: settings.style.styleName,
        stylePrompt: settings.style.stylePrompt,
      },
    },
    characterDiversityRule: CHARACTER_FACE_DIVERSITY_RULE,
    scriptText,
  })
}

export function buildShotsPromptPayload(
  settings: MsxSettings,
  lockedAssets: readonly ExtractedAssetDraft[],
  scriptText: string,
): string {
  return JSON.stringify({
    settings: {
      language: settings.language,
      timing: settings.timing,
      pace: settings.pace,
      medium: settings.medium,
      aspect: settings.aspect,
      segmentLimit: settings.segmentLimit,
      promptFormat: settings.promptFormat,
      style: {
        styleName: settings.style.styleName,
        stylePrompt: settings.style.stylePrompt,
      },
    },
    lockedAssets: lockedAssets.map((a) => ({
      id: a.id,
      role: a.role,
      name: a.name,
      ...(a.voice ? { voice: a.voice } : {}),
    })),
    scriptText,
  })
}
