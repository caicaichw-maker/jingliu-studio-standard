import React from 'react'
import { Modal } from '@mantine/core'
import { loadEditableImageSource } from '../utils/editableImageSource'
import { fitCropAspect, moveCropRect, type CropHandle, type CropRect } from '../canvas/nodes/taskNode/cropGeometry'
import { uploadCanvasImageBlob } from '../canvas/nodes/shared/uploadCanvasImageBlob'
import type { CreativeGuideScope } from '../ui/creative-guide/creativeGuideClient'
import type { StudioAssetCard } from './studioProjectData'
import { applyHostedImageToAssetNode, createStudioAssetNode } from './studioAssetActions'
import { NeonJellyViolet } from './StudioMascots'

type AspectPresetKey = 'free' | '9:16' | '16:9' | '1:1' | '4:3' | '3:4'

const ASPECT_PRESETS: Array<{ key: AspectPresetKey; label: string; ratio: number | null }> = [
  { key: 'free', label: '自由裁剪', ratio: null },
  { key: '9:16', label: '9:16', ratio: 9 / 16 },
  { key: '16:9', label: '16:9', ratio: 16 / 9 },
  { key: '1:1', label: '1:1', ratio: 1 },
  { key: '4:3', label: '4:3', ratio: 4 / 3 },
  { key: '3:4', label: '3:4', ratio: 3 / 4 },
]

export function StudioCropMirrorModal({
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
  const [naturalSize, setNaturalSize] = React.useState<{ width: number; height: number } | null>(null)
  const [rect, setRect] = React.useState<CropRect>({ x: 0, y: 0, w: 100, h: 100 })
  const [aspectKey, setAspectKey] = React.useState<AspectPresetKey>('free')
  const [flipH, setFlipH] = React.useState(false)
  const [flipV, setFlipV] = React.useState(false)
  const [rotation, setRotation] = React.useState<0 | 90 | 180 | 270>(0)
  const [busy, setBusy] = React.useState(false)
  const [error, setError] = React.useState('')

  const stageRef = React.useRef<HTMLDivElement | null>(null)
  const dragRef = React.useRef<{
    handle: CropHandle
    startX: number
    startY: number
    startRect: CropRect
    scaleX: number
    scaleY: number
  } | null>(null)

  React.useEffect(() => {
    if (!asset?.imageUrl) return
    setAspectKey('free')
    setFlipH(false)
    setFlipV(false)
    setRotation(0)
    setError('')
    setNaturalSize(null)
  }, [asset?.id, asset?.imageUrl])

  const ratio = ASPECT_PRESETS.find((item) => item.key === aspectKey)?.ratio ?? null

  const handleImageLoaded = (event: React.SyntheticEvent<HTMLImageElement>) => {
    const img = event.currentTarget
    const width = img.naturalWidth || 1024
    const height = img.naturalHeight || 1024
    setNaturalSize({ width, height })
    setRect({
      x: Math.round(width * 0.08),
      y: Math.round(height * 0.08),
      w: Math.round(width * 0.84),
      h: Math.round(height * 0.84),
    })
  }

  const selectAspect = (nextKey: AspectPresetKey) => {
    setAspectKey(nextKey)
    if (!naturalSize) return
    const nextRatio = ASPECT_PRESETS.find((item) => item.key === nextKey)?.ratio ?? null
    setRect((prev) => fitCropAspect(prev, naturalSize, nextRatio))
  }

  const startDrag = (event: React.PointerEvent, handle: CropHandle) => {
    if (busy || !naturalSize || !stageRef.current) return
    event.preventDefault()
    event.stopPropagation()
    const bounds = stageRef.current.getBoundingClientRect()
    if (!bounds.width || !bounds.height) return
    dragRef.current = {
      handle,
      startX: event.clientX,
      startY: event.clientY,
      startRect: rect,
      scaleX: naturalSize.width / bounds.width,
      scaleY: naturalSize.height / bounds.height,
    }
    ;(event.currentTarget as HTMLElement).setPointerCapture(event.pointerId)
  }

  const onPointerMove = (event: React.PointerEvent) => {
    const drag = dragRef.current
    if (!drag || !naturalSize) return
    const dx = (event.clientX - drag.startX) * drag.scaleX
    const dy = (event.clientY - drag.startY) * drag.scaleY
    setRect(moveCropRect(drag.startRect, drag.handle, dx, dy, naturalSize, ratio))
  }

  const onPointerUp = () => {
    dragRef.current = null
  }

  const exportAndSave = async (mode: 'replace' | 'create') => {
    if (!asset?.imageUrl || !naturalSize || busy) return
    setBusy(true)
    setError('')
    let release: (() => void) | null = null
    try {
      const source = await loadEditableImageSource(asset.imageUrl)
      release = source.release

      // 先将原图按镜像绘制到源尺寸离屏画布，保证裁剪坐标与屏幕预览完全一致
      const transformed = document.createElement('canvas')
      transformed.width = naturalSize.width
      transformed.height = naturalSize.height
      const tctx = transformed.getContext('2d')
      if (!tctx) throw new Error('浏览器 Canvas 上下文不可用')
      tctx.save()
      tctx.translate(flipH ? naturalSize.width : 0, flipV ? naturalSize.height : 0)
      tctx.scale(flipH ? -1 : 1, flipV ? -1 : 1)
      tctx.drawImage(source.image, 0, 0, naturalSize.width, naturalSize.height)
      tctx.restore()

      const cropW = Math.max(1, Math.round(rect.w))
      const cropH = Math.max(1, Math.round(rect.h))
      const swapAxes = rotation === 90 || rotation === 270
      const out = document.createElement('canvas')
      out.width = swapAxes ? cropH : cropW
      out.height = swapAxes ? cropW : cropH
      const octx = out.getContext('2d')
      if (!octx) throw new Error('浏览器 Canvas 上下文不可用')

      octx.save()
      octx.translate(out.width / 2, out.height / 2)
      octx.rotate((rotation * Math.PI) / 180)
      octx.drawImage(
        transformed,
        Math.round(rect.x),
        Math.round(rect.y),
        cropW,
        cropH,
        -cropW / 2,
        -cropH / 2,
        cropW,
        cropH,
      )
      octx.restore()

      const blob = await new Promise<Blob>((resolve, reject) => {
        out.toBlob((result) => (result ? resolve(result) : reject(new Error('导出裁剪图片失败'))), 'image/png')
      })

      const hosted = await uploadCanvasImageBlob({
        blob,
        label: mode === 'replace' ? asset.name : `${asset.name} · 裁剪版`,
        filePrefix: 'studio-crop',
        ownerNodeId: asset.id,
        projectId: scope?.projectId,
      })

      if (mode === 'replace') {
        await applyHostedImageToAssetNode(asset.id, hosted, scope)
        onCompleted(`已将裁剪/镜像结果更新到「${asset.name}」`)
      } else {
        await createStudioAssetNode(
          {
            name: `${asset.name} · 裁剪版`,
            type: asset.type,
            prompt: asset.prompt,
            ratio: aspectKey === 'free' ? asset.ratio : aspectKey,
            imageUrl: hosted.url,
            assetId: hosted.assetId,
            modelKey: asset.modelKey,
            modelLabel: asset.modelLabel,
          },
          scope,
        )
        onCompleted(`已将裁剪/镜像结果另存为新资产「${asset.name} · 裁剪版」`)
      }
      onClose()
    } catch (cause: unknown) {
      setError(cause instanceof Error ? cause.message : '裁剪保存失败')
    } finally {
      release?.()
      setBusy(false)
    }
  }

  const leftPct = naturalSize ? (rect.x / naturalSize.width) * 100 : 10
  const topPct = naturalSize ? (rect.y / naturalSize.height) * 100 : 10
  const widthPct = naturalSize ? (rect.w / naturalSize.width) * 100 : 80
  const heightPct = naturalSize ? (rect.h / naturalSize.height) * 100 : 80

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
                <div style={{ fontSize: 14, fontWeight: 700 }}>自由裁剪与镜像 · {asset.name}</div>
                <div style={{ fontSize: 11, color: 'var(--jls-ink-3)' }}>
                  拖动裁剪框四角或中心微调构图，支持水平/垂直镜像与 90° 旋转
                </div>
              </div>
            </div>
            <button type="button" className="jls-btn-ghost" disabled={busy} onClick={onClose}>
              关闭
            </button>
          </div>

          {/* 比例与镜像工具条 */}
          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5 }}>
              {ASPECT_PRESETS.map((preset) => (
                <button
                  key={preset.key}
                  type="button"
                  disabled={busy}
                  onClick={() => selectAspect(preset.key)}
                  className={aspectKey === preset.key ? 'jls-btn-primary' : 'jls-btn-ghost'}
                  style={{ padding: '4px 10px', fontSize: 11 }}
                >
                  {preset.label}
                </button>
              ))}
            </div>

            <div style={{ display: 'flex', gap: 6 }}>
              <button
                type="button"
                disabled={busy}
                className={flipH ? 'jls-btn-lime' : 'jls-btn-ghost'}
                style={{ padding: '4px 10px', fontSize: 11 }}
                onClick={() => setFlipH((prev) => !prev)}
              >
                ⇄ 水平镜像
              </button>
              <button
                type="button"
                disabled={busy}
                className={flipV ? 'jls-btn-lime' : 'jls-btn-ghost'}
                style={{ padding: '4px 10px', fontSize: 11 }}
                onClick={() => setFlipV((prev) => !prev)}
              >
                ⇅ 垂直镜像
              </button>
              <button
                type="button"
                disabled={busy}
                className="jls-btn-ghost"
                style={{ padding: '4px 10px', fontSize: 11 }}
                onClick={() => setRotation((prev) => (((prev + 90) % 360) as 0 | 90 | 180 | 270))}
              >
                ↻ 旋转 {rotation}°
              </button>
            </div>
          </div>

          {/* 裁剪交互舞台 */}
          <div
            style={{
              borderRadius: 12,
              overflow: 'hidden',
              border: '1px solid var(--jls-hair-strong)',
              background: 'var(--jls-inset)',
              display: 'flex',
              justifyContent: 'center',
              alignItems: 'center',
              padding: 12,
              minHeight: 280,
            }}
          >
            {asset.imageUrl && (
              <div
                ref={stageRef}
                onPointerMove={onPointerMove}
                onPointerUp={onPointerUp}
                style={{ position: 'relative', display: 'inline-block', userSelect: 'none', touchAction: 'none' }}
              >
                <img
                  src={asset.imageUrl}
                  alt={asset.name}
                  onLoad={handleImageLoaded}
                  draggable={false}
                  style={{
                    display: 'block',
                    maxHeight: 390,
                    maxWidth: '100%',
                    objectFit: 'contain',
                    transform: `scale(${flipH ? -1 : 1}, ${flipV ? -1 : 1})`,
                    transition: 'transform 0.16s ease',
                  }}
                />
                {naturalSize && (
                  <div
                    onPointerDown={(e) => startDrag(e, 'move')}
                    style={{
                      position: 'absolute',
                      left: `${leftPct}%`,
                      top: `${topPct}%`,
                      width: `${widthPct}%`,
                      height: `${heightPct}%`,
                      border: '2px solid var(--jls-done)',
                      boxShadow: '0 0 0 9999px color-mix(in srgb, black 52%, transparent)',
                      cursor: 'move',
                    }}
                  >
                    {(['tl', 'tr', 'bl', 'br'] as const).map((handle) => (
                      <span
                        key={handle}
                        onPointerDown={(e) => startDrag(e, handle)}
                        style={{
                          position: 'absolute',
                          width: 12,
                          height: 12,
                          borderRadius: 3,
                          background: 'var(--jls-accent)',
                          border: '2px solid var(--jls-on-accent)',
                          cursor: handle === 'tl' || handle === 'br' ? 'nwse-resize' : 'nesw-resize',
                          left: handle.includes('l') ? -6 : undefined,
                          right: handle.includes('r') ? -6 : undefined,
                          top: handle.includes('t') ? -6 : undefined,
                          bottom: handle.includes('b') ? -6 : undefined,
                        }}
                      />
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>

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
            <span style={{ fontSize: 11, color: 'var(--jls-ink-3)', fontFamily: 'monospace' }}>
              {naturalSize ? `输出尺寸：${Math.round(rect.w)} × ${Math.round(rect.h)} px${rotation ? `（旋转 ${rotation}°）` : ''}` : '正在读取图片尺寸…'}
            </span>
            <div style={{ display: 'flex', gap: 8 }}>
              <button
                type="button"
                className="jls-btn-ghost"
                disabled={busy || !naturalSize}
                onClick={() => void exportAndSave('create')}
              >
                另存为新资产卡片
              </button>
              <button
                type="button"
                className="jls-btn-primary"
                disabled={busy || !naturalSize}
                onClick={() => void exportAndSave('replace')}
              >
                {busy ? '导出保存中…' : '替换当前资产主图'}
              </button>
            </div>
          </div>
        </div>
      )}
    </Modal>
  )
}
