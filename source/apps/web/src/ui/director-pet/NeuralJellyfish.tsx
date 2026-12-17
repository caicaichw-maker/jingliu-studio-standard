import React from 'react'
import { paintJellyfish, type JellyfishPose } from './jellyfishPainter'

type Props = { pose?: JellyfishPose; animated?: boolean; paused?: boolean; working?: boolean; className?: string }

/** One bounded companion loop; message avatars render a static frame. */
export function NeuralJellyfish({pose = 'floating', animated = true, paused = false, working = false, className}: Props): JSX.Element {
  const ref = React.useRef<HTMLCanvasElement>(null)
  React.useEffect(() => {
    const canvas = ref.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    const preference = window.matchMedia('(prefers-reduced-motion: reduce)')
    let frame = 0, last = 0, seconds = 0, intersecting = true, previous = 0, draws = 0, reduced = preference.matches
    const paint = (): void => {
      const bounds = canvas.getBoundingClientRect(), density = Math.min(window.devicePixelRatio || 1, 2)
      const width = Math.max(1, Math.round((bounds.width || 116) * density)), height = Math.max(1, Math.round((bounds.height || 116) * density))
      if (canvas.width !== width || canvas.height !== height) {canvas.width = width; canvas.height = height}
      ctx.setTransform(width / 116,0,0,height / 116,0,0); paintJellyfish(ctx, seconds, pose, working)
      canvas.dataset.draws = String(++draws)
    }
    const canAnimate = (): boolean => animated && !paused && !reduced && intersecting && document.visibilityState !== 'hidden'
    const tick = (now: number): void => {
      if (!canAnimate()) return
      if (now - last >= 42) {seconds += previous ? Math.min(.12, (now - previous) / 1000) : .042; previous = now; last = now; paint()}
      frame = window.requestAnimationFrame(tick)
    }
    const sync = (): void => {
      window.cancelAnimationFrame(frame); previous = 0; canvas.dataset.motion = canAnimate() ? 'running' : 'still'
      if (canAnimate()) frame = window.requestAnimationFrame(tick)
      else paint()
    }
    paint(); sync()
    const observer = typeof IntersectionObserver !== 'undefined' ? new IntersectionObserver(entries => {intersecting = entries[0]?.isIntersecting ?? false; sync()}) : null
    observer?.observe(canvas)
    const resize = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(paint) : null
    resize?.observe(canvas)
    const onPreference = (event: MediaQueryListEvent): void => {reduced = event.matches; sync()}
    document.addEventListener('visibilitychange', sync); preference.addEventListener('change', onPreference)
    return () => {window.cancelAnimationFrame(frame); observer?.disconnect(); resize?.disconnect(); document.removeEventListener('visibilitychange', sync); preference.removeEventListener('change', onPreference)}
  }, [pose, animated, paused, working])
  return <canvas ref={ref} className={className} data-neural-jellyfish={pose} aria-hidden="true" style={{display:'block',width:'100%',height:'100%',pointerEvents:'none'}} />
}
