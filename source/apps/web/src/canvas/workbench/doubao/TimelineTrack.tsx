import { useRef, useState, type PointerEvent, type RefObject } from 'react'
import { US_PER_SECOND } from '../../nodes/taskNode/components/composeClipWindow'
import { rulerStep, timelineTime, timelineTimecode, type TimelineSpan } from './timelineCoordinates'
import { WorkbenchFrames } from './workbenchFrames'
import type { EditSegment } from './timelineDraft'

type Props = {
  spans: TimelineSpan[]
  head: Readonly<{ current: number }>
  marker: RefObject<HTMLDivElement>
  ruler: RefObject<HTMLDivElement>
  playing: boolean
  total: number
  zoom: number
  selected?: string
  preview: EditSegment | null
  scroll: RefObject<HTMLDivElement>
  title: (clip: EditSegment) => string
  caption: (clip: EditSegment) => string
  onScroll: (x: number) => void
  onSeek: (at: number, commit: boolean) => void
  onSelect: (clip: EditSegment) => void
  onMove: (id: string, target: string) => void
  onTrim: (clip: EditSegment, side: 'start' | 'end', delta: number, commit: boolean) => void
  onCancelTrim: () => void
}

export function TimelineTrack({ spans, preview, head, marker, ruler, playing, total, zoom, selected, scroll, title, caption, onScroll, onSeek, onSelect, onMove, onTrim, onCancelTrim }: Props) {
  const scale = zoom / US_PER_SECOND
  const drag = useRef<string | null>(null)
  const [dropTarget, setDropTarget] = useState<string | null>(null)
  const scrub = useRef<number | null>(null)
  const trim = useRef<{ clip: EditSegment; side: 'start' | 'end'; pointer: number; x: number; endUs: number; width: number } | null>(null)
  const axis = useRef<HTMLDivElement>(null)
  const step = rulerStep(zoom, total)
  const ticks = Array.from({ length: Math.floor(total / step) + 1 }, (_, i) => i * step)
  const minorTicks = Array.from({ length: Math.floor(total / (step / 5)) + 1 }, (_, i) => i)
    .filter(index => index % 5 !== 0).map(index => index * step / 5)

  function point(event: PointerEvent) {
    return Math.round(Math.max(0, Math.min(total, (event.clientX - (axis.current?.getBoundingClientRect().left ?? event.clientX)) / scale)))
  }
  function scrubStart(event: PointerEvent<HTMLDivElement>) {
    if (event.button !== 0 || !total) return
    scrub.current = event.pointerId
    event.currentTarget.focus()
    event.currentTarget.setPointerCapture(event.pointerId)
    onSeek(point(event), false)
  }
  function trimStart(event: PointerEvent<HTMLButtonElement>, clip: EditSegment, side: 'start' | 'end', durationUs: number) {
    if (event.button !== 0) return
    event.stopPropagation()
    trim.current = { clip, side, pointer: event.pointerId, x: event.clientX, endUs: clip.startUs + durationUs, width: durationUs * scale }
    event.currentTarget.setPointerCapture(event.pointerId)
    onTrim(clip, side, 0, false)
  }
  function trimMove(event: PointerEvent<HTMLButtonElement>, commit: boolean) {
    const gesture = trim.current
    if (!gesture || gesture.pointer !== event.pointerId) return
    if (commit) trim.current = null
    let delta = Math.round((event.clientX - gesture.x) / scale)
    const span = spans.find(item => item.clip.id === gesture.clip.id)
    const edge = span ? span.startUs + (gesture.side === 'end' ? span.durationUs : 0) : 0
    if (!event.altKey) {
      const snap = [0, head.current - edge].find(value => Math.abs((delta - value) * scale) < 6)
      if (snap !== undefined) delta = snap
    }
    onTrim(gesture.clip, gesture.side, delta, commit)
  }

  return <>
    <div className="dw-axis-scroll" ref={scroll} onScroll={event => onScroll(event.currentTarget.scrollLeft)}>
      <div className="dw-axis" ref={axis} style={{ width: Math.max(1, total * scale) }}>
        <div className="dw-ruler" ref={ruler} role="slider" tabIndex={0} aria-label="成片播放头" aria-valuemin={0} aria-valuemax={total / US_PER_SECOND}
          onPointerDown={scrubStart} onPointerMove={event => { if (scrub.current === event.pointerId) onSeek(point(event), false) }}
          onPointerUp={event => { if (scrub.current === event.pointerId) { scrub.current = null; onSeek(point(event), true) } }}
          onPointerCancel={() => { scrub.current = null; onSeek(head.current, true) }}
          onKeyDown={event => {
            const delta = event.shiftKey ? US_PER_SECOND : 33_333
            const next = { ArrowLeft: head.current - delta, ArrowRight: head.current + delta, Home: 0, End: total }[event.key]
            if (next !== undefined) { event.preventDefault(); onSeek(Math.max(0, Math.min(total, next)), true) }
          }}>
          {ticks.map(tick => <span className="dw-tick" key={tick} style={{ left: tick * scale }}>{timelineTime(tick, step < US_PER_SECOND).replace(/\.000$/, '').replace(/(\.\d)00$/, '$1')}</span>)}
          {minorTicks.map(tick => <i className="dw-minor-tick" key={tick} style={{ left: tick * scale }}/>)}
          <span className="dw-ruler-end" style={{ left: total * scale }}/>
        </div>
        <div className="dw-frame-track" aria-label="成片视频轨道">
          {spans.filter(span => span.durationUs > 0).map(({ clip, startUs, durationUs, index }) => {
            const width = durationUs * scale
            const gesture = trim.current?.clip.id === clip.id ? trim.current : null
            const frameStart = gesture?.clip.startUs ?? clip.startUs
            const frameEnd = gesture?.endUs ?? clip.startUs + durationUs
            const frameCount = Math.max(1, Math.min(9, Math.ceil((gesture?.width ?? width) / 68)))
            const trimmed = preview?.id === clip.id ? preview : clip
            const offset = trimmed.startUs - clip.startUs
            const displayWidth = (trimmed.endUs ?? frameEnd) - trimmed.startUs
            return <div className="dw-track-clip" data-focused={clip.id === selected} key={clip.id}
              data-drop={dropTarget === clip.id ? (spans.findIndex(item => item.clip.id === drag.current) < index ? 'after' : 'before') : undefined}
              style={{ left: (startUs + offset) * scale, width: displayWidth * scale }}>
              <button type="button" className="dw-track-select" draggable aria-pressed={clip.id === selected} title={title(clip)}
                aria-label={`分镜 ${caption(clip)}`} onClick={() => onSelect(clip)}
                onDragStart={event => { drag.current = clip.id; event.dataTransfer.effectAllowed = 'move'; event.dataTransfer.setData('text/plain', clip.id) }}
                onDragEnd={() => { drag.current = null; setDropTarget(null) }}
                onDragOver={event => { if (drag.current && drag.current !== clip.id) { event.preventDefault(); setDropTarget(clip.id) } }}
                onDragLeave={() => setDropTarget(null)}
                onDrop={event => { event.preventDefault(); if (drag.current) onMove(drag.current, clip.id); drag.current = null; setDropTarget(null) }}>
                <span className="dw-clip-caption"><span>{caption(clip)}</span><time>{timelineTimecode(displayWidth)}</time></span>
                <WorkbenchFrames url={clip.url} start={frameStart} end={frameEnd} count={frameCount} tiled deferNew={playing}/>
              </button>
              {clip.id === selected && (['start', 'end'] as const).map(side => {
                const label = side === 'start' ? '拖动裁剪片段开头' : '拖动裁剪片段结尾'
                return <button type="button" className="dw-trim-handle" data-side={side} key={side} aria-label={label} title={label}
                  onPointerDown={event => trimStart(event, clip, side, durationUs)} onPointerMove={event => trimMove(event, false)}
                  onPointerUp={event => trimMove(event, true)} onLostPointerCapture={() => { if (trim.current) { trim.current = null; onCancelTrim() } }}
                  onKeyDown={event => {
                    if (!['ArrowLeft', 'ArrowRight'].includes(event.key)) return
                    event.preventDefault()
                    onTrim(clip, side, event.key === 'ArrowLeft' ? -33_333 : 33_333, true)
                  }}/>
              })}
              {gesture && <output className="dw-trim-readout">{timelineTimecode(trimmed.startUs)} — {timelineTimecode(trimmed.endUs ?? frameEnd)}</output>}
            </div>
          })}
        </div>
        {!!total && <div className="dw-global-head" ref={marker} aria-hidden="true" style={{ left: 0 }}/>}
      </div>
    </div>
    {spans.some(span => !span.durationUs) && <div className="dw-pending-track"><span>时长待定</span>
      {spans.filter(span => !span.durationUs).map(({ clip }) =>
        <button type="button" key={clip.id} aria-pressed={clip.id === selected} title={title(clip)} onClick={() => onSelect(clip)}
          draggable onDragStart={event => { drag.current = clip.id; event.dataTransfer.setData('text/plain', clip.id) }}
          onDragEnd={() => { drag.current = null }} onDragOver={event => { if (drag.current) event.preventDefault() }}
          onDrop={event => { event.preventDefault(); if (drag.current) onMove(drag.current, clip.id); drag.current = null }}>
          {caption(clip)}
        </button>)}
    </div>}
  </>
}
