import React from 'react'
import { createNeuralPainter } from './neuralRenderer'
import { measureNeuralScene, type NeuralSceneVariant, type NeuralSceneMetrics } from './neuralSceneLayout'
import { useNeuralSceneSettings } from './neuralSceneSettings'
import { useNeuralSphereRotation } from './useNeuralSphereRotation'
import { readNeuralSceneTime, publishNeuralSceneTime } from './neuralSceneClock'

export function NeuralHomeScene({ variant = 'home', active = -1, onLayout }: { variant?: NeuralSceneVariant; active?: number; onLayout?: (layout: NeuralSceneMetrics) => void }): JSX.Element {
  const ref = React.useRef<HTMLCanvasElement>(null)
  const rotation = useNeuralSphereRotation()
  React.useEffect(() => {
    const canvas = ref.current
    if (!canvas) return
    const context = canvas.getContext('2d')
    if (!context) throw new Error('无法初始化球体画布，请检查浏览器图形支持。')
    const painter = createNeuralPainter(context, variant, active)
    // Cache the four directory entries once. Their hit areas share the canvas frame,
    // including pause/speed/reduced-motion/visibility, without another animation clock.
    const entries = variant === 'home' ? Array.from(canvas.parentElement!.querySelectorAll<HTMLElement>('[data-neural-home-node]')).map(element => ({ element, index: Number(element.dataset.neuralHomeNode) })) : []
    entries.forEach(({ element }) => { element.style.left = '0'; element.style.top = '0' })
    const media = window.matchMedia('(prefers-reduced-motion: reduce)')
    let width = 0, height = 0, seconds = readNeuralSceneTime(), last = performance.now(), frame = 0, visible = true, dirty = true
    let resetVersion = useNeuralSceneSettings.getState().resetVersion
    const canDraw = (): boolean => visible && !document.hidden && width > 0 && height > 0
    const schedule = (): void => {
      if (!frame && canDraw()) frame = window.requestAnimationFrame(tick)
    }
    const tick = (now: number): void => {
      frame = 0
      if (!canDraw()) return
      const settings = useNeuralSceneSettings.getState()
      const animate = settings.playback === 'playing' && (variant === 'home' || !media.matches)
      if (dirty || (animate && now - last >= 40)) {
        if (animate) seconds += Math.min((now - last) / 1000, .06) * settings.speed
        const positions = painter.paint(width, height, seconds, settings)
        if (positions) entries.forEach(({ element, index }) => {
          const position = positions[index]
          const halfLabel = width < 600 ? 49 : 76
          const x = Math.max(halfLabel, Math.min(width - halfLabel, position.x + (width < 600 ? 0 : position.size * .55)))
          const y = position.y + position.size * (width < 600 ? 1.85 : 2.12)
          element.style.transform = `translate3d(${x}px, ${y}px, 0) translateX(-50%)`
          element.style.setProperty('--neural-node-size', `${position.size}px`)
        })
        publishNeuralSceneTime(seconds)
        last = now; dirty = false
      }
      if (animate) schedule()
    }
    const sync = (): void => {
      window.cancelAnimationFrame(frame); frame = 0; last = performance.now(); dirty = true; schedule()
    }
    const unsubscribe = useNeuralSceneSettings.subscribe(settings => {
      if (settings.resetVersion !== resetVersion) { seconds = 0; resetVersion = settings.resetVersion }
      sync()
    })
    const highlight = (): void => {
      const entry = entries.find(({ element }) => element.matches(':focus-visible')) ??
        entries.find(({ element }) => element.matches(':hover'))
      if (painter.highlight(entry?.index ?? -1, seconds)) sync()
    }
    const highlightEvents = ['pointerenter', 'pointerleave', 'focus', 'blur'] as const
    entries.forEach(({ element }) => highlightEvents.forEach(event => element.addEventListener(event, highlight)))
    const resize = new ResizeObserver(entries => {
      const bounds = entries[0]?.contentRect
      if (!bounds) return
      width = bounds.width; height = bounds.height
      const metrics = measureNeuralScene(width, height, variant)
      onLayout?.(metrics)
      canvas.parentElement?.style.setProperty('--neural-core-radius', `${metrics.r}px`)
      canvas.parentElement?.style.setProperty('--neural-jelly-size', `${metrics.jellySize}px`)
      const density = Math.min(window.devicePixelRatio || 1, 1.5)
      canvas.width = Math.round(width * density); canvas.height = Math.round(height * density)
      context.setTransform(density, 0, 0, density, 0, 0); sync()
    })
    const intersection = new IntersectionObserver(entries => { visible = entries[0]?.isIntersecting ?? false; sync() })
    resize.observe(canvas); intersection.observe(canvas)
    document.addEventListener('visibilitychange', sync); media.addEventListener('change', sync)
    return () => {
      window.cancelAnimationFrame(frame); resize.disconnect(); intersection.disconnect(); unsubscribe()
      entries.forEach(({ element }) => highlightEvents.forEach(event => element.removeEventListener(event, highlight)))
      document.removeEventListener('visibilitychange', sync); media.removeEventListener('change', sync)
    }
  }, [variant, active, onLayout])
  return <>
    <canvas className="ming-neural-home__canvas" ref={ref} data-neural-variant={variant} aria-hidden="true"/>
    {variant === 'home' && <button type="button" className="ming-neural-home__rotation" aria-label="旋转球体" aria-describedby="ming-neural-scene-help"
      title="按住拖动旋转，也可使用方向键" {...rotation}/>}
  </>
}
