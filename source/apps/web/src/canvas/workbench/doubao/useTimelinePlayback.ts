import { useWorkbenchWindow } from '../detachedWorkbench'
import { useEffect, useRef, useState } from 'react'
import { US_PER_SECOND } from '../../nodes/taskNode/components/composeClipWindow'

type PlaybackInput = {
  active: boolean
  url: string | null
  segmentId: string | undefined
  startUs: number
  endUs: number
  atUs: number
  onBoundary: () => void
  onStop: (atUs: number) => void
  onFrame: (atUs: number) => void
}

export function useTimelinePlayback(input: PlaybackInput) {
  const display = useWorkbenchWindow()
  const ref = useRef<HTMLVideoElement>(null)
  const transition = useRef<HTMLCanvasElement>(null)
  const [playing, setPlaying] = useState(false)
  const [error, setError] = useState('')
  const latest = useRef(input)
  latest.current = input

  function holdFrame() {
    const player = ref.current
    const canvas = transition.current
    // Rapid scrubbing may replace the video again before its first frame arrives.
    // Keep the existing cover rather than overwriting it with an undecoded image.
    if (!canvas || !canvas.hidden || !player || player.seeking || !player.videoWidth || player.readyState < 2) return
    const context = canvas.getContext('2d')
    if (!context) return
    canvas.width = player.videoWidth
    canvas.height = player.videoHeight
    context.drawImage(player, 0, 0)
    canvas.hidden = false
  }

  function stop() {
    const player = ref.current
    if (playing && player) latest.current.onStop(Math.round(player.currentTime * US_PER_SECOND))
    player?.pause()
    if (transition.current) transition.current.hidden = true
    setPlaying(false)
  }

  useEffect(() => {
    const player = ref.current
    if (!input.active || !player || !input.url) {
      setPlaying(false)
      return
    }
    let frame = 0, disposed = false, revealFrame = 0
    const paint = () => {
      if (disposed) return
      const at = Math.round(player.currentTime * US_PER_SECOND)
      if (latest.current.segmentId !== input.segmentId || latest.current.url !== input.url) return
      latest.current.onFrame(at)
      if (at >= latest.current.endUs || player.ended) {
        holdFrame()
        player.pause()
        latest.current.onBoundary()
      } else frame = display.requestAnimationFrame(paint)
    }
    let presentedFrame = 0
    const reveal = () => {
      if (!disposed && transition.current) transition.current.hidden = true
    }
    const presented = (_now: number, metadata: VideoFrameCallbackMetadata) => {
      if (disposed) return
      // A callback may describe the frame from before an asynchronous seek.
      const target = input.atUs / US_PER_SECOND
      if (player.seeking || metadata.mediaTime + 0.05 < target || (!playing && metadata.mediaTime > target + 0.1)) {
        presentedFrame = player.requestVideoFrameCallback(presented)
        return
      }
      // rVFC runs before compositing. Keep the outgoing frame until the incoming
      // video has actually had a paint opportunity, not just decoded a frame.
      revealFrame = display.requestAnimationFrame(() => {
        revealFrame = display.requestAnimationFrame(reveal)
      })
    }
    const begin = () => {
      player.currentTime = input.atUs / US_PER_SECOND
      presentedFrame = player.requestVideoFrameCallback(presented)
      if (playing) {
        void player.play().then(() => {
          if (!disposed) frame = display.requestAnimationFrame(paint)
        }, (failure: unknown) => {
          if (!disposed) {
            setError('无法播放：' + String(failure))
            setPlaying(false)
          }
        })
      }
    }
    const failed = () => { reveal(); setError('当前片段的视频无法播放'); setPlaying(false) }
    setError('')
    player.addEventListener('error', failed)
    if (player.readyState >= 1) begin()
    else player.addEventListener('loadedmetadata', begin, { once: true })
    return () => {
      disposed = true
      display.cancelAnimationFrame(frame)
      display.cancelAnimationFrame(revealFrame)
      player.cancelVideoFrameCallback(presentedFrame)
      player.pause()
      player.removeEventListener('loadedmetadata', begin)
      player.removeEventListener('error', failed)
    }
  }, [input.active, input.url, input.segmentId, input.atUs, input.endUs, playing, display])

  return { ref, transition, holdFrame, playing, start: () => setPlaying(true), stop, error }
}
