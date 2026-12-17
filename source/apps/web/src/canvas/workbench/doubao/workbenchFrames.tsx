import { useEffect, useRef, useState } from 'react'
import { IconMovie } from '@tabler/icons-react'
import { captureFramesAtTimes, type CapturedFrame } from '../../../utils/videoFrameExtractor'

type CacheEntry = { frames: Promise<CapturedFrame[]>; readers: number }
const cache = new Map<string, CacheEntry>()
let queue = Promise.resolve()
const maxEntries = 72

function prune() {
  for (const [key, entry] of cache) {
    if (cache.size <= maxEntries) break
    if (entry.readers > 0) continue
    cache.delete(key)
    void entry.frames.then(frames => frames.forEach(frame => URL.revokeObjectURL(frame.objectUrl)))
  }
}

function acquire(url: string, start: number, end: number, count: number) {
  const key = JSON.stringify([url, start, end, count])
  let entry = cache.get(key)
  if (entry) cache.delete(key)
  else {
    const times = Array.from({ length: count }, (_, index) => (start + (end - start) * index / count) / 1_000_000)
    const frames = queue.then(async () => {
      if (cache.get(key)?.readers === 0 || !cache.has(key)) return []
      try { return (await captureFramesAtTimes({ type: 'url', url }, times, { quality: 0.64, maxWidth: 168 })).frames }
      catch (error) { console.warn('[workbench-frames]', error); return [] }
    })
    queue = frames.then(() => undefined)
    entry = { frames, readers: 0 }
  }
  entry.readers++
  cache.set(key, entry)
  prune()
  const retained = entry
  return {
    frames: entry.frames,
    release() {
      retained.readers--
      void retained.frames.then(frames => {
        if (!frames.length && !retained.readers && cache.get(key) === retained) cache.delete(key)
        prune()
      })
    },
  }
}

export function WorkbenchFrames({ url, start = 0, end = 0, count = 1, tiled = false, deferNew = false }: {
  url: string | null; start?: number; end?: number; count?: number; tiled?: boolean; deferNew?: boolean
}) {
  const ref = useRef<HTMLSpanElement>(null)
  const [visible, setVisible] = useState(false)
  const [frames, setFrames] = useState<CapturedFrame[]>([])
  useEffect(() => {
    if (!ref.current || !url || visible || deferNew) return
    const observer = new IntersectionObserver(([entry]) => {
      if (entry?.isIntersecting) { setVisible(true); observer.disconnect() }
    }, { rootMargin: '64px' })
    observer.observe(ref.current)
    return () => observer.disconnect()
  }, [url, visible, deferNew])
  useEffect(() => {
    if (!visible || !url) return
    let live = true
    const request = acquire(url, start, end, count)
    setFrames([])
    void request.frames.then(result => { if (live) setFrames(result) })
    return () => { live = false; request.release() }
  }, [url, start, end, count, visible])
  return <span className="dw-static-frames" ref={ref} aria-hidden="true">
    {frames.length ? frames.map(frame => tiled
      ? <span className="dw-frame-tile" key={frame.objectUrl} style={{ backgroundImage: `url("${frame.objectUrl}")` }}/>
      : <img key={frame.objectUrl} src={frame.objectUrl} alt="" draggable={false}/>) : <IconMovie size={17}/>}
  </span>
}
