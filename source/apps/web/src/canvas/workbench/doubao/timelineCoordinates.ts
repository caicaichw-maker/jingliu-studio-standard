import { US_PER_SECOND } from '../../nodes/taskNode/components/composeClipWindow'
import type { EditSegment } from './timelineDraft'

export type TimelineSpan = { clip: EditSegment; startUs: number; durationUs: number; index: number }

/** Quick-look time is a source offset; find its retained split and clamp to trims. */
export function locateShotTime(clips:EditSegment[],shotId:string,seconds:number|undefined,endOf:(clip:EditSegment)=>number) {
  const candidates=clips.filter(clip=>clip.shotId===shotId)
  if(!candidates.length)return null
  const time=seconds!==undefined&&Number.isFinite(seconds)?Math.max(0,Math.round(seconds*US_PER_SECOND)):null
  const clip=time===null?candidates[0]:candidates.find(clip=>clip.startUs<=time&&endOf(clip)>time)||candidates.reduce((best,clip)=>{
    const distance=(candidate:EditSegment)=>Math.max(candidate.startUs-time,time-endOf(candidate),0)
    return distance(clip)<distance(best)?clip:best
  })
  return {clip,atUs:time===null?clip.startUs:Math.max(clip.startUs,Math.min(endOf(clip)||time,time))}
}

export function zoomScroll(headUs: number, oldZoom: number, newZoom: number, scroll: number, width: number): number {
  const oldX = headUs * oldZoom / US_PER_SECOND + 12
  const anchor = Math.max(24, Math.min(Math.max(24, width - 24), oldX - scroll))
  return Math.max(0, headUs * newZoom / US_PER_SECOND + 12 - anchor)
}

export function timelineSpans(clips: EditSegment[], duration: (clip: EditSegment) => number): TimelineSpan[] {
  let cursor = 0
  return clips.map((clip, index) => {
    const durationUs = Math.max(0, duration(clip))
    const span = { clip, startUs: cursor, durationUs, index }
    cursor += durationUs
    return span
  })
}

export function timelineHit(spans: TimelineSpan[], time: number) {
  const known = spans.filter(span => span.durationUs > 0)
  const span = known.find(value => time < value.startUs + value.durationUs) ?? known.at(-1)
  return span ? { clip: span.clip, atUs: span.clip.startUs + Math.min(span.durationUs, Math.max(0, time - span.startUs)) } : null
}

export function timelineTime(us: number, precise = false): string {
  const ms = Math.max(0, Math.floor(us / 1000))
  const s = Math.floor(ms / 1000)
  const pair = (value: number) => String(value).padStart(2, '0')
  const hours = Math.floor(s / 3600)
  return (hours ? pair(hours) + ':' : '') + pair(hours ? Math.floor(s / 60) % 60 : Math.floor(s / 60))
    + ':' + pair(s % 60) + (precise ? '.' + String(ms % 1000).padStart(3, '0') : '')
}

/** Match the 30 fps project timebase used by the Jianying draft exporter. */
export function timelineTimecode(us: number): string {
  const frames = Math.max(0, Math.floor(us * 30 / US_PER_SECOND))
  const seconds = Math.floor(frames / 30)
  return [Math.floor(seconds / 3600), Math.floor(seconds / 60) % 60, seconds % 60, frames % 30]
    .map(value => String(value).padStart(2, '0')).join(':')
}

export function rulerStep(zoom: number, total: number): number {
  const minimum = Math.max(72 / zoom, total / US_PER_SECOND / 1200)
  return ([0.5, 1, 2, 5, 10, 15, 30, 60, 120, 300, 600].find(step => step >= minimum)
    ?? Math.ceil(minimum / 600) * 600) * US_PER_SECOND
}
