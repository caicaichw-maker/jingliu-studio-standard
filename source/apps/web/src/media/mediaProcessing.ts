import { demuxVideo, type DemuxedVideo, type DemuxOutputs } from '../utils/demuxVideo'
import { captureFramesAtTimes } from '../utils/videoFrameExtractor'

export type CapturedFrame = {
  blob: Blob
  objectUrl: string
  time: number
}

export type FrameCaptureOptions = {
  mimeType?: string
  quality?: number
}

/**
 * 媒体处理适配层：Web 端用浏览器内的 ffmpeg.wasm / video+canvas，
 * 桌面端（Electron/Tauri）可在启动时注册基于原生 ffmpeg 的实现。
 * 业务代码只依赖这个接口，打包客户端时不需要改业务逻辑。
 */
export type MediaProcessingAdapter = {
  demuxVideo: (sourceUrl: string, outputs: DemuxOutputs) => Promise<DemuxedVideo>
  captureFrames: (
    source: { url: string },
    times: number[],
    options?: FrameCaptureOptions,
  ) => Promise<CapturedFrame[]>
}

export const webMediaProcessingAdapter: MediaProcessingAdapter = {
  demuxVideo: (sourceUrl, outputs) => demuxVideo(sourceUrl, outputs),
  captureFrames: async (source, times, options) => {
    const result = await captureFramesAtTimes({ type: 'url', url: source.url }, times, options)
    return result.frames.map((frame) => ({
      blob: frame.blob,
      objectUrl: frame.objectUrl,
      time: typeof frame.time === 'number' ? frame.time : 0,
    }))
  },
}

type DesktopMediaBridge = Partial<MediaProcessingAdapter>

let currentAdapter: MediaProcessingAdapter = webMediaProcessingAdapter

/**
 * 桌面壳注入方式：`window.__TAPCANVAS_MEDIA_ADAPTER__ = { demuxVideo, captureFrames }`，
 * 在应用启动、任何媒体动作发生前注册即可。
 */
export function registerMediaProcessingAdapter(next: DesktopMediaBridge): void {
  currentAdapter = {
    demuxVideo: next.demuxVideo ?? webMediaProcessingAdapter.demuxVideo,
    captureFrames: next.captureFrames ?? webMediaProcessingAdapter.captureFrames,
  }
}

export function resetMediaProcessingAdapter(): void {
  currentAdapter = webMediaProcessingAdapter
}

export function getMediaProcessingAdapter(): MediaProcessingAdapter {
  return currentAdapter
}

const injected = (globalThis as { __TAPCANVAS_MEDIA_ADAPTER__?: DesktopMediaBridge })
  .__TAPCANVAS_MEDIA_ADAPTER__
if (injected) registerMediaProcessingAdapter(injected)
