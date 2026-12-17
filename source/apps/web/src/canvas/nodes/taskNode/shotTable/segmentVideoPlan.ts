import type { ShotTableData } from '@tapcanvas/shot-table-protocol'
import { compileClipSegments, type CompiledClipSegment } from './compileClipSegments'

export type SegmentVideoPlan = {
  segmentKey: string
  index: number
  label: string
  prompt: string
  durationSeconds: number
  shotNos: string[]
  assetNodeIds: string[]
}

type RowLike = { id?: string; shotId?: string; values?: Record<string, string> }

function readColumnKey(table: ShotTableData, matcher: RegExp): string | null {
  const column = table.columns.find((item) => matcher.test(item.key) || matcher.test(item.label))
  return column ? column.key : null
}

/** 每个生成段一句完整视频提示词：镜头顺序 + 时间 + 画面，台词单独补一行，资产去重。 */
export function buildSegmentPrompt(
  table: ShotTableData,
  segment: CompiledClipSegment,
  dialogueByShot: Map<string, string>,
): string {
  const promptKey = readColumnKey(table, /提示词|prompt/iu) ?? 'prompt'
  const shotNoKey = readColumnKey(table, /镜号|shot\s*no/iu)
  const rows = (table.rows as RowLike[]).filter((row) => {
    const id = row.shotId || row.id || ''
    return segment.shotIds.includes(id)
  })
  const lines: string[] = []
  let cursor = segment.startSeconds
  for (const row of rows) {
    const values = row.values || {}
    const shotNo = shotNoKey ? String(values[shotNoKey] ?? '').trim() : String(row.shotId ?? '')
    const duration = Number.parseFloat(String(values[readColumnKey(table, /时长|duration/iu) ?? ''] ?? '')) || 0
    const next = Number((cursor + duration).toFixed(2))
    const body = String(values[promptKey] ?? '').trim()
    lines.push(`[${cursor}s–${next}s] 镜${shotNo}：${body}`)
    cursor = next
  }
  const dialogue = segment.shotIds
    .map((id) => dialogueByShot.get(id))
    .filter((line): line is string => Boolean(line && line.trim()))
  if (dialogue.length) lines.push(`台词（逐字保留）：${dialogue.join(' / ')}`)
  return lines.join('\n')
}

export function planSegmentVideos(input: {
  table: ShotTableData
  shotTableNodeId: string
  aspect?: string
  existingSegmentKeys?: Iterable<string>
}): SegmentVideoPlan[] {
  const compiled = compileClipSegments(input.table)
  if (!compiled.ok) return []
  const existing = new Set(input.existingSegmentKeys || [])
  const dialogueKey = readColumnKey(input.table, /台词|对白|dialogue/iu)
  const dialogueByShot = new Map<string, string>()
  if (dialogueKey) {
    for (const row of input.table.rows as RowLike[]) {
      const id = row.shotId || row.id || ''
      const text = String(row.values?.[dialogueKey] ?? '').trim()
      if (id && text && !/^[（(]?无对白[）)]?$/u.test(text)) dialogueByShot.set(id, text)
    }
  }
  const referenceKey = readColumnKey(input.table, /参考|引用|reference/iu)
  const assetsByShot = new Map<string, string[]>()
  if (referenceKey) {
    for (const row of input.table.rows as RowLike[]) {
      const id = row.shotId || row.id || ''
      const raw = String(row.values?.[referenceKey] ?? '')
      const ids = raw.split(/[,，、;；\s]+/u).map((item) => item.trim()).filter(Boolean)
      if (id && ids.length) assetsByShot.set(id, ids)
    }
  }

  return compiled.segments
    .map((segment) => {
      const segmentKey = `${input.shotTableNodeId}:${segment.index}`
      const assetNodeIds = [...new Set(segment.shotIds.flatMap((id) => assetsByShot.get(id) || []))]
      return {
        segmentKey,
        index: segment.index,
        label: `生成段 ${segment.index}（${segment.durationSeconds}s）`,
        prompt: buildSegmentPrompt(input.table, segment, dialogueByShot),
        durationSeconds: segment.durationSeconds,
        shotNos: segment.shotNos,
        assetNodeIds,
      }
    })
    .filter((plan) => plan.prompt.trim().length > 0 && !existing.has(plan.segmentKey))
}
