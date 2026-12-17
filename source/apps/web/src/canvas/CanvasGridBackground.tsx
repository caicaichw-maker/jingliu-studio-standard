import { Background, BackgroundVariant, useStore } from '@xyflow/react'
import { CANVAS_MIN_ZOOM } from './canvasPerformancePolicy'

/** Fade overview dots smoothly to zero; restore their original strength at 100%. */
export function CanvasGridBackground({ color }: { color: string }): JSX.Element {
  const zoom = useStore(state => state.transform[2])
  const visibility = Math.max(0, Math.min(1, (zoom - CANVAS_MIN_ZOOM) / (1 - CANVAS_MIN_ZOOM)))
  return <Background
    id="tc-canvas-grid-base"
    className="tc-canvas__background"
    variant={BackgroundVariant.Dots}
    gap={Math.max(24, 12 / zoom)}
    size={Math.max(1.5, 1.25 / zoom)}
    color={`var(--canvas-grid-color, ${color})`}
    style={{ opacity: visibility * visibility * (3 - 2 * visibility) }}
  />
}
