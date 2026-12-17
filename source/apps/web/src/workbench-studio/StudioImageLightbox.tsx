import React from 'react'
import { createPortal } from 'react-dom'
import { IconFolderOpen, IconX } from '@tabler/icons-react'
import { revealLocalMediaFile } from '../ui/desktop-media/revealLocalMedia'
import { downloadStudioImage } from './studioAssetActions'

export type StudioLightboxImage = {
  url: string
  title: string
  subtitle?: string
}

type StudioImageLightboxProps = {
  image: StudioLightboxImage | null
  onClose: () => void
}

/** 无框大图预览：直接按图片实际比例/尺寸展示，并实时显示原图真实分辨率与 1:1 清晰度检视切换 */
export function StudioImageLightbox({ image, onClose }: StudioImageLightboxProps): JSX.Element | null {
  const [naturalSize, setNaturalSize] = React.useState<{ width: number; height: number } | null>(null)
  const [renderedSize, setRenderedSize] = React.useState<{ width: number; height: number } | null>(null)
  const [actualSizeMode, setActualSizeMode] = React.useState(false)
  const [downloading, setDownloading] = React.useState(false)
  const [downloadNote, setDownloadNote] = React.useState('')
  const imgRef = React.useRef<HTMLImageElement | null>(null)
  const containerRef = React.useRef<HTMLDivElement | null>(null)
  const dragRef = React.useRef<{ startX: number; startY: number; scrollLeft: number; scrollTop: number } | null>(null)

  React.useEffect(() => {
    setNaturalSize(null)
    setRenderedSize(null)
    setActualSizeMode(false)
    setDownloading(false)
    setDownloadNote('')
  }, [image?.url])

  React.useEffect(() => {
    if (!image) return
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault()
        onClose()
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [image, onClose])

  const syncRenderedSize = React.useCallback(() => {
    const el = imgRef.current
    if (!el) return
    const rect = el.getBoundingClientRect()
    if (rect.width > 0 && rect.height > 0) {
      setRenderedSize({ width: Math.round(rect.width), height: Math.round(rect.height) })
    }
  }, [])

  React.useEffect(() => {
    if (!image) return
    const handleResize = () => syncRenderedSize()
    window.addEventListener('resize', handleResize)
    const raf = window.requestAnimationFrame(syncRenderedSize)
    return () => {
      window.removeEventListener('resize', handleResize)
      window.cancelAnimationFrame(raf)
    }
  }, [image, actualSizeMode, naturalSize, syncRenderedSize])

  if (!image) return null

  const hasDesktopTitleBar =
    typeof window !== 'undefined' && Boolean(window.mingDesktop?.setTitleBarOverlay)

  const zoomPercent =
    naturalSize && renderedSize && naturalSize.width > 0
      ? Math.round((renderedSize.width / naturalSize.width) * 100)
      : null

  const isExceedingViewport =
    naturalSize !== null &&
    (naturalSize.width > window.innerWidth * 0.94 || naturalSize.height > window.innerHeight * 0.9)

  const handleMouseDown = (event: React.MouseEvent<HTMLImageElement>) => {
    if (!actualSizeMode || !containerRef.current) return
    event.preventDefault()
    dragRef.current = {
      startX: event.clientX,
      startY: event.clientY,
      scrollLeft: containerRef.current.scrollLeft,
      scrollTop: containerRef.current.scrollTop,
    }
  }

  const handleMouseMove = (event: React.MouseEvent<HTMLDivElement>) => {
    if (!dragRef.current || !containerRef.current) return
    const dx = event.clientX - dragRef.current.startX
    const dy = event.clientY - dragRef.current.startY
    containerRef.current.scrollLeft = dragRef.current.scrollLeft - dx
    containerRef.current.scrollTop = dragRef.current.scrollTop - dy
  }

  const handleMouseUp = () => {
    dragRef.current = null
  }

  return createPortal(
    <div
      ref={containerRef}
      role="dialog"
      aria-modal="true"
      aria-label={image.title}
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose()
      }}
      onMouseMove={handleMouseMove}
      onMouseUp={handleMouseUp}
      onMouseLeave={handleMouseUp}
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 2400,
        background: 'color-mix(in srgb, black 86%, transparent)',
        backdropFilter: 'blur(6px)',
        display: 'flex',
        alignItems: actualSizeMode && isExceedingViewport ? 'flex-start' : 'center',
        justifyContent: actualSizeMode && isExceedingViewport ? 'flex-start' : 'center',
        overflow: actualSizeMode ? 'auto' : 'hidden',
        padding: actualSizeMode ? '64px 24px 72px' : hasDesktopTitleBar ? '54px 18px 68px' : '18px 18px 68px',
      }}
    >
      {/* 无框原图：不包卡片容器，直接按图片实际尺寸/比例贴合显示 */}
      <img
        ref={imgRef}
        src={image.url}
        alt={image.title}
        draggable={false}
        onLoad={(event) => {
          const el = event.currentTarget
          if (el.naturalWidth > 0 && el.naturalHeight > 0) {
            setNaturalSize({ width: el.naturalWidth, height: el.naturalHeight })
          }
          window.requestAnimationFrame(syncRenderedSize)
        }}
        onDoubleClick={() => {
          if (isExceedingViewport || actualSizeMode) setActualSizeMode((prev) => !prev)
        }}
        onMouseDown={handleMouseDown}
        onClick={(event) => event.stopPropagation()}
        style={{
          display: 'block',
          margin: 'auto',
          borderRadius: 6,
          boxShadow: '0 22px 64px color-mix(in srgb, black 65%, transparent)',
          cursor: actualSizeMode ? 'grab' : isExceedingViewport ? 'zoom-in' : 'default',
          ...(actualSizeMode && naturalSize
            ? {
                width: naturalSize.width,
                height: naturalSize.height,
                maxWidth: 'none',
                maxHeight: 'none',
              }
            : {
                maxWidth: '94vw',
                maxHeight: hasDesktopTitleBar ? 'calc(100vh - 122px)' : '86vh',
                width: 'auto',
                height: 'auto',
                objectFit: 'contain',
              }),
        }}
      />

      {/* 右上角显眼关闭按钮：主动避让桌面端系统标题栏（- □ ×），避免误点关闭软件 */}
      <button
        type="button"
        className="jls-lightbox-close-btn"
        onClick={onClose}
        title="关闭图片预览 (Esc)"
        aria-label="关闭图片预览"
        style={{
          top: hasDesktopTitleBar ? 54 : 18,
          right: 22,
        }}
      >
        <IconX size={16} stroke={2.2} aria-hidden="true" />
        <span>关闭</span>
      </button>

      {/* 底部悬浮信息胶囊：展示原图真实分辨率、缩放比例与 1:1 切换 */}
      <div
        onClick={(event) => event.stopPropagation()}
        style={{
          position: 'fixed',
          left: '50%',
          bottom: 18,
          transform: 'translateX(-50%)',
          zIndex: 2410,
          display: 'inline-flex',
          alignItems: 'center',
          gap: 10,
          maxWidth: '92vw',
          padding: '7px 14px',
          borderRadius: 999,
          background: 'var(--jl-dialog-shell)',
          border: '1px solid color-mix(in srgb, var(--jls-on-accent) 16%, transparent)',
          boxShadow: '0 10px 30px color-mix(in srgb, black 45%, transparent)',
          backdropFilter: 'blur(10px)',
          color: 'var(--jl-dialog-heading)',
          fontSize: 12,
          whiteSpace: 'nowrap',
        }}
      >
        <span style={{ fontWeight: 700, maxWidth: 260, overflow: 'hidden', textOverflow: 'ellipsis' }}>
          {image.title}
        </span>

        {image.subtitle && (
          <span style={{ color: 'var(--jl-dialog-muted)' }}>{image.subtitle}</span>
        )}

        <span
          style={{
            padding: '2px 8px',
            borderRadius: 999,
            background: 'color-mix(in srgb, var(--jls-accent) 22%, transparent)',
            border: '1px solid color-mix(in srgb, var(--jls-accent) 48%, transparent)',
            color: 'var(--jls-accent-soft-ink)',
            fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace',
            fontWeight: 700,
            fontSize: 12,
          }}
        >
          {naturalSize ? `${naturalSize.width} × ${naturalSize.height}` : '读取分辨率…'}
        </span>

        {zoomPercent !== null && (
          <span
            style={{
              color: 'color-mix(in srgb, var(--jls-on-accent) 72%, transparent)',
              fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace',
              fontSize: 11.5,
            }}
          >
            {zoomPercent}%
          </span>
        )}

        {(isExceedingViewport || actualSizeMode) && (
          <button
            type="button"
            onClick={() => setActualSizeMode((prev) => !prev)}
            style={{
              border: '1px solid color-mix(in srgb, var(--jls-on-accent) 24%, transparent)',
              borderRadius: 999,
              padding: '2px 9px',
              background: actualSizeMode ? 'color-mix(in srgb, var(--jls-accent) 34%, transparent)' : 'color-mix(in srgb, var(--jls-on-accent) 10%, transparent)',
              color: 'var(--jls-on-accent)',
              fontSize: 11.5,
              fontWeight: 600,
              cursor: 'pointer',
            }}
          >
            {actualSizeMode ? '适应屏幕' : '1:1 原尺寸'}
          </button>
        )}

        <button
          type="button"
          disabled={downloading}
          title={downloadNote || '直接打开该图片在本机文件夹中的存放位置（零复制）'}
          onClick={async () => {
            if (downloading) return
            setDownloading(true)
            setDownloadNote('')
            try {
              const res = await revealLocalMediaFile(image.url)
              if (res.status === 'revealed' || res.status === 'opened-folder') {
                setDownloadNote('已打开位置')
              } else if (res.status === 'external' || res.status === 'unsupported') {
                await downloadStudioImage(image.url, image.title)
                setDownloadNote('已另存副本')
              } else {
                setDownloadNote(res.message)
              }
            } catch (cause: unknown) {
              setDownloadNote(cause instanceof Error ? cause.message : '打开位置失败')
            } finally {
              setDownloading(false)
            }
          }}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 4,
            border: '1px solid color-mix(in srgb, var(--jls-on-accent) 24%, transparent)',
            borderRadius: 999,
            padding: '2px 10px',
            background: 'color-mix(in srgb, var(--jls-on-accent) 12%, transparent)',
            color: 'var(--jls-on-accent)',
            fontSize: 11.5,
            fontWeight: 600,
            cursor: downloading ? 'wait' : 'pointer',
            opacity: downloading ? 0.65 : 1,
          }}
        >
          <IconFolderOpen size={13} />
          <span>{downloading ? '定位中…' : downloadNote || '打开所在位置'}</span>
        </button>
      </div>
    </div>,
    document.body,
  )
}
