import { createNeuralPainter } from '../../../portal/neural/neuralRenderer'
import { watchShotPlayback } from './shotPlaybackPriority'

const width = 168
const height = 112
export const shotOrbSize = { width: width * 2, height: height * 2 }

// Concurrent shots show the same ambient material. Draw it once per frame and
// copy the result to each visible card, independent of receipt updates.
function createFrameSource(document: Document) {
  const window = document.defaultView!
  const surface = document.createElement('canvas')
  Object.assign(surface, shotOrbSize)
  const context = surface.getContext('2d')
  if (!context) throw new Error('无法初始化分镜星核画布')
  context.scale(2, 2)
  const painter = createNeuralPainter(context)
  const targets = new Set<CanvasRenderingContext2D>()
  let timer = 0
  let elapsed = 1.4
  let previous = performance.now()
  let videoPlaying = false
  let stopPlaybackWatch: (() => void) | null = null

  function render(now: number) {
    elapsed += Math.min(.12, (now - previous) / 1000)
    previous = now
    painter.paintOrb(width, height, elapsed)
    for (const target of targets) {
      target.clearRect(0, 0, surface.width, surface.height)
      target.drawImage(surface, 0, 0)
    }
  }
  function tick() {
    if (document.hidden || videoPlaying) return
    render(performance.now())
    timer = window.setTimeout(tick, 48)
  }
  function sync() {
    window.clearTimeout(timer)
    if (document.hidden || videoPlaying) return
    previous = performance.now()
    tick()
  }
  return {
    add(target: CanvasRenderingContext2D) {
      targets.add(target)
      if (targets.size === 1) {
        document.addEventListener('visibilitychange', sync)
        stopPlaybackWatch = watchShotPlayback(document, playing => {
          videoPlaying = playing
          sync()
        })
        sync()
      } else {
        target.drawImage(surface, 0, 0)
      }
    },
    remove(target: CanvasRenderingContext2D) {
      targets.delete(target)
      if (targets.size) return
      window.clearTimeout(timer)
      document.removeEventListener('visibilitychange', sync)
      stopPlaybackWatch?.()
      stopPlaybackWatch = null
      sources.delete(document)
    },
  }
}
const sources = new WeakMap<Document, ReturnType<typeof createFrameSource>>()

export function subscribeShotOrb(canvas: HTMLCanvasElement, display = canvas.ownerDocument) {
  const target = canvas.getContext('2d')
  if (!target) throw new Error('无法显示分镜星核')
  const frames = sources.get(display) ?? createFrameSource(display)
  sources.set(display, frames)
  frames.add(target)
  return () => frames.remove(target)
}
