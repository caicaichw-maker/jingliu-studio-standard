import { exportTimeline } from './exportTimeline'
import { isDoubaoCanvasCurrent } from '../../../ui/doubao/doubaoCanvasScope'
import { registerTimelineGuard, useWorkbenchWindow } from '../detachedWorkbench'
import React, { useEffect, useId, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { IconArrowLeft, IconArrowRight, IconArrowBackUp, IconArrowForwardUp, IconPlayerPause, IconPlayerPlay, IconScissors, IconMovie, IconDots,
  IconPlayerTrackPrev, IconPlayerTrackNext, IconTrash, IconTimeline, IconVolume, IconVolumeOff, IconZoomIn, IconZoomOut } from '@tabler/icons-react'
import { canSplitClip, US_PER_SECOND } from '../../nodes/taskNode/components/composeClipWindow'
import type { JianyingReceipt, JianyingTimelineClip } from '../../../ui/desktop-media/desktopMediaApi'
import type { VideoCanvasScope } from '../../../../../../packages/schemas/video-generation'
import { moveSegment, splitSegment, trimSegment, type EditSegment, type TimelineShot } from './timelineDraft'
import { useTimelineDraft } from './useTimelineDraft'
import { useTimelineMedia } from './useTimelineMedia'
import { useTimelinePlayback } from './useTimelinePlayback'
import { TimelineTrack } from './TimelineTrack'
import {createShotCaption} from './shotCaption'
import { timelineHit, timelineSpans, timelineTime, timelineTimecode, zoomScroll, locateShotTime } from './timelineCoordinates'
import { JianyingExportResult, WorkbenchDialog } from './WorkbenchDialog'

type Props = {
  active: boolean
  shown: boolean
  scope: VideoCanvasScope | null
  shots: TimelineShot[]
  referenceShotIds?:readonly string[]
  exportSlot: HTMLElement | null
  onActiveShot?: (shotId:string)=>void
  onShow: () => Promise<void>
  onResize: React.PointerEventHandler<HTMLDivElement>
  onResizeKey: React.KeyboardEventHandler<HTMLDivElement>
  height: number
  locate: { shotId: string; count: number; seconds?:number } | null
}

const seconds = (us: number) => (us / US_PER_SECOND).toFixed(2) + ' 秒'

function Tool({ label, icon: Icon, disabled, onClick }: {
  label: string; icon: typeof IconScissors; disabled?: boolean; onClick: () => void
}) {
  return <span className="dw-tool-wrap" data-tip={label}>
    <button type="button" className="dw-icon-tool" aria-label={label} title={label} disabled={disabled} onClick={onClick}><Icon size={17}/></button>
  </span>
}

export function WorkbenchTimeline({ active, shown, scope, shots, referenceShotIds=[], exportSlot, onActiveShot, onShow, onResize, onResizeKey, height, locate }: Props) {
  const key = scope ? 'ming.workbench.timeline.v1:' + JSON.stringify([scope.projectId, scope.kind, scope.canvasId]) : null
  const session = useTimelineDraft(key, shots)
  const display = useWorkbenchWindow()
  const latestSession = useRef(session)
  latestSession.current = session
  useLayoutEffect(() => {
    if (!key) return
    return registerTimelineGuard({
      flush: () => latestSession.current.flushPending(),
      text: () => JSON.stringify(latestSession.current.draft.current, null, 2),
    })
  }, [key])
  const { value } = session
  const referenceIds=new Set(referenceShotIds)
  // Keep old reference segments in the saved draft, outside the edit/play/export view.
  const segments=value.edit.segments.filter(clip=>!referenceIds.has(clip.shotId))
  const caption=createShotCaption(shots)
  const shotById = new Map(shots.map(shot => [shot.id, shot]))
  const { info, retry } = useTimelineMedia([...segments.map(clip => clip.url), ...shots.map(shot => shot.url)].flatMap(url => url ? [url] : []), active)
  const [notice, setNotice] = useState('')
  const [previewMounted, setPreviewMounted] = useState(shown)
  const previewFilterId = useId()
  const [trackSelection, setTrackSelection] = useState<string>()
  const [skip, setSkip] = useState(false)
  const [receipt, setReceipt] = useState<JianyingReceipt | null>(null)
  const [omitted, setOmitted] = useState<string[]>([])
  const [confirming, setConfirming] = useState(false)
  const [exporting, setExporting] = useState(false)
  const exportLock = useRef(false)
  const exportButton = useRef<HTMLButtonElement>(null)
  const cut = useRef<{ lastId: string; stopUs: number } | null>(null)
  const scroll = useRef<HTMLDivElement>(null)
  const elapsed = useRef<HTMLTimeElement>(null)
  const marker = useRef<HTMLDivElement>(null)
  const ruler = useRef<HTMLDivElement>(null)
  const liveHead = useRef(0)
  const pendingZoomScroll = useRef<number | null>(null)
  const appliedLocate = useRef<Props['locate']>(null)
  const [muted, setMuted] = useState(false)
  const [trimPreview, setTrimPreview] = useState<EditSegment | null>(null)
  const selected = segments.find(clip => clip.id === value.selected) ?? segments[0]
  useEffect(()=>{if(shown && selected)onActiveShot?.(selected.shotId)},[shown,selected?.shotId,onActiveShot])
  const selectedIndex = segments.indexOf(selected)
  const title = (clip: EditSegment) => shotById.get(clip.shotId)?.label || '已移除的画布分镜'
  const sourceDuration = (clip: EditSegment) => clip.url ? info[clip.url]?.durationUs || 0 : 0
  const endOf = (clip: EditSegment) => clip.endUs ?? sourceDuration(clip)
  const canPlay = (clip: EditSegment) => sourceDuration(clip) > clip.startUs && endOf(clip) <= sourceDuration(clip)
  const ready = Boolean(selected && canPlay(selected))
  const upcoming = segments.slice(selectedIndex + 1).find(clip => !skip || canPlay(clip))
  const previewUrl = previewMounted && ready ? selected?.url : null
  const nextUrl = shown && upcoming?.url !== previewUrl ? upcoming?.url : null
  const savedAt = selected ? Math.max(selected.startUs, Math.min(endOf(selected) || selected.startUs, value.atUs)) : 0

  const playback = useTimelinePlayback({
    active: active && shown && previewMounted, url: ready ? selected?.url ?? null : null, segmentId: selected?.id,
    startUs: selected?.startUs ?? 0, endUs: selected ? (cut.current?.lastId === selected.id ? cut.current.stopUs : endOf(selected)) : 0, atUs: savedAt,
    onStop: atUs => session.update({ ...session.draft.current, atUs }),
    onBoundary: advance,
    onFrame: atUs => drawClock(atUs, true),
  })

  function seek(clip: EditSegment, atUs = clip.startUs, persist = true) {
    const player = playback.ref.current
    if (clip.id !== selected?.id || (player && Math.abs(player.currentTime * US_PER_SECOND - atUs) > 1000)) playback.holdFrame()
    session.update({ ...session.draft.current, selected: clip.id, atUs }, persist)
  }

  function stopAt(clip: EditSegment, atUs: number) {
    cut.current = null
    playback.stop()
    seek(clip, atUs)
  }

  function advance() {
    if (!selected) return
    if (cut.current?.lastId === selected.id) {
      stopAt(selected, cut.current.stopUs)
      return
    }
    let next: EditSegment | undefined = segments[selectedIndex + 1]
    if (skip && !cut.current) next = segments.slice(selectedIndex + 1).find(canPlay)
    if (!next) {
      stopAt(selected, endOf(selected))
      return
    }
    if (!canPlay(next)) {
      stopAt(next, next.startUs)
      setNotice('播放已暂停，分镜“' + title(next) + '”尚无可播放视频。')
      return
    }
    seek(next)
  }

  useLayoutEffect(() => {
    setPreviewMounted(shown)
    if (!shown) {
      setTrackSelection(undefined)
      cut.current = null
      playback.stop()
      return
    }
    if (scroll.current) scroll.current.scrollLeft = session.draft.current.scroll
    // Preserve the cursor and scroll when the native browser owns the center.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shown])

  useEffect(() => {
    window.addEventListener('pagehide', playback.stop)
    return () => window.removeEventListener('pagehide', playback.stop)
  }, [playback.stop])

  useLayoutEffect(() => {
    if (!locate || !shown || appliedLocate.current === locate) return
    appliedLocate.current = locate
    const hit = locateShotTime(segments,locate.shotId,locate.seconds,endOf)
    if (!hit) { setNotice('这个分镜已从当前时间线移除。'); return }
    setTrackSelection(undefined)
    setNotice('')
    playback.stop()
    cut.current = null
    seek(hit.clip,hit.atUs)
    if (scroll.current) {
      const span = timelineSpans(segments, clip => Math.max(0, endOf(clip) - clip.startUs)).find(value => value.clip.id === hit.clip.id)
      if (span) scroll.current.scrollLeft = Math.max(0, (span.startUs + hit.atUs - hit.clip.startUs) * value.zoom / US_PER_SECOND + 12 - scroll.current.clientWidth * .35)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [locate, shown])

  function play() {
    setNotice('')
    if (playback.playing) { cut.current = null; playback.stop(); return }
    if (!selected) return
    const first = ready ? selected : skip ? segments.slice(selectedIndex).find(canPlay) : undefined
    if (!first) { setNotice('当前片段尚无可播放视频。'); return }
    setTrackSelection(undefined)
    seek(first, first === selected && savedAt < endOf(first) ? savedAt : first.startUs)
    playback.start()
  }

  function checkJoin() {
    const left = segments[selectedIndex - 1]
    if (!selected || !left || !canPlay(left) || !canPlay(selected)) return
    setTrackSelection(undefined)
    playback.stop()
    cut.current = { lastId: selected.id, stopUs: Math.min(endOf(selected), selected.startUs + 2 * US_PER_SECOND) }
    seek(left, Math.max(left.startUs, endOf(left) - 2 * US_PER_SECOND))
    playback.start()
  }

  function edit(replacements: EditSegment[], atUs = savedAt) {
    if (!selected) return
    playback.stop()
    cut.current = null
    const next = [...value.edit.segments]
    next.splice(next.findIndex(clip=>clip.id===selected.id), 1, ...replacements)
    if (trackSelection === selected.id && !replacements.some(clip => clip.id === selected.id)) setTrackSelection(undefined)
    const visibleNext=next.filter(clip=>!referenceIds.has(clip.shotId))
    const focus = visibleNext[Math.min(selectedIndex, visibleNext.length - 1)]
    session.change({ ...value.edit, segments: next }, {
      selected: focus?.id ?? null,
      atUs: focus?.id === selected.id ? Math.max(focus.startUs, Math.min(endOf(focus), atUs)) : focus?.startUs ?? 0,
    })
  }

  function reorder(id: string, target: string) {
    playback.stop()
    cut.current = null
    session.change(moveSegment(value.edit, id, target))
  }

  const candidate = selected && shotById.get(selected.shotId)?.url
  const replacement = candidate && candidate !== selected?.url ? candidate : null
  const replacementDuration = replacement ? info[replacement]?.durationUs || 0 : 0
  const shortened = Boolean(selected?.endUs && replacementDuration > 0 && selected.endUs > replacementDuration)

  const excluded = segments.flatMap(clip => {
    const shot = shotById.get(clip.shotId)
    const reason = !shot ? '画布分镜已移除' : !clip.url ? '视频待生成' : shot.url !== clip.url ? '视频版本待确认'
      : !canPlay(clip) ? info[clip.url]?.error || '时长尚未确认或区间超出源视频'
      : !/^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?\/assets\/local\//.test(clip.url) ? '素材尚未归档到本机' : ''
    return reason ? [{ id: clip.id, label: caption(clip) + ' · ' + reason }] : []
  })
  const excludedIds = new Set(excluded.map(item => item.id))
  const spans = timelineSpans(segments, clip => canPlay(clip) ? endOf(clip) - clip.startUs : 0)
  const currentSpan = spans.find(span => span.clip.id === selected?.id)
  const gaps = segments.filter(clip => !canPlay(clip)).map(title)
  const total = spans.reduce((sum, span) => sum + span.durationUs, 0)

  function changeZoom(zoom: number) {
    const element = scroll.current
    const nextScroll = element ? zoomScroll(liveHead.current, value.zoom, zoom, element.scrollLeft, element.clientWidth) : session.draft.current.scroll
    pendingZoomScroll.current = nextScroll
    session.update({ ...session.draft.current, zoom, scroll: nextScroll })
  }

  useLayoutEffect(() => {
    if (scroll.current && pendingZoomScroll.current !== null) {
      scroll.current.scrollLeft = pendingZoomScroll.current
      pendingZoomScroll.current = null
    }
  }, [value.zoom])

  useEffect(() => {
    if (!shown || confirming || receipt) return
    function onSpace(event: KeyboardEvent) {
      if ((event.code !== 'Space' && event.key !== ' ') || event.isComposing || event.ctrlKey || event.altKey || event.metaKey || event.shiftKey) return
      const target = event.target
      if (target && 'closest' in target && (target as Element).closest('summary,.dw-review-more,.dw-review-transport button,.dw-review-join,input,select,textarea,[contenteditable]:not([contenteditable=false]),[role=textbox],[role=combobox],[role=listbox],dialog,[role=dialog]')) return
      if ([...display.document.querySelectorAll('dialog[open],[role=dialog][aria-modal=true]')].some(node =>
        !node.closest('[inert],[hidden],[aria-hidden=true]') && node.getClientRects().length)) return
      event.preventDefault()
      if (!event.repeat) play()
    }
    display.addEventListener('keydown', onSpace, true)
    return () => display.removeEventListener('keydown', onSpace, true)
  })

  // Updating React state here would reconcile the ruler ticks and every filmstrip tile on each frame.
  function drawClock(atUs: number, follow: boolean) {
    const head = currentSpan ? currentSpan.startUs + Math.min(currentSpan.durationUs, Math.max(0, atUs - currentSpan.clip.startUs)) : 0
    liveHead.current = head
    const position = head * value.zoom / US_PER_SECOND
    if (marker.current) marker.current.style.transform = `translateX(${position}px)`
    const time = timelineTimecode(head)
    if (elapsed.current && elapsed.current.textContent !== time) elapsed.current.textContent = time
    ruler.current?.setAttribute('aria-valuenow', String(Math.round(head / 1000) / 1000))
    ruler.current?.setAttribute('aria-valuetext', timelineTime(head, true))
    const element = scroll.current
    if (!shown || !follow || !element || !element.clientWidth) return
    const x = position + 12
    if (x < element.scrollLeft) element.scrollLeft = Math.max(0, x - 18)
    else if (x > element.scrollLeft + element.clientWidth - 18) element.scrollLeft = x - element.clientWidth + 18
  }
  useLayoutEffect(() => {
    drawClock(savedAt, false)
  }, [selected?.id, savedAt, shown, playback.playing, playback.playing ? null : currentSpan?.startUs,
    playback.playing ? null : currentSpan?.durationUs, playback.playing ? null : value.zoom])

  function seekTimeline(at: number, commit: boolean) {
    const point = timelineHit(spans, at)
    if (!point) return
    setTrackSelection(undefined)
    cut.current = null
    if (playback.playing) playback.stop()
    setNotice('')
    seek(point.clip, point.atUs, commit)
  }

  function selectTrackClip(clip: EditSegment) {
    cut.current = null
    playback.stop()
    setNotice('')
    setTrackSelection(clip.id)
    seek(clip)
  }

  function stepTo(index: number) {
    const span = spans[index]
    if (!span) return
    selectTrackClip(span.clip)
    const view = scroll.current
    if (view && view.clientWidth) {
      const x = span.startUs * value.zoom / US_PER_SECOND + 12
      if (x < view.scrollLeft || x > view.scrollLeft + view.clientWidth - 18) view.scrollLeft = Math.max(0, x - 18)
    }
  }

  function trimDrag(clip: EditSegment, side: 'start' | 'end', delta: number, commit: boolean) {
    if (playback.playing) playback.stop()
    cut.current = null
    const duration = sourceDuration(clip)
    const end = endOf(clip)
    const minimum = Math.min(100_000, end - clip.startUs)
    const next = side === 'start'
      ? { ...clip, startUs: Math.max(0, Math.min(end - minimum, clip.startUs + delta)) }
      : { ...clip, endUs: Math.min(duration, Math.max(clip.startUs + minimum, end + delta)) }
    if (!commit) { setTrimPreview(next); return }
    setTrimPreview(null)
    if (next.startUs === clip.startUs && (next.endUs ?? duration) === end) return
    session.change({ ...value.edit, segments: value.edit.segments.map(item => item.id === clip.id ? next : item) }, {
      selected: next.id, atUs: Math.min(next.endUs ?? duration, Math.max(next.startUs, savedAt)),
    })
  }

  async function runExport(onlyReady = false) {
    if (!scope || !isDoubaoCanvasCurrent(scope) || exportLock.current) return
    cut.current = null
    playback.stop()
    if (excluded.length && !onlyReady) { setConfirming(true); return }
    const clips: JianyingTimelineClip[] = segments.flatMap(clip => clip.url && !excludedIds.has(clip.id)
      ? [{ id: clip.shotId, instanceId: clip.id, url: clip.url, startUs: clip.startUs, durationUs: endOf(clip) - clip.startUs }] : [])
    if (!clips.length || !session.save()) return
    exportLock.current = true
    setConfirming(false)
    setExporting(true)
    setReceipt(null)
    setOmitted([])
    setNotice('')
    try {
      const result = await exportTimeline(scope, clips)
      if (result) { setReceipt(result); setOmitted(excluded.map(item => item.label)) }
    } catch (failure) {
      setNotice(failure instanceof Error ? failure.message : String(failure))
    } finally {
      exportLock.current = false
      setExporting(false)
    }
  }

  return <>
    {exportSlot && createPortal(window.independentJingliu
      ? <button className="dw-primary" type="button" disabled={!scope} onClick={()=>{if(scope)void window.independentJingliu?.edit(scope).catch(e=>display.alert(String(e)))}}>回画布导出剪映草稿</button>
      : <button ref={exportButton} className="dw-primary" type="button" disabled={!scope || !segments.length || exporting} onClick={() => void (shown ? runExport() : onShow().then(() => runExport()))}>{exporting ? '正在导出…' : '导出剪映草稿'}</button>, exportSlot)}
    <section className="dw-editor" aria-label="分镜审片" hidden={!shown}
      onPointerDownCapture={event => { event.currentTarget.dataset.focusInput = 'pointer' }}
      onKeyDownCapture={event => {
        if (event.key === 'Tab' || event.key.startsWith('Arrow')) event.currentTarget.dataset.focusInput = 'keyboard'
      }}>
      <div className="dw-preview-panel">
        <header className="dw-editor-heading"><IconMovie size={17} aria-hidden="true"/><strong>分镜审片</strong><span title={selected && caption(selected)}>{selected ? caption(selected) : '当前画布'}</span><span className="dw-editor-duration">{segments.length - gaps.length} / {segments.length} 段可播放</span></header>
        <div className="dw-preview-stage" style={{ '--dw-preview-filter': `url("#${previewFilterId}")` } as React.CSSProperties}>
          {previewMounted && <svg className="dw-preview-filter" width="0" height="0" aria-hidden="true" focusable="false">
            <defs>
              <filter id={previewFilterId} x="0%" y="0%" width="100%" height="100%" colorInterpolationFilters="sRGB">
                {/* A mild, zero-bias edge correction for the scaled preview. */}
                <feConvolveMatrix order="3" kernelMatrix="0 -0.03 0 -0.03 1.12 -0.03 0 -0.03 0" edgeMode="duplicate" preserveAlpha="true" />
              </filter>
            </defs>
          </svg>}
          <canvas ref={playback.transition} className="dw-transition-frame" hidden/>
          {[previewUrl, nextUrl].map(url => url && <video key={url} ref={url === previewUrl ? playback.ref : undefined}
            hidden={url !== previewUrl} src={url} playsInline muted={url !== previewUrl || muted} preload="auto"
            aria-hidden={url !== previewUrl || undefined} aria-label={url === previewUrl ? '成片预览播放器' : undefined}/>)}
          {!previewUrl &&
            <div className="dw-preview-empty"><IconMovie size={28}/><strong>{selected ? (selected.url ? info[selected.url]?.error || '正在读取视频信息' : '这个分镜还没有视频') : '时间线还没有片段'}</strong><span>{selected ? '生成结果会回到对应的分镜位置。' : '画布中的视频分镜会按剧情顺序加入。'}</span>{selected?.url && info[selected.url]?.error && <button type="button" onClick={retry}>重新读取</button>}</div>}
        </div>
        <div className="dw-playback-controls">
          <output aria-label="成片当前时间与总时长" title="时:分:秒:帧 · 项目30帧/秒，与剪映草稿一致"><time ref={elapsed}/> <span>/</span> {timelineTimecode(total)}</output>
          <div className="dw-review-transport">
            <Tool label="上一片段" icon={IconPlayerTrackPrev} disabled={selectedIndex <= 0} onClick={() => stepTo(selectedIndex - 1)}/>
            <Tool label={playback.playing ? '暂停（空格）' : '播放（空格）'} icon={playback.playing ? IconPlayerPause : IconPlayerPlay} disabled={!selected || (!ready && !skip)} onClick={play}/>
            <Tool label="下一片段" icon={IconPlayerTrackNext} disabled={selectedIndex < 0 || selectedIndex + 1 >= segments.length} onClick={() => stepTo(selectedIndex + 1)}/>
          </div>
          <div><Tool label={muted ? '取消静音' : '静音'} icon={muted ? IconVolumeOff : IconVolume} onClick={() => setMuted(!muted)}/></div>
        </div>
        {replacement && selected && <div className="dw-editor-message"><span>“{title(selected)}”有新视频。{shortened ? `新视频仅 ${seconds(replacementDuration)}，原区间超出，确认后会缩短片段。` : '替换后会保留适用的剪辑区间。'}</span>
          <button type="button" disabled={replacementDuration <= selected.startUs} onClick={() => edit([{ ...selected, url: replacement, endUs: shortened ? replacementDuration : selected.endUs }])}>{shortened ? '缩短并替换' : '采用新版本'}</button>
          {replacementDuration > 0 && replacementDuration <= selected.startUs && <button type="button" onClick={() => edit([{ ...selected, url: replacement, startUs: 0, endUs: null }], 0)}>重置区间并替换</button>}
          {info[replacement]?.error && <button type="button" onClick={retry}>重新读取新视频</button>}
        </div>}
        {(session.error || playback.error || notice) && <div className="dw-editor-message" role="status">{session.error || playback.error || notice}</div>}
      </div>
      <div className="dw-timeline-resize" role="separator" tabIndex={0} aria-label="调整时间线高度" aria-orientation="horizontal" aria-valuenow={height} onPointerDown={onResize} onKeyDown={onResizeKey}/>
      <section className="dw-timeline" aria-label="时间线">
        <div className="dw-timeline-tools">
          <strong>分镜带</strong>
          <button type="button" className="dw-review-join" title="播放上一段末尾和本段开头各两秒" disabled={!ready || !segments[selectedIndex - 1] || !canPlay(segments[selectedIndex - 1])} onClick={checkJoin}><IconTimeline size={15}/>衔接回看</button>
          <details className="dw-review-more" onBlur={event => {
            if (!event.currentTarget.contains(event.relatedTarget as Node | null)) event.currentTarget.open = false
          }} onKeyDown={event => {
            if (event.key === 'Escape') { event.currentTarget.open = false; event.currentTarget.querySelector('summary')?.focus() }
          }}>
            <summary aria-label="更多剪辑工具" title="更多剪辑工具"><IconDots size={17}/></summary>
            <div className="dw-review-edit-tools">
              <div className="dw-icon-group">
                <Tool label="裁到此处为开头" icon={IconPlayerTrackPrev} disabled={!ready || playback.playing} onClick={() => selected && edit([trimSegment(selected, sourceDuration(selected), savedAt, 'start')])}/>
                <Tool label="分割" icon={IconScissors} disabled={!selected || !ready || playback.playing || !canSplitClip(selected.startUs, endOf(selected), savedAt)} onClick={() => selected && edit(splitSegment(selected, endOf(selected), savedAt, crypto.randomUUID()))}/>
                <Tool label="裁到此处为结尾" icon={IconPlayerTrackNext} disabled={!ready || playback.playing} onClick={() => selected && edit([trimSegment(selected, sourceDuration(selected), savedAt, 'end')])}/>
                <Tool label="移除片段" icon={IconTrash} disabled={!selected} onClick={() => edit([])}/>
              </div>
              <div className="dw-icon-group">
                <Tool label="撤销" icon={IconArrowBackUp} disabled={!session.canUndo} onClick={() => { playback.stop(); cut.current = null; session.undo() }}/>
                <Tool label="重做" icon={IconArrowForwardUp} disabled={!session.canRedo} onClick={() => { playback.stop(); cut.current = null; session.redo() }}/>
              </div>
              <div className="dw-icon-group">
                <Tool label="将片段向前移动" icon={IconArrowLeft} disabled={selectedIndex <= 0} onClick={() => selected && reorder(selected.id, segments[selectedIndex - 1].id)}/>
                <Tool label="将片段向后移动" icon={IconArrowRight} disabled={selectedIndex < 0 || selectedIndex >= segments.length - 1} onClick={() => selected && reorder(selected.id, segments[selectedIndex + 1].id)}/>
              </div>
            </div>
          </details>
          <div className="dw-icon-group dw-track-zoom">
            <Tool label="缩小时间轴" icon={IconZoomOut} disabled={value.zoom <= 40} onClick={() => changeZoom(Math.max(40, value.zoom - 20))}/>
            <Tool label="放大时间轴" icon={IconZoomIn} disabled={value.zoom >= 160} onClick={() => changeZoom(Math.min(160, value.zoom + 20))}/>
          </div>
          <label><input type="checkbox" checked={skip} onChange={event => setSkip(event.currentTarget.checked)}/>仅预览已完成</label>
        </div>
        {skip && gaps.length > 0 && <p className="dw-timeline-gaps">预览将跳过 {gaps.join('、')}</p>}
        <TimelineTrack spans={spans} preview={trimPreview} head={liveHead} marker={marker} ruler={ruler} playing={playback.playing} total={total} zoom={value.zoom} selected={trackSelection} scroll={scroll} title={title} caption={caption}
          onScroll={x => { if (shown && x !== session.draft.current.scroll) {
            if (playback.playing) session.rememberScroll(x)
            else session.update({ ...session.draft.current, scroll: x })
          } }}
          onSeek={seekTimeline} onSelect={selectTrackClip}
          onMove={reorder} onTrim={trimDrag} onCancelTrim={() => setTrimPreview(null)}/>
      </section>
    </section>
    {confirming && <WorkbenchDialog label="确认导出范围" close={() => setConfirming(false)} returnFocus={() => exportButton.current}>
      <h2>这些片段暂时无法导出</h2><ul>{excluded.map(item => <li key={item.id}>{item.label}</li>)}</ul>
      <footer><button type="button" autoFocus onClick={() => setConfirming(false)}>返回检查</button>
        <button className="dw-primary" type="button" disabled={excluded.length === segments.length} onClick={() => void runExport(true)}>仅导出可用片段</button></footer>
    </WorkbenchDialog>}
    {receipt && <JianyingExportResult receipt={receipt} omitted={omitted} close={() => setReceipt(null)} returnFocus={() => exportButton.current}/>}
  </>
}
