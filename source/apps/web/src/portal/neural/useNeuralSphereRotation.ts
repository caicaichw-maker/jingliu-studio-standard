import React from 'react'
import { useNeuralSceneSettings } from './neuralSceneSettings'

export function useNeuralSphereRotation(): Pick<React.ButtonHTMLAttributes<HTMLButtonElement>, 'onPointerDown' | 'onPointerMove' | 'onPointerUp' | 'onPointerCancel' | 'onLostPointerCapture' | 'onKeyDown'> {
  const drag = React.useRef<{ pointer: number; x: number; y: number } | null>(null)
  const finish = (event: React.PointerEvent<HTMLButtonElement>): void => {
    drag.current = null
    if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId)
  }
  return {
    onPointerDown: event => {
      if (event.button !== 0) return
      event.preventDefault()
      event.currentTarget.setPointerCapture(event.pointerId)
      drag.current = { pointer: event.pointerId, x: event.clientX, y: event.clientY }
    },
    onPointerMove: event => {
      const point = drag.current
      if (!point || point.pointer !== event.pointerId) return
      useNeuralSceneSettings.getState().rotate(event.clientX - point.x, event.clientY - point.y)
      point.x = event.clientX; point.y = event.clientY
    },
    onPointerUp: finish,
    onPointerCancel: finish,
    onLostPointerCapture: () => { drag.current = null },
    onKeyDown: event => {
      const movement: Record<string, [number, number]> = { ArrowLeft: [-12, 0], ArrowRight: [12, 0], ArrowUp: [0, -12], ArrowDown: [0, 12] }
      const delta = movement[event.key]
      if (!delta) return
      event.preventDefault(); useNeuralSceneSettings.getState().rotate(...delta)
    },
  }
}
