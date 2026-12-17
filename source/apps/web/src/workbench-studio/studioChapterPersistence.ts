import type { Edge, Node } from '@xyflow/react'
import { ChapterCanvasFlowConflictError } from '../projects/chapterCanvasFlow'

export type StudioGraphSnapshot = {
  nodes: Node[]
  edges: Edge[]
}

export type ResolveChapterInitialGraphInput = {
  chapterFlow: StudioGraphSnapshot
  chapterUpdatedAt?: string | null
  legacyFlow?: StudioGraphSnapshot | null
  legacyUpdatedAt?: string | null
  alreadyMigrated?: boolean
}

export type ResolveChapterInitialGraphResult = {
  /** 写入画布展示的初始节点与连线 */
  initial: StudioGraphSnapshot
  /** 服务端 chapters.canvas_flow 当前已确认的基线，用于保存时的成员差集与冲突重基 */
  baseline: StudioGraphSnapshot
  /** 为 true 时说明存在更新的历史 Studio flows 数据，需要立即回写到 chapters.canvas_flow 完成一次性迁移 */
  needsMigrationSave: boolean
}

function parseIsoMs(value?: string | null): number | null {
  if (!value || typeof value !== 'string') return null
  const ms = Date.parse(value)
  return Number.isFinite(ms) ? ms : null
}

function mergeVideoResultsPreservingLegacyPrimary(
  legacyNode: Node,
  chapterNode: Node,
): Node {
  const legacyData = (legacyNode.data && typeof legacyNode.data === 'object'
    ? legacyNode.data
    : {}) as Record<string, unknown>
  const chapterData = (chapterNode.data && typeof chapterNode.data === 'object'
    ? chapterNode.data
    : {}) as Record<string, unknown>

  const legacyKind = String(legacyData.kind ?? '').toLowerCase()
  const chapterKind = String(chapterData.kind ?? '').toLowerCase()
  if (legacyKind !== 'video' || chapterKind !== 'video') {
    return legacyNode
  }

  const chapterResults = Array.isArray(chapterData.videoResults)
    ? (chapterData.videoResults as Array<Record<string, unknown>>)
    : []
  if (chapterResults.length === 0) return legacyNode

  const legacyResults = Array.isArray(legacyData.videoResults)
    ? (legacyData.videoResults as Array<Record<string, unknown>>)
    : []
  const seenUrls = new Set(
    legacyResults
      .map((item) => (typeof item?.url === 'string' ? item.url.trim() : ''))
      .filter(Boolean),
  )
  const extras = chapterResults.filter((item) => {
    const url = typeof item?.url === 'string' ? item.url.trim() : ''
    return Boolean(url) && !seenUrls.has(url)
  })
  if (extras.length === 0) return legacyNode

  return {
    ...legacyNode,
    data: {
      ...legacyData,
      videoResults: [...legacyResults, ...extras],
    },
  }
}

function mergeLegacyIntoChapter(
  chapterFlow: StudioGraphSnapshot,
  legacyFlow: StudioGraphSnapshot,
): StudioGraphSnapshot {
  const chapterNodeById = new Map(chapterFlow.nodes.map((node) => [node.id, node]))
  const legacyNodeIds = new Set(legacyFlow.nodes.map((node) => node.id))

  const mergedNodes: Node[] = legacyFlow.nodes.map((legacyNode) => {
    const chapterNode = chapterNodeById.get(legacyNode.id)
    return chapterNode
      ? mergeVideoResultsPreservingLegacyPrimary(legacyNode, chapterNode)
      : legacyNode
  })

  for (const chapterNode of chapterFlow.nodes) {
    if (!legacyNodeIds.has(chapterNode.id)) {
      mergedNodes.push(chapterNode)
    }
  }

  const legacyEdgeIds = new Set(legacyFlow.edges.map((edge) => edge.id))
  const mergedEdges: Edge[] = [
    ...legacyFlow.edges,
    ...chapterFlow.edges.filter((edge) => !legacyEdgeIds.has(edge.id)),
  ]

  return { nodes: mergedNodes, edges: mergedEdges }
}

/**
 * 统一章节画布数据源：始终以 chapters.canvas_flow 为权威来源；
 * 仅在检测到早期 Studio 误写进 flows 表的更新历史数据时，执行一次性无损合并并回写到 chapters.canvas_flow。
 */
export function resolveChapterInitialGraph(
  input: ResolveChapterInitialGraphInput,
): ResolveChapterInitialGraphResult {
  const chapterFlow: StudioGraphSnapshot = {
    nodes: Array.isArray(input.chapterFlow.nodes) ? input.chapterFlow.nodes : [],
    edges: Array.isArray(input.chapterFlow.edges) ? input.chapterFlow.edges : [],
  }
  const legacyNodes = Array.isArray(input.legacyFlow?.nodes) ? input.legacyFlow.nodes : []
  const legacyEdges = Array.isArray(input.legacyFlow?.edges) ? input.legacyFlow.edges : []

  if (input.alreadyMigrated || legacyNodes.length === 0) {
    return {
      initial: chapterFlow,
      baseline: chapterFlow,
      needsMigrationSave: false,
    }
  }

  const chapterEmpty = chapterFlow.nodes.length === 0
  const chapterMs = parseIsoMs(input.chapterUpdatedAt)
  const legacyMs = parseIsoMs(input.legacyUpdatedAt)
  const legacyIsNewer = legacyMs !== null && (chapterMs === null || legacyMs > chapterMs)

  if (!chapterEmpty && !legacyIsNewer) {
    return {
      initial: chapterFlow,
      baseline: chapterFlow,
      needsMigrationSave: false,
    }
  }

  const merged = chapterEmpty
    ? { nodes: legacyNodes, edges: legacyEdges }
    : mergeLegacyIntoChapter(chapterFlow, { nodes: legacyNodes, edges: legacyEdges })

  return {
    initial: merged,
    baseline: chapterFlow,
    needsMigrationSave: true,
  }
}

/**
 * 将 putChapterCanvasFlow 抛出的 ChapterCanvasFlowConflictError 适配为 saveWithConflictRebase 可识别的 409 冲突错误。
 */
export function adaptChapterConflictError(error: unknown): unknown {
  if (error instanceof ChapterCanvasFlowConflictError) {
    return Object.assign(error, {
      status: 409,
      code: 'flow_revision_conflict',
    })
  }
  return error
}
