import React from 'react'
import { Modal } from '@mantine/core'
import { sliceImageGridToObjectUrls } from '../utils/imageGridSlicer'
import { uploadCanvasImageBlob } from '../canvas/nodes/shared/uploadCanvasImageBlob'
import type { CreativeGuideScope } from '../ui/creative-guide/creativeGuideClient'
import type { StudioAssetCard } from './studioProjectData'
import { applyHostedImageToAssetNode, createStudioAssetNode } from './studioAssetActions'
import { NeonJellyViolet } from './StudioMascots'

const PRESETS: Array<{ label: string; cols: number; rows: number }> = [
  { label: '2 × 2 四宫格', cols: 2, rows: 2 },
  { label: '3 × 3 九宫格', cols: 3, rows: 3 },
  { label: '3 × 1 三视图横排', cols: 3, rows: 1 },
  { label: '2 × 1 左右双图', cols: 2, rows: 1 },
]

export function StudioGridSliceModal({
  asset,
  scope,
  onClose,
  onCompleted,
}: {
  asset: StudioAssetCard | null
  scope: CreativeGuideScope | null
  onClose: () => void
  onCompleted: (message: string) => void
}): JSX.Element {
  const [cols, setCols] = React.useState(2)
  const [rows, setRows] = React.useState(2)
  const [selected, setSelected] = React.useState<Set<number>>(() => new Set([0, 1, 2, 3]))
  const [busy, setBusy] = React.useState(false)
  const [statusText, setStatusText] = React.useState('')
  const [error, setError] = React.useState('')

  const totalCells = cols * rows

  React.useEffect(() => {
    if (!asset) return
    setSelected(new Set(Array.from({ length: totalCells }, (_, i) => i)))
    setError('')
    setStatusText('')
  }, [asset?.id, cols, rows, totalCells])

  const toggleCell = (idx: number) => {
    setSelected((prev) => {
      const next = new Set(prev)
      if (next.has(idx)) next.delete(idx)
      else next.add(idx)
      return next
    })
  }

  const executeSlice = async (mode: 'create' | 'replace') => {
    if (!asset?.imageUrl || busy) return
    const indices = Array.from(selected).sort((a, b) => a - b)
    if (indices.length === 0) {
      setError('请至少勾选 1 个切片格子')
      return
    }
    if (mode === 'replace' && indices.length !== 1) {
      setError('「替换当前资产」仅支持勾选 1 个切片格子')
      return
    }

    setBusy(true)
    setError('')
    setStatusText('正在读取原图并执行宫格切分…')
    let revoke: (() => void) | null = null
    try {
      const sliced = await sliceImageGridToObjectUrls(asset.imageUrl, { cols, rows }, totalCells, {
        mimeType: 'image/png',
      })
      revoke = sliced.revoke
      const chosenFrames = sliced.frames.filter((frame) => selected.has(frame.index))
      if (chosenFrames.length === 0) throw new Error('未能切出选中的格子')

      if (mode === 'replace') {
        const frame = chosenFrames[0]
        setStatusText('正在上传切片并替换当前资产图…')
        const hosted = await uploadCanvasImageBlob({
          blob: frame.blob,
          label: `${asset.name} · 切片 ${frame.index + 1}`,
          filePrefix: 'studio-grid-slice',
          ownerNodeId: asset.id,
          projectId: scope?.projectId,
        })
        await applyHostedImageToAssetNode(asset.id, hosted, scope)
        onCompleted(`已将切片 #${frame.index + 1} 替换为「${asset.name}」主图`)
        onClose()
        return
      }

      let savedCount = 0
      for (const frame of chosenFrames) {
        savedCount += 1
        setStatusText(`正在上传并创建切片资产 (${savedCount}/${chosenFrames.length})…`)
        const hosted = await uploadCanvasImageBlob({
          blob: frame.blob,
          label: `${asset.name} · 切片 ${frame.index + 1}`,
          filePrefix: 'studio-grid-slice',
          ownerNodeId: asset.id,
          projectId: scope?.projectId,
        })
        await createStudioAssetNode(
          {
            name: `${asset.name} · 切片 ${frame.index + 1}`,
            type: asset.type,
            prompt: asset.prompt,
            ratio: asset.ratio,
            imageUrl: hosted.url,
            assetId: hosted.assetId,
            modelKey: asset.modelKey,
            modelLabel: asset.modelLabel,
          },
          scope,
        )
      }
      onCompleted(`已将 ${chosenFrames.length} 张切片保存到本集资产库`)
      onClose()
    } catch (cause: unknown) {
      setError(cause instanceof Error ? cause.message : '宫格切分失败')
    } finally {
      revoke?.()
      setBusy(false)
      setStatusText('')
    }
  }

  return (
    <Modal
      opened={Boolean(asset)}
      onClose={() => {
        if (!busy) onClose()
      }}
      size="xl"
      centered
      withCloseButton={false}
      styles={{
        content: {
          background: 'var(--jls-panel)',
          border: '1px solid var(--jls-hair-strong)',
          borderRadius: 16,
          color: 'var(--jls-ink)',
        },
        body: { padding: 20 },
      }}
    >
      {asset && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <NeonJellyViolet size={24} />
              <div>
                <div style={{ fontSize: 14, fontWeight: 700 }}>宫格切分 · {asset.name}</div>
                <div style={{ fontSize: 11, color: 'var(--jls-ink-3)' }}>
                  点击网格勾选要保留的切片，支持批量另存为新资产或挑单张直接替换主图
                </div>
              </div>
            </div>
            <button type="button" className="jls-btn-ghost" disabled={busy} onClick={onClose}>
              关闭
            </button>
          </div>

          {/* 预设行列与自定义 */}
          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
              {PRESETS.map((preset) => {
                const active = cols === preset.cols && rows === preset.rows
                return (
                  <button
                    key={preset.label}
                    type="button"
                    disabled={busy}
                    onClick={() => {
                      setCols(preset.cols)
                      setRows(preset.rows)
                    }}
                    className={active ? 'jls-btn-primary' : 'jls-btn-ghost'}
                    style={{ padding: '5px 10px', fontSize: 11 }}
                  >
                    {preset.label}
                  </button>
                )
              })}
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 11 }}>
              <label style={{ display: 'flex', alignItems: 'center', gap: 4, color: 'var(--jls-ink-3)' }}>
                列
                <input
                  type="number"
                  min={1}
                  max={5}
                  value={cols}
                  disabled={busy}
                  onChange={(e) => setCols(Math.max(1, Math.min(5, Number(e.currentTarget.value) || 1)))}
                  className="jls-input"
                  style={{ width: 46, padding: '3px 6px', textAlign: 'center' }}
                />
              </label>
              <label style={{ display: 'flex', alignItems: 'center', gap: 4, color: 'var(--jls-ink-3)' }}>
                行
                <input
                  type="number"
                  min={1}
                  max={5}
                  value={rows}
                  disabled={busy}
                  onChange={(e) => setRows(Math.max(1, Math.min(5, Number(e.currentTarget.value) || 1)))}
                  className="jls-input"
                  style={{ width: 46, padding: '3px 6px', textAlign: 'center' }}
                />
              </label>
              <button
                type="button"
                className="jls-btn-ghost"
                style={{ padding: '4px 8px', fontSize: 11 }}
                disabled={busy}
                onClick={() =>
                  setSelected(
                    selected.size === totalCells
                      ? new Set()
                      : new Set(Array.from({ length: totalCells }, (_, i) => i)),
                  )
                }
              >
                {selected.size === totalCells ? '全不选' : '全选'}
              </button>
            </div>
          </div>

          {/* 网格叠加交互预览 */}
          <div
            style={{
              position: 'relative',
              borderRadius: 12,
              overflow: 'hidden',
              border: '1px solid var(--jls-hair-strong)',
              background: 'var(--jls-inset)',
              maxHeight: 420,
              display: 'flex',
              justifyContent: 'center',
            }}
          >
            {asset.imageUrl && (
              <div style={{ position: 'relative', display: 'inline-block', maxHeight: 420 }}>
                <img
                  src={asset.imageUrl}
                  alt={asset.name}
                  style={{ display: 'block', maxHeight: 420, maxWidth: '100%', objectFit: 'contain' }}
                />
                <div
                  style={{
                    position: 'absolute',
                    inset: 0,
                    display: 'grid',
                    gridTemplateColumns: `repeat(${cols}, 1fr)`,
                    gridTemplateRows: `repeat(${rows}, 1fr)`,
                  }}
                >
                  {Array.from({ length: totalCells }, (_, idx) => {
                    const checked = selected.has(idx)
                    return (
                      <button
                        key={idx}
                        type="button"
                        disabled={busy}
                        onClick={() => toggleCell(idx)}
                        style={{
                          border: `1.5px dashed ${checked ? 'var(--jls-done)' : 'color-mix(in srgb, var(--jls-on-accent) 40%, transparent)'}`,
                          background: checked ? 'color-mix(in srgb, var(--jls-raised) 36%, transparent)' : 'color-mix(in srgb, black 48%, transparent)',
                          cursor: 'pointer',
                          display: 'flex',
                          alignItems: 'flex-start',
                          justifyContent: 'flex-end',
                          padding: 6,
                          transition: 'background 0.12s ease',
                        }}
                      >
                        <span
                          style={{
                            fontSize: 10,
                            fontWeight: 700,
                            padding: '2px 7px',
                            borderRadius: 6,
                            background: checked ? 'var(--jls-accent)' : 'color-mix(in srgb, black 72%, transparent)',
                            color: 'var(--jls-on-accent)',
                          }}
                        >
                          {checked ? `✓ 切片 ${idx + 1}` : `切片 ${idx + 1}`}
                        </span>
                      </button>
                    )
                  })}
                </div>
              </div>
            )}
          </div>

          {statusText && (
            <div style={{ fontSize: 12, color: 'var(--jls-accent-soft-ink)' }}>{statusText}</div>
          )}
          {error && (
            <div style={{ fontSize: 12, padding: '8px 10px', borderRadius: 8, background: 'var(--jls-fail-bg)', color: 'var(--jls-fail)' }}>
              {error}
            </div>
          )}

          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              paddingTop: 10,
              borderTop: '1px solid var(--jls-hair)',
            }}
          >
            <span style={{ fontSize: 11, color: 'var(--jls-ink-3)' }}>
              已选 {selected.size} / {totalCells} 格
            </span>
            <div style={{ display: 'flex', gap: 8 }}>
              <button
                type="button"
                className="jls-btn-ghost"
                disabled={busy || selected.size !== 1}
                onClick={() => void executeSlice('replace')}
              >
                用所选单格替换当前主图
              </button>
              <button
                type="button"
                className="jls-btn-primary"
                disabled={busy || selected.size === 0}
                onClick={() => void executeSlice('create')}
              >
                {busy ? '切分保存中…' : `另存为 ${selected.size} 张新资产卡片`}
              </button>
            </div>
          </div>
        </div>
      )}
    </Modal>
  )
}
