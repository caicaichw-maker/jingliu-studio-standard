import { spaNavigate } from '../../utils/spaNavigate'
import { createNeuralPainter } from './neuralRenderer'
import { measureNeuralScene, type NeuralSceneMetrics, type NeuralSceneVariant } from './neuralSceneLayout'
import { useNeuralSceneSettings } from './neuralSceneSettings'
import { readNeuralSceneTime } from './neuralSceneClock'
import { neuralDestinations } from './neuralGeometry'
import { usePortalSidebarStore } from '../portalSidebarStore'

let cancelTransition: (() => void) | undefined
const DURATION = 450
const reducedMotion = (): boolean => window.matchMedia('(prefers-reduced-motion: reduce)').matches

function viewportMetrics(canvas: HTMLCanvasElement): NeuralSceneMetrics {
  const bounds = canvas.getBoundingClientRect()
  const variant: NeuralSceneVariant = canvas.dataset.neuralVariant === 'directory' ? 'directory' : 'home'
  const metrics = measureNeuralScene(bounds.width, bounds.height, variant)
  return { ...metrics, cx: metrics.cx + bounds.x, cy: metrics.cy + bounds.y,
    destinations: metrics.destinations.map(point => ({ x: point.x + bounds.x, y: point.y + bounds.y })) }
}

export function blendNeuralMetrics(from: NeuralSceneMetrics, to: NeuralSceneMetrics, progress: number): NeuralSceneMetrics {
  const mix = (a: number, b: number): number => a + (b - a) * progress
  return { cx: mix(from.cx, to.cx), cy: mix(from.cy, to.cy), r: mix(from.r, to.r), jellySize: mix(from.jellySize, to.jellySize),
    destinations: from.destinations.map((point, index) => ({ x: mix(point.x, to.destinations[index].x), y: mix(point.y, to.destinations[index].y) })) }
}

/** UI-only choreography. The existing router still owns navigation and data loading. */
export function navigateNeuralPortal(href: string): void {
  cancelTransition?.()
  const source = document.querySelector<HTMLCanvasElement>('.ming-neural-home__canvas')
  if (!source || reducedMotion() || document.hidden || window.location.pathname === href ||
    (source.dataset.neuralVariant === 'directory' && href !== '/') ||
    (href !== '/' && usePortalSidebarStore.getState().collapsed)) { spaNavigate(href); return }
  const start = viewportMetrics(source), settings = useNeuralSceneSettings.getState(), phase = readNeuralSceneTime()
  const initialWidth = window.innerWidth, initialHeight = window.innerHeight
  const layer = document.createElement('div'), canvas = document.createElement('canvas')
  layer.className = 'ming-neural-route-transition'; layer.setAttribute('aria-hidden', 'true')
  const headerBottom = document.querySelector('.ming-neural-header')?.getBoundingClientRect().bottom ?? 0
  layer.style.clipPath = `inset(${headerBottom}px 0 0 0)`
  canvas.className = 'ming-neural-route-transition__canvas'; layer.append(canvas)
  const density = Math.min(window.devicePixelRatio || 1, 1.5)
  canvas.width = Math.round(initialWidth * density); canvas.height = Math.round(initialHeight * density)
  const context = canvas.getContext('2d')
  if (!context) throw new Error('无法初始化页面过渡画布。')
  context.setTransform(density, 0, 0, density, 0, 0)
  const active = neuralDestinations.findIndex(destination => destination.href === href)
  const painter = createNeuralPainter(context, href === '/' ? 'home' : 'directory', active)
  let frame = 0, target: NeuralSceneMetrics | undefined, started = 0, entering: Element | null = null
  const requested = performance.now()
  const cleanup = (): void => {
    window.cancelAnimationFrame(frame); layer.remove(); entering?.classList.remove('ming-neural-content-enter')
    if (cancelTransition === cleanup) cancelTransition = undefined
  }
  cancelTransition = cleanup
  const draw = (progress: number): void => {
    const eased = 1 - (1 - progress) ** 4
    const metrics = blendNeuralMetrics(start, target ?? start, eased)
    layer.style.backgroundColor = `rgba(12,13,15,${1 - Math.max(0, (progress - .6) / .4)})`
    canvas.style.opacity = String(1 - Math.max(0, (progress - .82) / .18))
    layer.dataset.progress = progress.toFixed(3); layer.dataset.coreX = metrics.cx.toFixed(1)
    painter.paint(initialWidth, initialHeight, settings.playback === 'paused' ? phase : phase + (performance.now() - requested) / 1000 * settings.speed, settings, metrics, true)
  }
  draw(0); document.body.append(layer)
  spaNavigate(href)
  const tick = (now: number): void => {
    if (document.hidden || reducedMotion() || window.innerWidth !== initialWidth || window.innerHeight !== initialHeight) { cleanup(); return }
    if (!target) {
      const destination = document.querySelector<HTMLCanvasElement>('.ming-neural-home__canvas')
      if (destination && destination !== source && destination.getBoundingClientRect().width > 0) {
        target = viewportMetrics(destination); started = now
        entering = document.querySelector('.ming-neural-workspace>.ming-home-main')
        entering?.classList.add('ming-neural-content-enter')
      } else if (now - requested > 1200) { cleanup(); return }
    }
    const progress = target ? Math.min(1, (now - started) / DURATION) : 0
    draw(progress)
    if (progress < 1) frame = window.requestAnimationFrame(tick)
    else cleanup()
  }
  frame = window.requestAnimationFrame(tick)
}
