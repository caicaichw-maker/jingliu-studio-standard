import type { Edge, Node } from '@xyflow/react'
import {
  appendDoubaoOutputHints,
  defaultDoubaoOutputHints,
} from '../../../../packages/schemas/doubao-quality-hint'
import {
  DOUBAO_REFERENCE_FOOTER,
  DOUBAO_REFERENCE_HEADING,
  sanitizeDoubaoReferenceCaption,
} from '../../../../packages/schemas/doubao-submission-text'
import {
  buildDoubaoNodeDraft,
  doubaoWorkbenchModel,
  readDoubaoOutputHintOverrides,
} from '../ui/doubao/doubaoNodeDraft'
import { readHintDefault } from '../ui/doubao/doubaoHintDefaults'
import { readReferenceImageDescriptions } from '../canvas/nodes/taskNode/referenceImageDescriptions'
import { doubaoReferenceNameForNode } from '../ui/doubao/doubaoReferenceNames'
import { pickPrimaryImageFromNode } from '../canvas/nodes/taskNode/upstreamReferences'

export type ShotReferenceCaptionItem = {
  /** 参考图序号（1-based，对应「图片1」「图片2」…） */
  index: number
  /** 写入 referenceImageDescriptions 的键（优先资产节点 ID，其次图片 URL） */
  key: string
  /** 若绑定的是资产节点，记录该资产节点 ID，用于“同步改全集原资产” */
  assetNodeId: string | null
  url: string
  /** 当前实际会发给豆包的名称 */
  name: string
  /** 当前实际会发给豆包的用途（空串表示不发用途） */
  usage: string
  /** 原资产的默认名称与用途（用于「恢复默认」） */
  defaultName: string
  defaultUsage: string
  /** 是否已在该分镜中自定义覆写 */
  customized: boolean
}

function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {}
}

function text(value: unknown): string {
  return typeof value === 'string' ? value.trim() : ''
}

/** 计算某分镜节点当前实际会发给豆包的「正文 + 画质与声音要求」完整提示词（所见即所发） */
export function resolveVisibleShotPrompt(node: Node | undefined): string {
  const data = asRecord(node?.data)
  const rawPrompt =
    typeof data.prompt === 'string'
      ? data.prompt
      : typeof data.text === 'string'
        ? data.text
        : ''
  const ratio =
    (typeof data.videoSize === 'string' && data.videoSize.trim()) ||
    (typeof data.aspect === 'string' && data.aspect.trim()) ||
    '16:9'
  const resolution: 'auto' | '720p' = data.videoResolution === '720p' ? '720p' : 'auto'
  const overrides = readDoubaoOutputHintOverrides(data.doubaoOutputHintOverrides)
  const override = overrides[resolution]
  // 若用户已手动编辑并接管完整提示词（override === ''），直接原样展示，一字不加
  if (override === '') return rawPrompt
  const effectiveOverride = override ?? readHintDefault(resolution, ratio)
  if (!rawPrompt.trim()) return rawPrompt
  return appendDoubaoOutputHints(rawPrompt, resolution, ratio, effectiveOverride)
}

/** 构造分镜提示词更新补丁：把用户编辑的完整文本设为正文，同时关闭自动重复追加尾部画质/声音说明 */
export function buildShotPromptUpdatePatch(nextPrompt: string): Record<string, unknown> {
  return {
    prompt: nextPrompt,
    doubaoOutputHintOverrides: {
      auto: '',
      '720p': '',
    },
  }
}

/** 获取标准默认画质与声音要求文本（供放大编辑弹窗「插入默认画质与声音要求」按钮使用） */
export function getStandardDoubaoQualityFooter(ratio = '16:9'): string {
  return defaultDoubaoOutputHints('auto', ratio)
}

/** 拆分资产节点的默认「名称」和「用途」 */
function readDefaultCaptionForAssetNode(assetNode: Node): { defaultName: string; defaultUsage: string } {
  const full = doubaoReferenceNameForNode(assetNode)
  const sep = '；用途：'
  const idx = full.indexOf(sep)
  if (idx >= 0) {
    return {
      defaultName: full.slice(0, idx).trim(),
      defaultUsage: full.slice(idx + sep.length).trim(),
    }
  }
  const d = asRecord(assetNode.data)
  const defaultName = text(d.label) || text(d.assetName) || full || assetNode.id
  const defaultUsage = text(d.stateVersion) || text(d.replicaReferenceDescription)
  return { defaultName, defaultUsage }
}

/** 读取某分镜节点当前发送给豆包的有序「图1~图N」参考图名称与用途明细 */
export function resolveShotReferenceEntries(
  shotId: string,
  nodes: Node[],
  edges: Edge[],
): ShotReferenceCaptionItem[] {
  const shotNode = nodes.find((n) => n.id === shotId)
  if (!shotNode) return []
  const data = asRecord(shotNode.data)
  const descriptions = readReferenceImageDescriptions(data.referenceImageDescriptions)
  const nodeById = new Map(nodes.map((n) => [n.id, n]))

  // 优先走与豆包真实发送完全同源的 buildDoubaoNodeDraft，确保编号与发给豆包 100% 对齐
  let draftCaptions: Array<{ key: string; url: string; label: string; name: string; usage: string }> = []
  try {
    const draft = buildDoubaoNodeDraft(shotId, nodes, edges, doubaoWorkbenchModel)
    draftCaptions = draft.referenceCaptions ?? []
  } catch {
    draftCaptions = []
  }

  // 若某些参考资产尚无成品图（buildDoubaoNodeDraft 仅包含已出图参考），补充未出图但已绑定的资产供用户提前改名/脱敏
  const explicitOrder = Array.isArray(data.upstreamReferenceOrder)
    ? (data.upstreamReferenceOrder as unknown[]).filter((v): v is string => typeof v === 'string')
    : Array.isArray(data.referenceImageNodeIds)
      ? (data.referenceImageNodeIds as unknown[]).filter((v): v is string => typeof v === 'string')
      : []

  const items: ShotReferenceCaptionItem[] = []
  const seenKeys = new Set<string>()

  for (const cap of draftCaptions) {
    const assetNode = nodeById.get(cap.key) ?? null
    const defaults = assetNode
      ? readDefaultCaptionForAssetNode(assetNode)
      : { defaultName: cap.label || cap.name, defaultUsage: '' }
    const directDesc = descriptions[cap.key] ?? descriptions[cap.url]
    const customized = Boolean(
      directDesc &&
        (directDesc.inheritUsage === false ||
          directDesc.name.trim() !== defaults.defaultName ||
          directDesc.usage.trim() !== defaults.defaultUsage),
    )
    items.push({
      index: items.length + 1,
      key: cap.key,
      assetNodeId: assetNode ? assetNode.id : null,
      url: cap.url,
      name: cap.name,
      usage: cap.usage,
      defaultName: defaults.defaultName,
      defaultUsage: defaults.defaultUsage,
      customized,
    })
    seenKeys.add(cap.key)
    if (cap.url) seenKeys.add(cap.url)
  }

  for (const assetId of explicitOrder) {
    if (seenKeys.has(assetId)) continue
    const assetNode = nodeById.get(assetId)
    if (!assetNode) continue
    const url = pickPrimaryImageFromNode(assetNode)
    if (url && seenKeys.has(url)) continue
    const defaults = readDefaultCaptionForAssetNode(assetNode)
    const desc = descriptions[assetId]
    const manual = desc?.inheritUsage === false
    const name = manual
      ? desc.name.trim() || defaults.defaultName
      : desc?.name.trim() || defaults.defaultName
    const usage = manual
      ? desc.usage.trim()
      : desc?.usage.trim() || defaults.defaultUsage
    items.push({
      index: items.length + 1,
      key: assetId,
      assetNodeId: assetId,
      url: url || '',
      name,
      usage,
      defaultName: defaults.defaultName,
      defaultUsage: defaults.defaultUsage,
      customized: Boolean(desc),
    })
    seenKeys.add(assetId)
  }

  return items
}

/** 实时格式化将发送给豆包的「【参考图片对应关系】」开头文本（与豆包发送一字不差） */
export function formatDoubaoReferenceLegendPreview(
  entries: readonly Pick<ShotReferenceCaptionItem, 'name' | 'usage'>[],
): string {
  if (entries.length === 0) return '（当前分镜未绑定参考图，纯文生视频不会附加参考图对应关系）'
  const lines = entries.map((item, idx) => {
    const cleanName = item.name.trim() || `参考图${idx + 1}`
    const cleanUsage = item.usage.trim()
    const combined = cleanUsage ? `${cleanName}；用途：${cleanUsage}` : cleanName
    return `图片${idx + 1}：${sanitizeDoubaoReferenceCaption(combined)}`
  })
  return `生成视频：${DOUBAO_REFERENCE_HEADING}\n${lines.join('\n')}\n${DOUBAO_REFERENCE_FOOTER}`
}
