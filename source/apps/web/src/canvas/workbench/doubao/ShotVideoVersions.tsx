import { isWorkbenchNodeBusy } from '../workbenchModel'
import { VersionReview, type ResolveChannel } from './VersionReview'
import { useMemo, useState } from 'react'
import { IconCheck, IconChevronDown, IconFolderOpen, IconMaximize, IconMovie } from '@tabler/icons-react'
import { useRFStore } from '../../store'
import { useUIStore } from '../../../ui/uiStore'
import { videoVersions, videoVersionSelection } from '../../nodes/taskNode/components/VideoVersionPicker'
import { openShotPlayback } from './shotPlaybackWindow'
import { revealLocalMediaFile } from '../../../ui/desktop-media/revealLocalMedia'
import { toast } from '../../../ui/toast'

type VersionItem = {
  sourceIndex: number
  url: string
  title?: string
  thumbnailUrl?: string | null
  duration?: number
  assetId?: string
  isFallbackSingle?: boolean
}

export function ShotVideoVersions({
  nodeId,
  fallbackLabel,
  resolve,
  pending,
}: {
  nodeId: string
  fallbackLabel: string
  resolve?: ResolveChannel
  pending?: boolean
}): JSX.Element | null {
  const [show, setShow] = useState(false)
  const viewOnly = useUIStore(s => s.viewOnly)
  const data = useRFStore((state) => state.nodes.find((node) => node.id === nodeId)?.data as Record<string, unknown> | undefined)

  const { rows, primaryIndex } = useMemo(() => {
    if (!data) return { rows: [] as VersionItem[], primaryIndex: 0 }
    const listed = videoVersions(data)
    if (listed.length > 0) {
      const primary =
        listed.find((row) => row.sourceIndex === data.videoPrimaryIndex) ??
        listed.find((row) => row.url === data.videoUrl) ??
        listed[0]
      return {
        rows: listed as VersionItem[],
        primaryIndex: Math.max(0, listed.indexOf(primary)),
      }
    }
    const singleUrl = typeof data.videoUrl === 'string' && data.videoUrl.trim() ? data.videoUrl.trim() : ''
    if (!singleUrl) return { rows: [] as VersionItem[], primaryIndex: 0 }
    return {
      rows: [
        {
          sourceIndex: 0,
          url: singleUrl,
          title: typeof data.videoTitle === 'string' ? data.videoTitle : fallbackLabel,
          thumbnailUrl: typeof data.videoThumbnailUrl === 'string' ? data.videoThumbnailUrl : null,
          duration: typeof data.videoDuration === 'number' ? data.videoDuration : undefined,
          assetId: typeof data.assetId === 'string' ? data.assetId : undefined,
          isFallbackSingle: true,
        },
      ],
      primaryIndex: 0,
    }
  }, [data, fallbackLabel])

  if (rows.length === 0 || !data) return null
  const blocked = Boolean(pending || viewOnly || data.generationLocked || data.readOnly || isWorkbenchNodeBusy(data.status))

  const handlePreview = (row: VersionItem, idx: number) => {
    const label = `${fallbackLabel} · V${idx + 1}`
    if (window.mingDesktop?.presentShotPlayback) {
      openShotPlayback(row.url, label, row.thumbnailUrl || undefined)
      return
    }
    useUIStore.getState().openPreview({ url: row.url, kind: 'video', name: label })
  }

  const handleReveal = async (row: VersionItem) => {
    try {
      const res = await revealLocalMediaFile(row.url)
      toast(res.message, res.status === 'revealed' || res.status === 'opened-folder' ? 'success' : 'info')
    } catch (cause: unknown) {
      toast(cause instanceof Error ? cause.message : '打开视频存放位置失败', 'error')
    }
  }

  const handleSelectPrimary = (row: VersionItem) => {
    const graph = useRFStore.getState()
    const fresh = graph.nodes.find((node) => node.id === nodeId)?.data as Record<string, unknown> | undefined
    if (!fresh || blocked || fresh.generationLocked || fresh.readOnly || isWorkbenchNodeBusy(fresh.status)) return
    const current = videoVersions(fresh)
    const targetIdx = current.findIndex((item) => item.url === row.url)
    const patch = targetIdx >= 0 ? videoVersionSelection(current, targetIdx) : null
    if (!patch) return
    graph.updateNodeData(nodeId, {
      ...patch,
      status: 'success',
      ...(typeof fresh.doubaoTransferId === 'string'
        ? { doubaoResultAppliedTransferId: fresh.doubaoTransferId }
        : {}),
    })
    useUIStore.setState({ isDirty: true })
    if (resolve) toast('已切换到 V' + (targetIdx + 1) + '，进入 AI 剪辑可逐镜换版，原稿保留。', 'success')
  }

  return (
    <div className="dw-inputs dw-versions-section">
      <details open>
        <summary>
          <IconMovie size={17} />
          <span>已生成版本</span>
          <small>
            {rows.length > 1 ? `共 ${rows.length} 版 · 当前 V${primaryIndex + 1}` : '1 版'}
          </small>
          <IconChevronDown className="dw-section-chevron" size={14} />
        </summary>
        {(rows.length > 1 || resolve) && <button type="button" className="jl-compare-link" onClick={() => setShow(true)}>
          {rows.length > 1 ? '对比版本与配置' : '查看生成配置'}
        </button>}
        {show && <VersionReview key={JSON.stringify(rows.map(r => r.url))} rows={rows} nodeId={nodeId}
          data={data} primary={primaryIndex} blocked={blocked} resolve={resolve}
          promote={handleSelectPrimary} close={() => setShow(false)} />}
        <div className="dw-version-grid" role="list" aria-label="已生成视频版本列表">
          {rows.map((row, idx) => {
            const isPrimary = idx === primaryIndex
            const versionTag = `V${idx + 1}`
            return (
              <div
                key={`${row.sourceIndex}-${row.url}`}
                role="listitem"
                className="dw-version-tile"
                data-primary={isPrimary}
              >
                <div
                  className="dw-version-frame"
                  role="button"
                  tabIndex={0}
                  aria-label={`全屏播放 ${versionTag}`}
                  title={`${versionTag}${isPrimary ? '（当前主版）' : ''} · 悬停预览，点击全屏播放`}
                  onClick={() => handlePreview(row, idx)}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter' || event.key === ' ') {
                      event.preventDefault()
                      handlePreview(row, idx)
                    }
                  }}
                >
                  <video
                    src={row.url}
                    poster={row.thumbnailUrl || undefined}
                    muted
                    loop
                    playsInline
                    preload="metadata"
                    onMouseEnter={(e) => {
                      e.currentTarget.play().catch(() => {})
                    }}
                    onMouseLeave={(e) => {
                      e.currentTarget.pause()
                      try {
                        e.currentTarget.currentTime = 0
                      } catch {
                        /* ignore */
                      }
                    }}
                  />
                  <span className="dw-version-badge" data-primary={isPrimary}>
                    {isPrimary ? `${versionTag} · 主版` : versionTag}
                  </span>
                  {typeof row.duration === 'number' && row.duration > 0 && (
                    <span className="dw-version-duration">{Math.round(row.duration)}s</span>
                  )}
                </div>

                <div className="dw-version-bar">
                  {isPrimary ? (
                    <span className="dw-version-current">
                      <IconCheck size={12} aria-hidden="true" />
                      <span>当前主版</span>
                    </span>
                  ) : (
                    <button
                      type="button"
                      className="dw-version-promote" disabled={blocked}
                      onClick={() => handleSelectPrimary(row)}
                      title={`将 ${versionTag} 设为主视频（导出剪映与封面将使用此版）`}
                    >
                      设为主版
                    </button>
                  )}

                  <span className="dw-version-icons">
                    <button
                      type="button"
                      className="dw-version-icon-btn"
                      title={`全屏播放 ${versionTag}`}
                      aria-label={`全屏播放 ${versionTag}`}
                      onClick={() => handlePreview(row, idx)}
                    >
                      <IconMaximize size={13} aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      className="dw-version-icon-btn"
                      title={`打开 ${versionTag} 视频存放位置（零复制高亮选中）`}
                      aria-label={`打开 ${versionTag} 视频存放位置`}
                      onClick={() => void handleReveal(row)}
                    >
                      <IconFolderOpen size={13} aria-hidden="true" />
                    </button>
                  </span>
                </div>
              </div>
            )
          })}
        </div>
      </details>
    </div>
  )
}
