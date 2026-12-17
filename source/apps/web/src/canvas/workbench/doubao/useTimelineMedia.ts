import { useEffect, useState } from 'react'
import { US_PER_SECOND } from '../../nodes/taskNode/components/composeClipWindow'

export type MediaInfo = { durationUs: number; error?: string }

function readMetadata(url: string, signal: AbortSignal): Promise<MediaInfo> {
  return new Promise(resolve => {
    const video = document.createElement('video')
    function finish(info: MediaInfo) {
      window.clearTimeout(timeout)
      signal.removeEventListener('abort', cancel)
      video.onloadedmetadata = video.onerror = null
      video.removeAttribute('src')
      video.load()
      resolve(info)
    }
    const cancel = () => finish({ durationUs: 0 })
    const timeout = window.setTimeout(() => finish({ durationUs: 0, error: '读取视频信息超时' }), 15000)
    signal.addEventListener('abort', cancel, { once: true })
    video.preload = 'metadata'
    video.onloadedmetadata = () => {
      const durationUs = Math.round(video.duration * US_PER_SECOND)
      finish(Number.isSafeInteger(durationUs) && durationUs > 0 ? { durationUs } : { durationUs: 0, error: '视频时长不可用' })
    }
    video.onerror = () => finish({ durationUs: 0, error: '视频文件无法读取' })
    video.src = url
  })
}

export function useTimelineMedia(urls: string[], active: boolean) {
  const [info, setInfo] = useState<Record<string, MediaInfo>>({})
  const [retry, setRetry] = useState(0)
  const sources = JSON.stringify([...new Set(urls)].sort())
  useEffect(() => {
    if (!active) return
    const controller = new AbortController()
    const pending = (JSON.parse(sources) as string[]).filter(url => !info[url])
    async function work() {
      while (!controller.signal.aborted && pending.length) {
        const url = pending.shift()!
        const result = await readMetadata(url, controller.signal)
        if (!controller.signal.aborted) setInfo(current => ({ ...current, [url]: result }))
      }
    }
    void Promise.all(Array.from({ length: Math.min(3, pending.length) }, work))
    return () => controller.abort()
    // Results are cached for this canvas. Retry clears failed probes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sources, active, retry])
  return { info, retry: () => {
    setInfo(current => Object.fromEntries(Object.entries(current).filter(([, result]) => !result.error)))
    setRetry(value => value + 1)
  } }
}
