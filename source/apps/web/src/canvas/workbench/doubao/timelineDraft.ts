import { z } from 'zod'
import { canSplitClip, clipTrimAt } from '../../nodes/taskNode/components/composeClipWindow'

const time = z.number().int().nonnegative()
const segmentSchema = z.object({
  id: z.string(), shotId: z.string(), url: z.string().nullable(),
  startUs: time, endUs: time.nullable(),
}).refine(segment => segment.endUs === null || segment.endUs > segment.startUs)
const editSchema = z.object({ segments: z.array(segmentSchema), seen: z.array(z.string()), reordered: z.boolean() })
const draftSchema = z.object({
  version: z.literal(1), edit: editSchema, selected: z.string().nullable(),
  atUs: time, zoom: z.number().min(40).max(160), scroll: z.number().nonnegative(),
})

export type EditSegment = z.infer<typeof segmentSchema>
export type TimelineEdit = z.infer<typeof editSchema>
export type TimelineDraft = z.infer<typeof draftSchema>
export type TimelineShot = { id: string; label: string; url: string | null }
export const emptyTimeline: TimelineDraft = {
  version: 1, edit: { segments: [], seen: [], reordered: false },
  selected: null, atUs: 0, zoom: 72, scroll: 0,
}

export function readTimeline(value: string | null): TimelineDraft {
  return value === null ? emptyTimeline : draftSchema.parse(JSON.parse(value))
}

/** Segments follow the selected shot version without changing edits, order or removed IDs. */
export function reconcileTimeline(edit: TimelineEdit, shots: readonly TimelineShot[]): TimelineEdit {
  const ranks = new Map(shots.map((shot, index) => [shot.id, index]))
  const byId = new Map(shots.map(shot => [shot.id, shot]))
  const known = new Set(edit.seen)
  const added = shots.filter(shot => !known.has(shot.id))
  const segments = edit.segments.map(segment => {
    const url = byId.get(segment.shotId)?.url
    return url && segment.url !== url ? { ...segment, url } : segment
  })
  for (const shot of added) segments.push({ id: 'shot:' + shot.id, shotId: shot.id, url: shot.url, startUs: 0, endUs: null })
  if (!edit.reordered) segments.sort((left, right) =>
    (ranks.get(left.shotId) ?? Number.MAX_SAFE_INTEGER) - (ranks.get(right.shotId) ?? Number.MAX_SAFE_INTEGER))
  return { ...edit, segments, seen: [...edit.seen, ...added.map(shot => shot.id)] }
}

export function trimSegment(segment: EditSegment, duration: number, at: number, side: 'start' | 'end'): EditSegment {
  const end = segment.endUs ?? duration
  const trim = clipTrimAt(duration, segment.startUs, duration - end, at, side)
  return side === 'start' ? { ...segment, startUs: trim, endUs: end } : { ...segment, endUs: duration - trim }
}

export function splitSegment(segment: EditSegment, end: number, at: number, id: string): EditSegment[] {
  if (!canSplitClip(segment.startUs, end, at)) return [segment]
  return [{ ...segment, endUs: at }, { ...segment, id, startUs: at, endUs: end }]
}

export function moveSegment(edit: TimelineEdit, id: string, targetId: string): TimelineEdit {
  const from = edit.segments.findIndex(segment => segment.id === id)
  const to = edit.segments.findIndex(segment => segment.id === targetId)
  if (from < 0 || to < 0 || from === to) return edit
  const segments = [...edit.segments]
  segments.splice(to, 0, ...segments.splice(from, 1))
  return { ...edit, segments, reordered: true }
}
