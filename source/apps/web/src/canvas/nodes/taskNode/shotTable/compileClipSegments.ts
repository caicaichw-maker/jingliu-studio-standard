import type { ShotTableData } from '@tapcanvas/shot-table-protocol'

export type CompiledClipSegment = {
  index: number
  startSeconds: number
  endSeconds: number
  durationSeconds: number
  shotIds: string[]
  shotNos: string[]
}

export type CompileClipSegmentsResult =
  | {
      ok: true
      limitSeconds: number
      totalSeconds: number
      segments: CompiledClipSegment[]
      oversizedShotIds: string[]
    }
  | { ok: false; reason: string }

/** 只认“时长”列，按顺序累加到上限就切段；不缩放、不补秒、不重排镜头。 */
export function parseShotDurationSeconds(value: string | undefined | null): number | null {
  const text = String(value ?? '').trim()
  if (!text) return null
  const match = /^(\d+(?:\.\d+)?)\s*(?:s|秒|secs?|seconds?)?$/iu.exec(text)
  if (!match) return null
  const seconds = Number(match[1])
  return Number.isFinite(seconds) && seconds > 0 ? seconds : null
}

export function compileClipSegments(table: ShotTableData, limitSeconds = 15): CompileClipSegmentsResult {
  const durationColumn = table.columns.find(
    (column) => column.key === 'duration' || column.label === '时长' || /时长|duration/iu.test(column.label),
  )
  if (!durationColumn) return { ok: false, reason: '分镜表缺少“时长”列，无法按 15 秒编译' }
  const shotNoColumn = table.columns.find((column) => /镜号|shot\s*no/iu.test(column.label))

  const shots: Array<{ id: string; no: string; seconds: number }> = []
  for (const [index, row] of table.rows.entries()) {
    const raw = row.values[durationColumn.key]
    const seconds = parseShotDurationSeconds(raw)
    if (seconds === null) {
      return { ok: false, reason: `第 ${index + 1} 行时长无法解析：${String(raw ?? '').trim() || '空值'}` }
    }
    shots.push({
      id: row.shotId || row.id,
      no: shotNoColumn ? String(row.values[shotNoColumn.key] ?? '').trim() : '',
      seconds,
    })
  }
  if (shots.length === 0) return { ok: false, reason: '分镜表没有镜头' }

  const segments: CompiledClipSegment[] = []
  const oversizedShotIds: string[] = []
  let current: CompiledClipSegment | null = null
  let cursor = 0

  for (const shot of shots) {
    if (shot.seconds > limitSeconds) oversizedShotIds.push(shot.no || shot.id)
    if (current && current.durationSeconds + shot.seconds > limitSeconds) {
      segments.push(current)
      current = null
    }
    if (!current) {
      current = {
        index: segments.length + 1,
        startSeconds: cursor,
        endSeconds: cursor,
        durationSeconds: 0,
        shotIds: [],
        shotNos: [],
      }
    }
    current.shotIds.push(shot.id)
    current.shotNos.push(shot.no)
    current.durationSeconds = Number((current.durationSeconds + shot.seconds).toFixed(3))
    cursor = Number((cursor + shot.seconds).toFixed(3))
    current.endSeconds = cursor
  }
  if (current) segments.push(current)

  return { ok: true, limitSeconds, totalSeconds: cursor, segments, oversizedShotIds }
}
