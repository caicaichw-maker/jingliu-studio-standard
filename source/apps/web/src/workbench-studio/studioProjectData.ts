import type { Edge, Node } from '@xyflow/react'
import { projectWorkbench, type WorkbenchItem } from '../canvas/workbench/workbenchModel'
import { resolveVisibleShotPrompt } from './studioDoubaoPromptUtils'
import { EMPTY_DIALOGUE_PLACEHOLDER, extractDialogueTextFromPrompt } from './studioShotDialogue'

export type StudioAssetType = 'character' | 'scene' | 'prop'

export type StudioAssetCard = {
  id: string
  type: StudioAssetType
  name: string
  status: 'ready' | 'generating' | 'pending'
  reused: boolean
  imageUrl: string | null
  historyUrls: string[]
  referenceImages: string[]
  prompt: string
  ratio: string
  modelKey: string
  modelLabel: string
  modelOverrideKey: string
  imageTaskId: string
  error: string | null
}

export type StudioShotRow = {
  id: string
  index: number
  title: string
  sceneId: string | null
  sceneTitle: string
  duration: number
  ratio: string
  dialogue: string
  prompt: string
  refIds: string[]
  missingRefNames: string[]
  videoUrl: string | null
  posterUrl: string | null
  status: 'done' | 'running' | 'failed' | 'idle'
  error: string | null
}

export type StudioShotSceneGroup = {
  id: string
  groupIndex: number
  sceneId: string | null
  title: string
  shots: StudioShotRow[]
  startShotIndex: number
  endShotIndex: number
  missingRefCount: number
}

export type ScriptOutlineItem = {
  id: string
  sceneNumber: number | null
  lineIndex: number
  charOffset: number
  endCharOffset: number
  title: string
  timeOfDay: string
  intExt: string
  location: string
  characters: string[]
  dialogueCount: number
  bodyChars: number
  estimatedSeconds: number
  overLimit: boolean
}

export type ScriptCharacterStat = {
  name: string
  sceneCount: number
  dialogueCount: number
}

export type EpisodeScriptProgress = {
  scopeKey: string
  scriptChars: number
  draftAssetsCount: number
  draftShotsCount: number
  syncedToWorkbench: boolean
}

export type ResolvedScriptStageStatus = {
  stepBadge: string
  stepTone: 'done' | 'amber' | 'accent' | 'neutral'
  isStepCompleted: boolean
  hasWorkbenchNodes: boolean
  effectiveSynced: boolean
  scriptLabel: string
  assetsLabel: string
  shotsLabel: string
  syncLabel: string
  syncTone: 'done' | 'amber' | 'neutral'
}

export type StudioEpisodeStats = {
  totalAssets: number
  readyAssets: number
  missingAssets: number
  reusedAssets: number
  totalShots: number
  shotsWithMissingRefs: number
  doneVideos: number
  runningVideos: number
  totalDurationSeconds: number
}

function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {}
}

function readPrompt(node: Node | undefined, fallback: string): string {
  const data = asRecord(node?.data)
  const raw = typeof data.prompt === 'string' && data.prompt.trim() ? data.prompt.trim() : fallback
  return raw
}

function readRatio(node: Node | undefined): string {
  const data = asRecord(node?.data)
  const candidate = data.aspect ?? data.aspectRatio ?? data.ratio
  return typeof candidate === 'string' && candidate.trim() ? candidate.trim() : '9:16'
}

function readModelLabel(node: Node | undefined): string {
  const data = asRecord(node?.data)
  const candidate = data.modelLabel ?? data.imageModel ?? data.model
  return typeof candidate === 'string' && candidate.trim() ? candidate.trim() : '默认生图通道'
}

function readModelKey(node: Node | undefined): string {
  const data = asRecord(node?.data)
  const candidate = data.imageModel ?? data.model
  return typeof candidate === 'string' && candidate.trim() ? candidate.trim() : ''
}

function readHistoryUrls(node: Node | undefined, primaryUrl: string | null): string[] {
  const data = asRecord(node?.data)
  const urls: string[] = []
  const seen = new Set<string>()
  const push = (val: unknown) => {
    if (typeof val !== 'string') return
    const trimmed = val.trim()
    if (!trimmed || seen.has(trimmed)) return
    seen.add(trimmed)
    urls.push(trimmed)
  }
  push(primaryUrl)
  if (Array.isArray(data.imageResults)) {
    for (const entry of data.imageResults) {
      if (typeof entry === 'string') push(entry)
      else if (entry && typeof entry === 'object' && 'url' in entry) {
        push((entry as Record<string, unknown>).url)
      }
    }
  }
  return urls
}

function readReferenceImages(node: Node | undefined): string[] {
  const data = asRecord(node?.data)
  if (!Array.isArray(data.referenceImages)) return []
  const urls: string[] = []
  const seen = new Set<string>()
  for (const entry of data.referenceImages) {
    if (typeof entry !== 'string') continue
    const trimmed = entry.trim()
    if (!trimmed || seen.has(trimmed)) continue
    seen.add(trimmed)
    urls.push(trimmed)
  }
  return urls
}

function classifyAsset(item: WorkbenchItem, node: Node | undefined): StudioAssetType | null {
  if (item.category === 'character' || item.category === 'scene' || item.category === 'prop') {
    return item.category
  }
  const prodCat = asRecord(node?.data).productionCategory
  if (prodCat === 'character' || prodCat === 'scene' || prodCat === 'prop') {
    return prodCat
  }
  if (item.kind === 'image' || item.kind === 'imageEdit') {
    return 'prop'
  }
  return null
}

/**
 * 将当前剧集的底层 nodes/edges 投影为一体化工作台所需的资产、分镜与统计摘要。
 * 与旧画布 100% 数据同源，不改变任何节点存储结构。
 */
export function projectStudioEpisodeData(nodes: Node[], edges: Edge[]): {
  assets: StudioAssetCard[]
  shots: StudioShotRow[]
  stats: StudioEpisodeStats
} {
  const items = projectWorkbench(nodes, edges)
  const nodeById = new Map(nodes.map((node) => [node.id, node]))

  const assets: StudioAssetCard[] = []
  const assetById = new Map<string, StudioAssetCard>()

  for (const item of items) {
    const node = nodeById.get(item.id)
    const assetType = classifyAsset(item, node)
    if (!assetType) continue
    const data = asRecord(node?.data)
    const status: StudioAssetCard['status'] = item.busy
      ? 'generating'
      : item.imageUrl
        ? 'ready'
        : 'pending'
    const card: StudioAssetCard = {
      id: item.id,
      type: assetType,
      name: item.label || item.id,
      status,
      reused: Boolean(data.productionReusedSourceId || data.reusedFromProjectAssetId || data.sourceAssetId),
      imageUrl: item.imageUrl,
      historyUrls: readHistoryUrls(node, item.imageUrl),
      referenceImages: readReferenceImages(node),
      prompt: readPrompt(node, item.text),
      ratio: readRatio(node),
      modelKey: readModelKey(node),
      modelLabel: readModelLabel(node),
      modelOverrideKey:
        typeof data.studioModelOverrideKey === 'string' ? data.studioModelOverrideKey.trim() : '',
      imageTaskId: typeof data.imageTaskId === 'string' ? data.imageTaskId.trim() : '',
      error: item.error,
    }
    assets.push(card)
    assetById.set(card.id, card)
  }

  const videoItems = items.filter((item) => item.kind === 'video')
  videoItems.sort((left, right) => {
    const leftOrder = asRecord(nodeById.get(left.id)?.data).novelLayoutOrder
    const rightOrder = asRecord(nodeById.get(right.id)?.data).novelLayoutOrder
    const leftRank = typeof leftOrder === 'number' ? leftOrder : left.clipIndex ?? Number.MAX_SAFE_INTEGER
    const rightRank = typeof rightOrder === 'number' ? rightOrder : right.clipIndex ?? Number.MAX_SAFE_INTEGER
    return leftRank - rightRank || left.id.localeCompare(right.id)
  })

  const shots: StudioShotRow[] = videoItems.map((item, idx) => {
    const node = nodeById.get(item.id)
    const data = asRecord(node?.data)
    const explicitOrder = Array.isArray(data.upstreamReferenceOrder)
      ? (data.upstreamReferenceOrder as unknown[]).filter((v): v is string => typeof v === 'string')
      : Array.isArray(data.referenceImageNodeIds)
        ? (data.referenceImageNodeIds as unknown[]).filter((v): v is string => typeof v === 'string')
        : []
    const upstreamSet = new Set(item.upstreamIds.filter((id) => assetById.has(id)))
    const refIds: string[] = []
    for (const id of explicitOrder) {
      if (upstreamSet.has(id) && !refIds.includes(id)) refIds.push(id)
    }
    for (const id of upstreamSet) {
      if (!refIds.includes(id)) refIds.push(id)
    }
    const missingRefNames = refIds
      .map((id) => assetById.get(id))
      .filter((asset): asset is StudioAssetCard => Boolean(asset && asset.status !== 'ready'))
      .map((asset) => asset.name)
    const duration =
      typeof data.videoDurationSeconds === 'number' && data.videoDurationSeconds > 0
        ? data.videoDurationSeconds
        : typeof item.durationSeconds === 'number' && item.durationSeconds > 0
          ? item.durationSeconds
          : typeof data.duration === 'number' && data.duration > 0
            ? data.duration
            : 5
    const status: StudioShotRow['status'] = item.busy
      ? 'running'
      : item.videoUrl
        ? 'done'
        : item.error
          ? 'failed'
          : 'idle'

    const firstSceneRef = item.sceneRefs[0] ?? null
    const explicitSceneTitle =
      (typeof data.sceneTitle === 'string' && data.sceneTitle.trim()) ||
      (typeof data.sceneName === 'string' && data.sceneName.trim()) ||
      ''
    const boundSceneAsset = refIds
      .map((id) => assetById.get(id))
      .find((asset): asset is StudioAssetCard => Boolean(asset && asset.type === 'scene'))
    const sceneId =
      firstSceneRef?.nodeId ??
      (typeof data.sceneId === 'string' && data.sceneId.trim() ? data.sceneId.trim() : null) ??
      boundSceneAsset?.id ??
      null
    const sceneTitle =
      firstSceneRef?.name ||
      explicitSceneTitle ||
      boundSceneAsset?.name ||
      '未分场'

    const resolvedPrompt = resolveVisibleShotPrompt(node) || readPrompt(node, item.text)
    const rawExplicitDialogue = item.shotScript?.trim() || ''
    const explicitDialogue =
      rawExplicitDialogue && rawExplicitDialogue !== EMPTY_DIALOGUE_PLACEHOLDER ? rawExplicitDialogue : ''
    const extractedDialogue = explicitDialogue ? '' : extractDialogueTextFromPrompt(resolvedPrompt)

    return {
      id: item.id,
      index: idx + 1,
      title: item.label || `镜 ${String(idx + 1).padStart(2, '0')}`,
      sceneId,
      sceneTitle,
      duration,
      ratio: readRatio(node),
      dialogue: explicitDialogue || extractedDialogue || EMPTY_DIALOGUE_PLACEHOLDER,
      prompt: resolvedPrompt,
      refIds,
      missingRefNames,
      videoUrl: item.videoUrl,
      posterUrl: typeof data.videoThumbnailUrl === 'string' ? data.videoThumbnailUrl : null,
      status,
      error: item.error,
    }
  })

  const readyAssets = assets.filter((asset) => asset.status === 'ready').length
  const stats: StudioEpisodeStats = {
    totalAssets: assets.length,
    readyAssets,
    missingAssets: assets.length - readyAssets,
    reusedAssets: assets.filter((asset) => asset.reused).length,
    totalShots: shots.length,
    shotsWithMissingRefs: shots.filter((shot) => shot.missingRefNames.length > 0).length,
    doneVideos: shots.filter((shot) => shot.status === 'done').length,
    runningVideos: shots.filter((shot) => shot.status === 'running').length,
    totalDurationSeconds: shots.reduce((sum, shot) => sum + shot.duration, 0),
  }

  return { assets, shots, stats }
}

/** 按分镜顺序合并相邻同场次镜头，用于步骤③吸顶分组与左栏「场次 → 镜号」索引 */
export function groupShotsByScene(shots: readonly StudioShotRow[]): StudioShotSceneGroup[] {
  const groups: StudioShotSceneGroup[] = []
  for (const shot of shots) {
    const key = shot.sceneId || shot.sceneTitle || '未分场'
    const last = groups[groups.length - 1]
    if (last && (last.sceneId || last.title) === key) {
      last.shots.push(shot)
      last.endShotIndex = shot.index
      if (shot.missingRefNames.length > 0) last.missingRefCount += 1
    } else {
      const groupIndex = groups.length + 1
      groups.push({
        id: `scene-group-${groupIndex}-${shot.id}`,
        groupIndex,
        sceneId: shot.sceneId,
        title: shot.sceneTitle || '未分场',
        shots: [shot],
        startShotIndex: shot.index,
        endShotIndex: shot.index,
        missingRefCount: shot.missingRefNames.length > 0 ? 1 : 0,
      })
    }
  }
  return groups
}

const SCRIPT_HEADING_PATTERNS: readonly RegExp[] = [
  /^\s*场\s*(\d+)(?:\s*$|[\s·:：\-—]+(.+))$/,
  /^\s*第\s*([0-9一二三四五六七八九十百]+)\s*[场幕章节段集回](.*)$/,
  /^\s*[【\[]\s*(?:场\s*\d+|幕\s*\d+|第\s*[0-9一二三四五六七八九十百]+\s*[场幕章节段集回]|内景|外景|日|夜|场景)[^】\]]{0,60}[】\]].*$/,
  /^\s*(?:Scene|SCENE|SC)\s*(\d+).*$/,
  /^\s*#{1,4}\s+(.+)$/,
  /^\s*(?:内景|外景|日|夜)\s*[·/\-—：:]\s*.+$/,
]

const META_TIME_RE = /^\s*时间[：:]\s*(.+)$/
const META_INT_EXT_RE = /^\s*内外[：:]\s*(.+)$/
const META_LOCATION_RE = /^\s*地点[：:]\s*(.+)$/
const META_CHARACTERS_RE = /^\s*人物[：:]\s*(.+)$/
const DIALOGUE_LINE_RE = /^\s*([^△▲◆●•#\s【\[（(][^：:]{0,18})[：:]\s*(.+)$/

function normalizeIntExt(raw: string): string {
  const trimmed = raw.trim()
  if (/内外/.test(trimmed)) return '内外'
  if (/外/.test(trimmed)) return '外'
  if (/内/.test(trimmed)) return '内'
  return trimmed
}

function splitCharacterList(raw: string): string[] {
  return raw
    .split(/[、，,\/／\s]+/)
    .map((item) => item.replace(/[（(][^）)]*[）)]/g, '').trim())
    .filter((item) => item.length > 0 && item.length <= 14)
}

function matchOutlineHeading(trimmed: string): { title: string; sceneNumber: number | null } | null {
  if (!trimmed || trimmed.length > 68) return null
  // 显式排除元数据字段行，避免误判
  if (
    META_TIME_RE.test(trimmed) ||
    META_INT_EXT_RE.test(trimmed) ||
    META_LOCATION_RE.test(trimmed) ||
    META_CHARACTERS_RE.test(trimmed)
  ) {
    return null
  }
  const bareScene = trimmed.match(/^\s*场\s*(\d+)(?:\s*$|[\s·:：\-—]+(.+))$/)
  if (bareScene) {
    const num = Number(bareScene[1])
    const suffix = bareScene[2]?.trim()
    return {
      title: suffix ? `场${num} ${suffix}` : `场${num}`,
      sceneNumber: Number.isFinite(num) ? num : null,
    }
  }
  const mdHeading = trimmed.match(/^#{1,4}\s+(.+)$/)
  if (mdHeading?.[1]) {
    return { title: mdHeading[1].trim(), sceneNumber: null }
  }
  for (let i = 1; i < SCRIPT_HEADING_PATTERNS.length; i += 1) {
    const m = trimmed.match(SCRIPT_HEADING_PATTERNS[i])
    if (m) {
      const digitMatch = trimmed.match(/\d+/)
      const inner =
        (trimmed.startsWith('【') && trimmed.endsWith('】')) ||
        (trimmed.startsWith('[') && trimmed.endsWith(']'))
          ? trimmed.slice(1, -1).trim()
          : trimmed
      const isActOrChapter = /(?:第\s*[0-9一二三四五六七八九十百]+\s*[幕章节段集回]|幕\s*\d+)/.test(inner)
      return {
        title: isActOrChapter ? inner || trimmed : trimmed,
        sceneNumber: !isActOrChapter && digitMatch ? Number(digitMatch[0]) : null,
      }
    }
  }
  return null
}

/**
 * 提取剧本正文中的场次大纲（兼容「场1」独立行 + 时间/内外/地点/人物元数据、
 * 「【第1场】」「第X场」与 Markdown 标题），并按 4 字/秒估算每场时长。
 */
export function extractScriptOutline(scriptText: string, overLimitSeconds = 45): ScriptOutlineItem[] {
  if (!scriptText.trim()) return []
  const lines = scriptText.split('\n')
  const anchors: Array<{ lineIndex: number; charOffset: number; title: string; sceneNumber: number | null }> = []
  let offset = 0
  for (let i = 0; i < lines.length; i += 1) {
    const rawLine = lines[i] ?? ''
    const matched = matchOutlineHeading(rawLine.trim())
    if (matched) {
      anchors.push({
        lineIndex: i,
        charOffset: offset,
        title: matched.title,
        sceneNumber: matched.sceneNumber,
      })
    }
    offset += rawLine.length + 1
  }

  return anchors.map((anchor, idx) => {
    const nextLine = anchors[idx + 1]?.lineIndex ?? lines.length
    const endCharOffset = anchors[idx + 1]?.charOffset ?? scriptText.length
    let timeOfDay = ''
    let intExt = ''
    let location = ''
    const charSet = new Set<string>()
    let dialogueCount = 0
    let dialogueChars = 0
    let actionChars = 0

    for (let li = anchor.lineIndex + 1; li < nextLine; li += 1) {
      const trimmed = (lines[li] ?? '').trim()
      if (!trimmed) continue
      const tMatch = trimmed.match(META_TIME_RE)
      if (tMatch) {
        timeOfDay = tMatch[1].trim()
        continue
      }
      const ieMatch = trimmed.match(META_INT_EXT_RE)
      if (ieMatch) {
        intExt = normalizeIntExt(ieMatch[1])
        continue
      }
      const locMatch = trimmed.match(META_LOCATION_RE)
      if (locMatch) {
        location = locMatch[1].trim()
        continue
      }
      const charMatch = trimmed.match(META_CHARACTERS_RE)
      if (charMatch) {
        for (const name of splitCharacterList(charMatch[1])) charSet.add(name)
        continue
      }
      const dlgMatch = trimmed.match(DIALOGUE_LINE_RE)
      if (dlgMatch) {
        dialogueCount += 1
        const speaker = dlgMatch[1].replace(/[（(][^）)]*[）)]/g, '').trim()
        if (speaker && speaker.length <= 12) charSet.add(speaker)
        dialogueChars += dlgMatch[2].replace(/[\s，。！？；：、“”‘’（）()\-—…]/g, '').length
      } else {
        const cleaned = trimmed.replace(/^[△▲◆●•\s]+/, '').replace(/[\s，。！？；：、“”‘’（）()\-—…]/g, '')
        actionChars += cleaned.length
      }
    }

    const bodyChars = dialogueChars + actionChars
    // 按 4 字/秒估算每场时长（对白按 4 字/秒全额计入，纯动作描写按 0.5 权重折算镜头表演时窗）
    const effectiveChars = dialogueChars > 0 ? dialogueChars + Math.round(actionChars * 0.5) : actionChars
    const estimatedSeconds = effectiveChars > 0 ? Math.max(2, Math.round(effectiveChars / 4)) : 0

    return {
      id: `outline-${anchor.lineIndex}`,
      sceneNumber: anchor.sceneNumber,
      lineIndex: anchor.lineIndex,
      charOffset: anchor.charOffset,
      endCharOffset,
      title: anchor.title,
      timeOfDay,
      intExt,
      location,
      characters: [...charSet],
      dialogueCount,
      bodyChars,
      estimatedSeconds,
      overLimit: estimatedSeconds > overLimitSeconds,
    }
  })
}

/** 汇总剧本各场次的角色出场次数与台词句数，供步骤①左栏「角色出场」展示 */
export function extractScriptCharacters(scriptText: string): ScriptCharacterStat[] {
  const outline = extractScriptOutline(scriptText)
  const map = new Map<string, { sceneCount: number; dialogueCount: number }>()
  for (const scene of outline) {
    for (const name of scene.characters) {
      const entry = map.get(name) ?? { sceneCount: 0, dialogueCount: 0 }
      entry.sceneCount += 1
      map.set(name, entry)
    }
  }
  for (const rawLine of scriptText.split('\n')) {
    const trimmed = rawLine.trim()
    if (
      !trimmed ||
      META_TIME_RE.test(trimmed) ||
      META_INT_EXT_RE.test(trimmed) ||
      META_LOCATION_RE.test(trimmed) ||
      META_CHARACTERS_RE.test(trimmed)
    ) {
      continue
    }
    const dlg = trimmed.match(DIALOGUE_LINE_RE)
    if (dlg) {
      const speaker = dlg[1].replace(/[（(][^）)]*[）)]/g, '').trim()
      if (speaker && speaker.length <= 12) {
        const entry = map.get(speaker) ?? { sceneCount: 0, dialogueCount: 0 }
        entry.dialogueCount += 1
        map.set(speaker, entry)
      }
    }
  }
  return [...map.entries()]
    .map(([name, stat]) => ({ name, ...stat }))
    .sort((a, b) => b.sceneCount - a.sceneCount || b.dialogueCount - a.dialogueCount || a.name.localeCompare(b.name))
}

/** 统计每张资产在当前剧集分镜中被绑定的镜数 */
export function countAssetShotReferences(
  assets: readonly StudioAssetCard[],
  shots: readonly StudioShotRow[],
): Map<string, number> {
  const counts = new Map<string, number>()
  for (const a of assets) counts.set(a.id, 0)
  for (const shot of shots) {
    for (const refId of shot.refIds) {
      counts.set(refId, (counts.get(refId) ?? 0) + 1)
    }
  }
  return counts
}

/** 为未出片视频分镜选择占位参考图：场景 > 道具 > 角色（避免全剧清一色主角四视图） */
export function selectShotPlaceholderRef(
  shot: Pick<StudioShotRow, 'refIds'>,
  assetById: ReadonlyMap<string, StudioAssetCard>,
): StudioAssetCard | null {
  const ready = shot.refIds
    .map((id) => assetById.get(id))
    .filter((a): a is StudioAssetCard => Boolean(a && a.imageUrl))
  if (ready.length === 0) return null
  return (
    ready.find((a) => a.type === 'scene') ??
    ready.find((a) => a.type === 'prop') ??
    ready[0] ??
    null
  )
}

/** 剥离分镜标题中已由场次分组展示的重复「场N」前缀（展示层去重，不破坏底层数据） */
export function stripScenePrefixFromShotTitle(title: string): string {
  const trimmed = title.trim()
  if (!trimmed) return title
  const stripped = trimmed
    .replace(/^(?:场\s*\d+(?:\s*[-~—到至]\s*场?\s*\d+)?|第\s*[0-9一二三四五六七八九十百]+\s*场)[\s·:：\-—]*/, '')
    .trim()
  return stripped || trimmed
}

/** 将秒数格式化为 5′12″ 或 38s */
export function formatDurationClock(totalSeconds: number): string {
  const sec = Math.max(0, Math.round(totalSeconds))
  if (sec < 60) return `${sec}s`
  const m = Math.floor(sec / 60)
  const s = sec % 60
  return `${m}′${String(s).padStart(2, '0')}″`
}

/**
 * 统一步骤条「1 剧本」与步骤①检查器「本集进度」的唯一状态真相来源，
 * 杜绝顶栏显示「已导入」而右栏显示「未填写 / 未同步」的矛盾。
 */
export function resolveScriptStageStatus(
  progress: EpisodeScriptProgress | null,
  stats: StudioEpisodeStats,
): ResolvedScriptStageStatus {
  const scriptChars = progress?.scriptChars ?? 0
  const draftAssets = progress?.draftAssetsCount ?? 0
  const draftShots = progress?.draftShotsCount ?? 0
  const hasWorkbenchNodes = stats.totalShots > 0 || stats.totalAssets > 0
  const localDirty = Boolean(progress && (scriptChars > 0 || draftAssets > 0 || draftShots > 0) && !progress.syncedToWorkbench)

  const effectiveAssets = Math.max(draftAssets, stats.totalAssets)
  const effectiveShots = Math.max(draftShots, stats.totalShots)
  const effectiveSynced = Boolean((progress?.syncedToWorkbench && hasWorkbenchNodes) || (!localDirty && hasWorkbenchNodes))

  let stepBadge = '待编剧'
  let stepTone: ResolvedScriptStageStatus['stepTone'] = 'neutral'
  if (effectiveSynced) {
    stepBadge = '已同步'
    stepTone = 'done'
  } else if (localDirty) {
    stepBadge = draftShots > 0 ? '待同步' : '编辑中'
    stepTone = 'amber'
  } else if (scriptChars > 0) {
    stepBadge = `${scriptChars}字`
    stepTone = 'accent'
  }

  const scriptLabel =
    scriptChars > 0
      ? `${scriptChars} 字`
      : hasWorkbenchNodes
        ? '已由工作台入库'
        : '未填写'

  const assetsLabel =
    effectiveAssets > 0
      ? `${effectiveAssets} 项${draftAssets === 0 && stats.totalAssets > 0 ? '（工作台）' : ''}`
      : '待提取'

  const shotsLabel =
    effectiveShots > 0
      ? `${effectiveShots} 镜${draftShots === 0 && stats.totalShots > 0 ? '（工作台）' : ''}`
      : '待拆解'

  const syncLabel = effectiveSynced
    ? '已同步工作台'
    : localDirty && hasWorkbenchNodes
      ? '有未同步修改'
      : '未同步'

  const syncTone: ResolvedScriptStageStatus['syncTone'] = effectiveSynced
    ? 'done'
    : localDirty
      ? 'amber'
      : 'neutral'

  return {
    stepBadge,
    stepTone,
    isStepCompleted: effectiveSynced || hasWorkbenchNodes,
    hasWorkbenchNodes,
    effectiveSynced,
    scriptLabel,
    assetsLabel,
    shotsLabel,
    syncLabel,
    syncTone,
  }
}
