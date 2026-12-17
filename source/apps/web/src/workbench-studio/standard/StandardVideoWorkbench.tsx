import React from 'react'
import {
  IconArrowLeft,
  IconCrown,
  IconDownload,
  IconPlayerPlay,
  IconSparkles,
  IconUpload,
  IconVideoOff,
} from '@tabler/icons-react'
import { useRFStore } from '../../canvas/store'
import { useUIStore } from '../../ui/uiStore'
import type { ModelConnection } from '../../ui/local-models/modelConnectionsApi'
import type { StudioShotRow } from '../studioProjectData'
import './standardVideoWorkbench.css'

type Props = {
  shots: StudioShotRow[]
  videoConnections: readonly ModelConnection[]
  selectedVideoChannel: string
  onSelectVideoChannel: (channelId: string) => void
  onRunExternalApiShot: (shotId: string, connection: ModelConnection) => Promise<void>
  onGoToShots: () => void
  onOpenReview: () => void
  onOpenProModal: (reason?: string) => void
  onExportJianying: () => void
  exportingJianying: boolean
  canExportJianying: boolean
  onNotify: (message: string, tone?: 'info' | 'success' | 'warn') => void
}

export function StandardVideoWorkbench({
  shots,
  videoConnections,
  selectedVideoChannel,
  onSelectVideoChannel,
  onRunExternalApiShot,
  onGoToShots,
  onOpenReview,
  onOpenProModal,
  onExportJianying,
  exportingJianying,
  canExportJianying,
  onNotify,
}: Props): JSX.Element {
  const [busyShotIds, setBusyShotIds] = React.useState<Set<string>>(() => new Set())
  const activeConnection = videoConnections.find((c) => c.id === selectedVideoChannel) ?? videoConnections[0] ?? null
  const completedCount = shots.filter((s) => Boolean(s.videoUrl) && s.status !== 'running').length

  const handleGenerate = async (shot: StudioShotRow) => {
    if (!activeConnection) {
      onNotify('请先在顶栏「模型」中配置至少一个视频生成 API（支持即梦火山方舟 / 海螺 MiniMax / 标准 OpenAI 协议）', 'warn')
      return
    }
    setBusyShotIds((prev) => new Set(prev).add(shot.id))
    try {
      await onRunExternalApiShot(shot.id, activeConnection)
    } finally {
      setBusyShotIds((prev) => {
        const next = new Set(prev)
        next.delete(shot.id)
        return next
      })
    }
  }

  const handleUploadLocalVideo = (shot: StudioShotRow, file: File | null) => {
    if (!file) return
    const url = URL.createObjectURL(file)
    const store = useRFStore.getState()
    const node = store.nodes.find((n) => n.id === shot.id)
    const prevResults = Array.isArray((node?.data as Record<string, unknown> | undefined)?.videoResults)
      ? ((node?.data as Record<string, unknown>).videoResults as unknown[])
      : []
    store.updateNodeData(shot.id, {
      videoUrl: url,
      status: 'success',
      lastError: '',
      videoResults: [...prevResults, { url, label: file.name, createdAt: new Date().toISOString() }],
    })
    useUIStore.getState().setDirty(true)
    onNotify(`已为「${shot.title}」导入本地视频：${file.name}`, 'success')
  }

  return (
    <div className="jls-std-vw">
      <div className="jls-std-vw-bar">
        <div className="jls-std-vw-left">
          <button type="button" className="jls-btn-ghost" onClick={onGoToShots}>
            <IconArrowLeft size={14} />
            <span>分镜总览</span>
          </button>
          <select
            className="jls-std-vw-select"
            aria-label="选择视频生成 API"
            value={activeConnection?.id ?? ''}
            onChange={(e) => onSelectVideoChannel(e.target.value)}
          >
            {videoConnections.length === 0 ? (
              <option value="">未配置视频 API（请点顶栏「模型」添加）</option>
            ) : (
              videoConnections.map((conn) => (
                <option key={conn.id} value={conn.id}>
                  {conn.name} · {conn.model || conn.provider}
                </option>
              ))
            )}
          </select>
          <button
            type="button"
            className="jls-btn-ghost"
            onClick={() => onOpenProModal('多账号并发视频引擎（独立隔离多账号自动排队并行出片、大幅压低单集生视频成本与耗时）为镜流 Studio Pro 专属能力。')}
          >
            <IconCrown size={14} color="#8b5cf6" />
            <span>多账号并发引擎 · Pro</span>
          </button>
        </div>

        <div className="jls-std-vw-right">
          <span className="jls-muted" style={{ fontSize: 12 }}>
            已完成 {completedCount} / {shots.length} 镜
          </span>
          <button type="button" className="jls-btn-ghost" disabled={completedCount === 0} onClick={onOpenReview}>
            <IconPlayerPlay size={14} />
            <span>整集连播审片</span>
          </button>
          <button
            type="button"
            className="jls-btn-primary"
            disabled={exportingJianying || !canExportJianying}
            onClick={onExportJianying}
          >
            <IconDownload size={14} />
            <span>{exportingJianying ? '导出中…' : '一键导出剪映草稿'}</span>
          </button>
        </div>
      </div>

      <div className="jls-std-vw-grid">
        {shots.map((shot) => {
          const running = busyShotIds.has(shot.id) || shot.status === 'running'
          return (
            <div key={shot.id} className="jls-std-shot-card">
              <div className="jls-std-shot-head">
                <span className="jls-std-shot-title">
                  #{String(shot.index).padStart(2, '0')} {shot.title}
                </span>
                <span className="jls-muted" style={{ fontSize: 11.5 }}>
                  {Math.round(shot.duration || 5)}s
                </span>
              </div>

              <div className="jls-std-shot-media">
                {shot.videoUrl ? (
                  <video src={shot.videoUrl} poster={shot.posterUrl ?? undefined} controls muted playsInline />
                ) : (
                  <div style={{ display: 'grid', placeItems: 'center', gap: 6, color: '#94a3b8', fontSize: 12 }}>
                    <IconVideoOff size={20} />
                    <span>{running ? '视频生成中…' : '待生成或上传视频'}</span>
                  </div>
                )}
              </div>

              <div className="jls-std-shot-prompt" title={shot.prompt}>
                {shot.prompt || '（暂无画面提示词）'}
              </div>

              <div className="jls-std-shot-actions">
                <button
                  type="button"
                  className="jls-btn-primary"
                  style={{ flex: 1 }}
                  disabled={running}
                  onClick={() => void handleGenerate(shot)}
                >
                  <IconSparkles size={13} />
                  <span>{running ? '生成中…' : shot.videoUrl ? '重新生成' : 'API 生成'}</span>
                </button>
                <label className="jls-btn-ghost" style={{ cursor: 'pointer' }}>
                  <IconUpload size={13} />
                  <span>导入本地</span>
                  <input
                    type="file"
                    accept="video/*"
                    style={{ display: 'none' }}
                    onChange={(e) => handleUploadLocalVideo(shot, e.target.files?.[0] ?? null)}
                  />
                </label>
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}
