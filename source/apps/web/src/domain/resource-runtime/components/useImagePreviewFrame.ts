import React from 'react'
import { imagePreviewFrameCache } from '../services/decodedPreviewFrameCache'

/** Retains actual node pixels while virtualization or LOD rebuilds the native image. */
export function useImagePreviewFrame(src: string, enabled: boolean) {
  const canvasRef = React.useRef<HTMLCanvasElement>(null)
  const sourceRef = React.useRef(src)
  sourceRef.current = src
  const [failure, setFailure] = React.useState<{ src: string; message: string } | null>(null)
  const frame = enabled ? imagePreviewFrameCache.get(src) : undefined
  const report = React.useCallback((cause: unknown) => {
    const message = cause instanceof Error ? cause.message : String(cause)
    console.error('[image-preview-frame]', message)
    setFailure({ src, message })
  }, [src])

  React.useLayoutEffect(() => {
    if (!frame || !canvasRef.current) return
    try { imagePreviewFrameCache.paint(src, frame, canvasRef.current) } catch (cause) { report(cause) }
  }, [frame, report, src])

  const remember = React.useCallback((image: HTMLImageElement, renderUrl: string) => {
    if (!enabled || sourceRef.current !== src || !image.isConnected) return
    if (image.getAttribute('src') !== renderUrl) return
    if (image.currentSrc && image.currentSrc !== new URL(renderUrl, image.ownerDocument.baseURI).href) return
    try { imagePreviewFrameCache.captureImage(src, image) } catch (cause) { report(cause) }
  }, [enabled, report, src])

  return { frame, canvasRef, remember, error: failure?.src === src ? failure.message : null }
}
