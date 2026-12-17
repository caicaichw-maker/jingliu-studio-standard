import React from 'react'
import { isWorkbenchNodeBusy } from '../canvas/workbench/workbenchModel'
import { requireWorkbenchScope, assertWorkbenchScope } from '../canvas/workbench/workbenchScope'
import { buildDoubaoNodeDraft } from '../ui/doubao/doubaoNodeDraft'
import { captureVersion, preservePrimary } from '../canvas/workbench/doubao/versionSnapshot'
import {
  IconArrowLeft,
  IconDownload,
  IconFolderOpen,
  IconPlayerPause,
  IconPlayerPlay,
  IconPlayerSkipBack,
  IconPlayerSkipForward,
  IconRepeat,
  IconRewindBackward5,
  IconVideoOff,
  IconVolume,
  IconVolumeOff,
} from '@tabler/icons-react'
import { useRFStore } from '../canvas/store'
import { useUIStore } from '../ui/uiStore'
import { persistCodexCanvasBeforeDispatch } from '../ui/chat/codex/codexCanvasPersistence'
import { adaptH3PromptForStudio, isAutoDlH3Connection } from '../canvas/workbench/h3PromptClient'
import type { CreativeGuideScope } from '../ui/creative-guide/creativeGuideClient'
import type { ModelConnection } from '../ui/local-models/modelConnectionsApi'
import { exportCompletedShots } from '../canvas/workbench/doubao/exportTimeline'
import { JianyingExportResult } from '../canvas/workbench/doubao/WorkbenchDialog'
import type { JianyingReceipt } from '../ui/desktop-media/desktopMediaApi'
import { revealLocalMediaFile } from '../ui/desktop-media/revealLocalMedia'
import type { StudioShotRow } from './studioProjectData'
import { useStudioStore } from './studioStore'
import { NeonJellyLime } from './StudioMascots'

import { StandardVideoWorkbench } from './standard/StandardVideoWorkbench'
const DOUBAO_VIDEO_CHANNEL = 'doubao'
const VIDEO_CHANNEL_STORAGE_KEY = 'jls_video_channel_v1'
const H3_RESOLUTION_STORAGE_KEY = 'jls_h3_resolution_v1'
const PLAYBACK_RATES = [1, 1.25, 1.5, 0.75] as const

function formatClock(seconds: number): string {
  const safe = Number.isFinite(seconds) && seconds > 0 ? Math.floor(seconds) : 0
  const m = Math.floor(safe / 60)
  const s = safe % 60
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`
}

function loadStoredVideoChannel(): string {
  try {
    const raw = typeof window !== 'undefined' ? window.localStorage.getItem(VIDEO_CHANNEL_STORAGE_KEY) : null
    return raw && raw.trim() ? raw.trim() : DOUBAO_VIDEO_CHANNEL
  } catch {
    return DOUBAO_VIDEO_CHANNEL
  }
}

function saveStoredVideoChannel(channelId: string): void {
  try {
    window.localStorage.setItem(VIDEO_CHANNEL_STORAGE_KEY, channelId)
  } catch {
    /* ignore */
  }
}

function loadStoredH3Resolution(): string {
  try {
    const raw = typeof window !== 'undefined' ? window.localStorage.getItem(H3_RESOLUTION_STORAGE_KEY) : null
    return raw && raw.trim() ? raw.trim() : '768p'
  } catch {
    return '768p'
  }
}

function saveStoredH3Resolution(resolution: string): void {
  try {
    window.localStorage.setItem(H3_RESOLUTION_STORAGE_KEY, resolution)
  } catch {
    /* ignore */
  }
}

type StudioVideoStageProps = {
  onEdit?: (reason?: string) => void
  scope: CreativeGuideScope | null
  episodeTitle: string
  shots: StudioShotRow[]
  videoConnections: readonly ModelConnection[]
  hasDesktopDoubaoHost: boolean
  onShowOverview: (shotId?: string) => void
  onDispatchingChange: (busy: boolean) => void
  onNotify: (message: string, tone?: 'info' | 'success' | 'warn') => void
}

export function StudioVideoStage({
  onEdit,
  scope,
  shots,
  videoConnections,
  onShowOverview,
  onDispatchingChange,
  onNotify,
}: StudioVideoStageProps): JSX.Element {
  const [subView, setSubView] = React.useState<'overview' | 'review'>('overview')
  const videoOverviewLayout = useStudioStore((s) => s.videoOverviewLayout)
  const setVideoOverviewLayout = useStudioStore((s) => s.setVideoOverviewLayout)
  const [selectedChannel, setSelectedChannel] = React.useState<string>(loadStoredVideoChannel)
  const [h3PreferredResolution, setH3PreferredResolution] = React.useState<string>(loadStoredH3Resolution)
  const [reviewIndex, setReviewIndex] = React.useState(0)
  const [exporting, setExporting] = React.useState(false)
  const [exportReceipt, setExportReceipt] = React.useState<JianyingReceipt | null>(null)

  // 连播审片播控状态
  const videoRef = React.useRef<HTMLVideoElement | null>(null)
  const pendingSeekRef = React.useRef<number | null>(null)
  const shouldAutoPlayRef = React.useRef(false)
  const [isPlaying, setIsPlaying] = React.useState(false)
  const [autoAdvance, setAutoAdvance] = React.useState(true)
  const [muted, setMuted] = React.useState(false)
  const [rateIndex, setRateIndex] = React.useState(0)
  const [clipTime, setClipTime] = React.useState(0)
  const [clipDuration, setClipDuration] = React.useState(0)
  const [measuredDurations, setMeasuredDurations] = React.useState<Record<string, number>>({})

  const playbackRate = PLAYBACK_RATES[rateIndex] ?? 1

  const activeApiConnection = React.useMemo(
    () => videoConnections.find((conn) => conn.id === selectedChannel) ?? null,
    [videoConnections, selectedChannel],
  )
  const effectiveChannel = activeApiConnection ? activeApiConnection.id : DOUBAO_VIDEO_CHANNEL

  const handleSelectChannel = React.useCallback((nextChannel: string) => {
    const resolved = nextChannel || DOUBAO_VIDEO_CHANNEL
    setSelectedChannel(resolved)
    saveStoredVideoChannel(resolved)
  }, [])

  const handleChangeH3PreferredResolution = React.useCallback((nextResolution: string) => {
    const trimmed = nextResolution.trim()
    if (!trimmed) return
    setH3PreferredResolution(trimmed)
    saveStoredH3Resolution(trimmed)
  }, [])

  const completedShots = React.useMemo(
    () => shots.filter((s) => Boolean(s.videoUrl) && s.status !== 'running'),
    [shots],
  )
  const allShotsCompleted = shots.length > 0 && completedShots.length === shots.length

  const playableIndices = React.useMemo(
    () =>
      shots
        .map((s, idx) => (s.videoUrl ? idx : -1))
        .filter((idx) => idx >= 0),
    [shots],
  )

  const currentReviewShot = shots[reviewIndex] ?? shots[0] ?? null
  const currentPlayablePos = playableIndices.indexOf(reviewIndex)
  const prevPlayableIndex =
    currentPlayablePos > 0
      ? playableIndices[currentPlayablePos - 1]
      : [...playableIndices].reverse().find((idx) => idx < reviewIndex) ?? -1
  const nextPlayableIndex =
    currentPlayablePos >= 0 && currentPlayablePos < playableIndices.length - 1
      ? playableIndices[currentPlayablePos + 1]
      : playableIndices.find((idx) => idx > reviewIndex) ?? -1

  // 整集已成片累计时长与当前总位置
  const { totalPlayableSeconds, elapsedBeforeCurrent } = React.useMemo(() => {
    let total = 0
    let before = 0
    for (const idx of playableIndices) {
      const s = shots[idx]
      if (!s) continue
      const dur = measuredDurations[s.id] ?? s.duration ?? 0
      if (idx < reviewIndex) before += dur
      total += dur
    }
    return { totalPlayableSeconds: total, elapsedBeforeCurrent: before }
  }, [measuredDurations, playableIndices, reviewIndex, shots])

  const openReviewMode = React.useCallback(() => {
    const firstReady = shots.findIndex((s) => Boolean(s.videoUrl))
    setReviewIndex(firstReady >= 0 ? firstReady : 0)
    setClipTime(0)
    setClipDuration(0)
    shouldAutoPlayRef.current = firstReady >= 0
    setSubView('review')
  }, [shots])

  const selectReviewShot = React.useCallback((idx: number, autoPlay = true, seekTo: number | null = null) => {
    pendingSeekRef.current = seekTo
    shouldAutoPlayRef.current = autoPlay
    setReviewIndex(idx)
    setClipTime(seekTo ?? 0)
    setClipDuration(0)
  }, [])

  React.useEffect(() => {
    if (subView === 'review' && currentReviewShot) {
      useStudioStore.getState().setFocusedShotId(currentReviewShot.id)
    }
  }, [subView, currentReviewShot?.id])

  // 同步倍速与静音到 <video>
  React.useEffect(() => {
    const el = videoRef.current
    if (!el) return
    el.playbackRate = playbackRate
    el.muted = muted
  }, [playbackRate, muted, currentReviewShot?.videoUrl])

  // 切镜后若需要自动播放或精准 seek
  React.useEffect(() => {
    if (subView !== 'review') return
    const el = videoRef.current
    if (!el || !currentReviewShot?.videoUrl) {
      setIsPlaying(false)
      return
    }
    el.playbackRate = playbackRate
    el.muted = muted
    if (shouldAutoPlayRef.current) {
      const playPromise = el.play()
      if (playPromise && typeof playPromise.catch === 'function') {
        playPromise.catch(() => setIsPlaying(false))
      }
    }
  }, [subView, reviewIndex, currentReviewShot?.videoUrl, playbackRate, muted])

  const toggleMasterPlay = React.useCallback(() => {
    if (playableIndices.length === 0) return
    const el = videoRef.current
    if (!currentReviewShot?.videoUrl || !el) {
      selectReviewShot(playableIndices[0], true, 0)
      return
    }
    if (el.paused || el.ended) {
      if (el.ended) {
        if (nextPlayableIndex >= 0) {
          selectReviewShot(nextPlayableIndex, true, 0)
          return
        }
        if (playableIndices[0] !== reviewIndex) {
          selectReviewShot(playableIndices[0], true, 0)
          return
        }
        el.currentTime = 0
      }
      shouldAutoPlayRef.current = true
      void el.play().catch(() => setIsPlaying(false))
    } else {
      shouldAutoPlayRef.current = false
      el.pause()
    }
  }, [currentReviewShot?.videoUrl, nextPlayableIndex, playableIndices, reviewIndex, selectReviewShot])

  // 衔接点回看：倒退 2 秒；若当前镜刚播不到 2 秒，自动跨回上一镜末尾前 2 秒重播切点！
  const rewindForCutCheck = React.useCallback(() => {
    const el = videoRef.current
    if (!el || !currentReviewShot?.videoUrl) return
    if (el.currentTime >= 2.1 || prevPlayableIndex < 0) {
      el.currentTime = Math.max(0, el.currentTime - 2)
      setClipTime(el.currentTime)
      shouldAutoPlayRef.current = true
      void el.play().catch(() => undefined)
      return
    }
    const prevShot = shots[prevPlayableIndex]
    const prevDur = (prevShot && (measuredDurations[prevShot.id] ?? prevShot.duration)) || 5
    const targetStart = Math.max(0, prevDur - 2.2)
    selectReviewShot(prevPlayableIndex, true, targetStart)
  }, [currentReviewShot?.videoUrl, measuredDurations, prevPlayableIndex, selectReviewShot, shots])

  // 连播页键盘快捷键：空格播放/暂停、左右切镜、Esc 返回总览
  React.useEffect(() => {
    if (subView !== 'review') return
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null
      if (target && ['INPUT', 'TEXTAREA', 'SELECT', 'BUTTON'].includes(target.tagName)) return
      if (event.code === 'Space') {
        event.preventDefault()
        toggleMasterPlay()
      } else if (event.key === 'ArrowLeft' && prevPlayableIndex >= 0) {
        event.preventDefault()
        selectReviewShot(prevPlayableIndex, isPlaying, 0)
      } else if (event.key === 'ArrowRight' && nextPlayableIndex >= 0) {
        event.preventDefault()
        selectReviewShot(nextPlayableIndex, isPlaying, 0)
      } else if (event.key === 'Escape') {
        event.preventDefault()
        setSubView('overview')
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [isPlaying, nextPlayableIndex, prevPlayableIndex, selectReviewShot, subView, toggleMasterPlay])

  const runExternalApiShot = React.useCallback(
    async (shotId: string, connection: ModelConnection, onProgress?: (detail: string) => void) => {
      const originalScope = requireWorkbenchScope()
      const liveShot = () => {
        assertWorkbenchScope(originalScope)
        const current = useRFStore.getState().nodes.find(n => n.id === shotId)
        if (!current || current.data.readOnly === true || current.data.generationLocked === true || isWorkbenchNodeBusy(current.data.status)) {
          throw new Error('分镜不可用、已锁定或正在生成')
        }
        return current
      }
      const original = liveShot()
      const shot = shots.find((s) => s.id === shotId)
      if (!shot) {
        throw new Error('未找到目标分镜，请刷新后重试')
      }
      if (shot.missingRefNames.length > 0) {
        const msg = `「${shot.title}」缺少参考图（${shot.missingRefNames.join('、')}），请先补齐资产图`
        onNotify(msg, 'warn')
        throw new Error(msg)
      }

      if (isAutoDlH3Connection(connection)) {
        onProgress?.('正在检查 H3 英文提示词…')
        const adapted = await adaptH3PromptForStudio(shot.id, connection, {
          preferredResolution: h3PreferredResolution,
          onStatus: (detail) => onProgress?.(detail),
        })
        onProgress?.(
          adapted.fromCache
            ? `已复用 H3 英文稿，正在提交 ${connection.name}…`
            : `H3 英文提示词已就绪，正在提交 ${connection.name}…`,
        )
      } else {
        useRFStore.setState((state) => ({
          nodes: state.nodes.map((node) =>
            node.id === shot.id
              ? {
                  ...node,
                  data: {
                    ...(node.data as Record<string, unknown>),
                    videoModel: connection.requestModelKey,
                    model: connection.requestModelKey,
                    modelLabel: connection.name,
                  },
                }
              : node,
          ),
        }))
        useUIStore.getState().setDirty(true)
      }

      const source = liveShot()
      const graph = useRFStore.getState()
      const video = typeof original.data.videoUrl === 'string' ? original.data.videoUrl : ''
      const keep = preservePrimary(original.data, video)
      if (keep.videoResults) graph.updateNodeData(shotId, keep)
      const draft = buildDoubaoNodeDraft(shotId, graph.nodes, graph.edges)
      const snapshot = captureVersion(source, graph, draft, 'api', connection.requestModelKey, connection.name)
      const before = liveShot().data.videoResults
      if (scope) {
        await persistCodexCanvasBeforeDispatch({
          flowId: scope.chapterId ? null : scope.flowId,
          chapterId: scope.chapterId ?? null,
        })
      }
      const checked = liveShot()
      const fresh = useRFStore.getState()
      if (checked.data.videoUrl !== original.data.videoUrl || checked.data.videoModel !== source.data.videoModel ||
          JSON.stringify(buildDoubaoNodeDraft(shotId, fresh.nodes, fresh.edges)) !== JSON.stringify(draft)) {
        throw new Error('生成参数已变化，请重新确认')
      }

      if (isAutoDlH3Connection(connection)) {
        onProgress?.(`正在通过 ${connection.name} 生成视频…`)
      }
      await useRFStore.getState().runNodeById(shot.id)
      assertWorkbenchScope(originalScope)
      const afterNode = useRFStore.getState().nodes.find((n) => n.id === shot.id)
      const afterData = (afterNode?.data as Record<string, unknown> | undefined) ?? {}
      const afterStatus = typeof afterData.status === 'string' ? afterData.status : ''
      const afterError = typeof afterData.lastError === 'string' ? afterData.lastError.trim() : ''
      if (afterStatus === 'error' || afterError) {
        const msg = afterError || `「${shot.title}」外部视频 API 生成失败`
        onNotify(msg, 'warn')
        throw new Error(msg)
      }
      const versions: unknown[] = Array.isArray(afterData.videoResults) ? afterData.videoResults : []
      if (versions.length > (Array.isArray(before) ? before.length : 0)) {
        const last = versions[versions.length - 1]
        if (last && typeof last === 'object' && 'url' in last && last.url === afterData.videoUrl) {
          useRFStore.getState().updateNodeData(shot.id, { videoResults: [...versions.slice(0, -1), { ...last, generationConfig: snapshot }] })
          useUIStore.getState().setDirty(true)
        }
      }
      onNotify(`「${shot.title}」已由 ${connection.name} 完成出片并入库`, 'success')
    },
    [h3PreferredResolution, onNotify, scope, shots],
  )

  const handleExportJianying = React.useCallback(async () => {
    if (exporting) return
    if (completedShots.length === 0) {
      onNotify('本集尚无已完成成片，请先生成视频后再导出剪映草稿', 'warn')
      return
    }
    const canvasId = scope?.chapterId || scope?.flowId || ''
    if (!scope?.projectId || !canvasId) {
      onNotify('当前分集作用域未就绪，请先选择或新建分集后再导出', 'warn')
      return
    }
    setExporting(true)
    try {
      const receipt = await exportCompletedShots(
        {
          kind: scope.chapterId ? 'chapter' : 'flow',
          projectId: scope.projectId,
          canvasId,
        },
        completedShots.map((s) => ({
          id: s.id,
          url: s.videoUrl!,
        })),
      )
      if (receipt) {
        setExportReceipt(receipt)
        onNotify(`剪映草稿已导出（共 ${receipt.clips} 镜）`, 'success')
      } else {
        onNotify('已取消选择剪映草稿目录')
      }
    } catch (cause: unknown) {
      onNotify(cause instanceof Error ? cause.message : '导出剪映草稿失败（请在桌面客户端内操作）', 'warn')
    } finally {
      setExporting(false)
    }
  }, [completedShots, exporting, onNotify, scope])

  const activeDuration = clipDuration || (currentReviewShot ? (measuredDurations[currentReviewShot.id] ?? currentReviewShot.duration) : 0)
  const clipProgressPct = activeDuration > 0 ? Math.min(100, Math.max(0, (clipTime / activeDuration) * 100)) : 0
  const currentEpisodeElapsed = currentReviewShot?.videoUrl ? elapsedBeforeCurrent + clipTime : elapsedBeforeCurrent

  return (
    <div className="jls-stage">
      {subView === 'overview' ? (
        <div
          className="jls-doubao-host"
          style={{
            flex: 1,
            minHeight: 0,
            position: 'relative',
            overflow: 'hidden',
            ['--dw-header-height' as string]: '0px',
          }}
        >
          <StandardVideoWorkbench
            shots={shots}
            videoConnections={videoConnections}
            selectedVideoChannel={effectiveChannel}
            onSelectVideoChannel={handleSelectChannel}
            onRunExternalApiShot={runExternalApiShot}
            onGoToShots={() => onShowOverview()}
            onOpenReview={openReviewMode}
            onOpenProModal={(reason) => onEdit?.(reason)}
            onExportJianying={() => void handleExportJianying()}
            exportingJianying={exporting}
            canExportJianying={completedShots.length > 0}
            onNotify={onNotify}
          />
        </div>
      ) : (
        /* 影院式整集连播审片页（零顶部空条 + 总控播控条 + 胶片缩略图时间轴） */
        <div className="jls-review-shell">
          <div className="jls-review-stage">
            {/* 影院顶角轻操作栏：左返回总览，右打开位置 + 导出剪映 */}
            <header className="jls-review-topbar">
              <div className="jls-review-topbar-left">
                <button
                  type="button"
                  className="jls-review-back-btn"
                  onClick={() => setSubView('overview')}
                >
                  <IconArrowLeft size={14} />
                  <span>返回视频制作</span>
                </button>
                <span className="jls-review-sep" aria-hidden="true" />
                {currentReviewShot && (
                  <div className="jls-review-now">
                    <span className="jls-review-shot-num">
                      #{String(currentReviewShot.index).padStart(2, '0')} / {String(shots.length).padStart(2, '0')}
                    </span>
                    <strong className="jls-truncate">{currentReviewShot.title}</strong>
                  </div>
                )}
              </div>

              <div className="jls-review-topbar-right">
                <span className="jls-review-ready-pill">
                  已出成片 {completedShots.length} / {shots.length}
                </span>
                {currentReviewShot?.videoUrl && (
                  <button
                    type="button"
                    className="jls-btn-ghost"
                    data-compact="true"
                    onClick={async () => {
                      try {
                        const res = await revealLocalMediaFile(currentReviewShot.videoUrl!)
                        onNotify(res.message, res.status === 'revealed' || res.status === 'opened-folder' ? 'success' : 'warn')
                      } catch (cause: unknown) {
                        onNotify(cause instanceof Error ? cause.message : '打开视频所在位置失败', 'warn')
                      }
                    }}
                  >
                    <IconFolderOpen size={13} />
                    <span>文件位置</span>
                  </button>
                )}
                <button
                  type="button"
                  className="jls-review-export-btn"
                  data-all-done={allShotsCompleted ? 'true' : undefined}
                  disabled={exporting || completedShots.length === 0}
                  onClick={() => void handleExportJianying()}
                >
                  <IconDownload size={14} />
                  <span>{exporting ? '导出中…' : '导出剪映'}</span>
                </button>
              </div>
            </header>

            {/* 居中影院视频画面 */}
            <div className="jls-review-viewport">
              {currentReviewShot?.videoUrl ? (
                <video
                  ref={videoRef}
                  key={currentReviewShot.videoUrl}
                  src={currentReviewShot.videoUrl}
                  poster={currentReviewShot.posterUrl ?? undefined}
                  playsInline
                  muted={muted}
                  onClick={toggleMasterPlay}
                  onLoadedMetadata={(e) => {
                    const el = e.currentTarget
                    const dur = Number.isFinite(el.duration) ? el.duration : currentReviewShot.duration
                    setClipDuration(dur)
                    if (dur > 0) {
                      setMeasuredDurations((prev) =>
                        prev[currentReviewShot.id] === dur ? prev : { ...prev, [currentReviewShot.id]: dur },
                      )
                    }
                    el.playbackRate = playbackRate
                    if (pendingSeekRef.current !== null) {
                      const target = Math.min(Math.max(0, pendingSeekRef.current), Math.max(0, dur - 0.1))
                      el.currentTime = target
                      setClipTime(target)
                      pendingSeekRef.current = null
                    }
                  }}
                  onTimeUpdate={(e) => setClipTime(e.currentTarget.currentTime)}
                  onPlay={() => setIsPlaying(true)}
                  onPause={() => setIsPlaying(false)}
                  onEnded={() => {
                    if (autoAdvance && nextPlayableIndex >= 0) {
                      selectReviewShot(nextPlayableIndex, true, 0)
                    } else {
                      setIsPlaying(false)
                      shouldAutoPlayRef.current = false
                    }
                  }}
                  className="jls-review-video"
                />
              ) : (
                <div className="jls-empty-stage" style={{ width: '100%' }}>
                  <NeonJellyLime size={42} />
                  <div className="jls-text-lg">
                    {currentReviewShot ? `镜 #${String(currentReviewShot.index).padStart(2, '0')} 尚未出片` : '暂无可审片分镜'}
                  </div>
                  <div className="jls-text-xs jls-muted">
                    {completedShots.length > 0
                      ? '点击下方总播放键或带缩略图的已成片分镜即可开始连播审片'
                      : '在视频制作中生成视频后，即可连播检查衔接'}
                  </div>
                </div>
              )}
            </div>

            {/* 整集总控播控条 */}
            <div className="jls-review-transport">
              <div className="jls-review-scrub">
                <input
                  type="range"
                  min={0}
                  max={Math.max(0.1, activeDuration)}
                  step={0.05}
                  value={Math.min(clipTime, activeDuration || 0)}
                  disabled={!currentReviewShot?.videoUrl}
                  aria-label="当前分镜播放进度"
                  onChange={(e) => {
                    const next = Number(e.currentTarget.value)
                    setClipTime(next)
                    if (videoRef.current) videoRef.current.currentTime = next
                  }}
                  style={{ ['--jls-scrub-pct' as string]: `${clipProgressPct}%` }}
                />
              </div>

              <div className="jls-review-controls-row">
                <div className="jls-review-controls-group">
                  <button
                    type="button"
                    className="jls-review-icon-btn"
                    disabled={prevPlayableIndex < 0}
                    title="上一条已成片（←）"
                    aria-label="上一镜"
                    onClick={() => selectReviewShot(prevPlayableIndex, isPlaying, 0)}
                  >
                    <IconPlayerSkipBack size={16} />
                  </button>

                  <button
                    type="button"
                    className="jls-review-master-play"
                    disabled={playableIndices.length === 0}
                    title={isPlaying ? '暂停（空格）' : '总播放 / 从当前位置连播整集（空格）'}
                    aria-label={isPlaying ? '暂停连播' : '开始整集连播'}
                    onClick={toggleMasterPlay}
                  >
                    {isPlaying ? <IconPlayerPause size={18} fill="currentColor" /> : <IconPlayerPlay size={18} fill="currentColor" />}
                  </button>

                  <button
                    type="button"
                    className="jls-review-icon-btn"
                    disabled={nextPlayableIndex < 0}
                    title="下一条已成片（→）"
                    aria-label="下一镜"
                    onClick={() => selectReviewShot(nextPlayableIndex, isPlaying, 0)}
                  >
                    <IconPlayerSkipForward size={16} />
                  </button>

                  <button
                    type="button"
                    className="jls-review-chip-btn"
                    disabled={!currentReviewShot?.videoUrl}
                    title="倒退 2 秒重看衔接点（若刚切镜会自动退回上一镜结尾前 2 秒）"
                    onClick={rewindForCutCheck}
                  >
                    <IconRewindBackward5 size={14} />
                    <span>-2s 看衔接</span>
                  </button>
                </div>

                <div className="jls-review-timecode">
                  <span className="jls-review-time-main">
                    {formatClock(clipTime)} <em>/ {formatClock(activeDuration)}</em>
                  </span>
                  <span className="jls-review-time-sep">·</span>
                  <span className="jls-review-time-total" title="整集已完成片段累计进度">
                    整集 {formatClock(currentEpisodeElapsed)} / {formatClock(totalPlayableSeconds)}
                  </span>
                </div>

                <div className="jls-review-controls-group">
                  <button
                    type="button"
                    className="jls-review-chip-btn"
                    data-active={autoAdvance}
                    title="播完当前镜后自动衔接下一条已成片"
                    onClick={() => setAutoAdvance((v) => !v)}
                  >
                    <IconRepeat size={13} />
                    <span>自动连播</span>
                  </button>

                  <button
                    type="button"
                    className="jls-review-chip-btn jls-mono"
                    title="切换审片倍速"
                    onClick={() => setRateIndex((i) => (i + 1) % PLAYBACK_RATES.length)}
                  >
                    {playbackRate}x
                  </button>

                  <button
                    type="button"
                    className="jls-review-icon-btn"
                    title={muted ? '取消静音' : '静音'}
                    aria-label={muted ? '取消静音' : '静音'}
                    onClick={() => setMuted((v) => !v)}
                  >
                    {muted ? <IconVolumeOff size={16} /> : <IconVolume size={16} />}
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* 底部可视化电影胶片时间轴 */}
          <section className="jls-review-timeline" aria-label="整集连播时间轴">
            <div className="jls-review-timeline-head">
              <span>整集连播胶片轨</span>
              <span className="jls-review-timeline-hint">空格 播放/暂停 · ← / → 切镜 · -2s 跨镜重看衔接</span>
            </div>
            <div className="jls-review-strip">
              {shots.map((s, idx) => {
                const isCurrent = idx === reviewIndex
                const hasVideo = Boolean(s.videoUrl)
                const dur = measuredDurations[s.id] ?? s.duration
                return (
                  <button
                    key={s.id}
                    type="button"
                    className="jls-review-clip"
                    data-active={isCurrent}
                    data-ready={hasVideo}
                    style={{ width: Math.max(122, Math.min(240, Math.round(dur * 14))) }}
                    onClick={() => selectReviewShot(idx, hasVideo, 0)}
                    title={`#${String(s.index).padStart(2, '0')} ${s.title}（${Math.round(dur)}s）`}
                  >
                    <div className="jls-review-clip-media">
                      {hasVideo ? (
                        s.posterUrl ? (
                          <img src={s.posterUrl} alt="" />
                        ) : (
                          <video src={s.videoUrl!} preload="metadata" muted playsInline />
                        )
                      ) : (
                        <span className="jls-review-clip-empty">
                          <IconVideoOff size={14} />
                          <span>待生成</span>
                        </span>
                      )}
                      <span className="jls-review-clip-badge">#{String(s.index).padStart(2, '0')}</span>
                      <span className="jls-review-clip-dur">{Math.round(dur)}s</span>
                      {isCurrent && hasVideo && (
                        <span className="jls-review-clip-progress" aria-hidden="true">
                          <i style={{ width: `${clipProgressPct}%` }} />
                        </span>
                      )}
                    </div>
                    <div className="jls-review-clip-caption">
                      <span
                        className="jls-dot"
                        data-tone={hasVideo ? 'done' : s.status === 'running' ? 'running' : 'neutral'}
                      />
                      <span className="jls-truncate">{s.title}</span>
                    </div>
                  </button>
                )
              })}
            </div>
          </section>
        </div>
      )}

      {exportReceipt && (
        <JianyingExportResult
          receipt={exportReceipt}
          omitted={shots.filter((s) => !s.videoUrl).map((s) => s.title)}
          close={() => setExportReceipt(null)}
          returnFocus={() => null}
        />
      )}
    </div>
  )
}
