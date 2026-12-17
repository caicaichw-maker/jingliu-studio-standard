import { useCallback, useEffect, useRef } from 'react'
import { create } from 'zustand'

export const useHoveredCanvasNode = create<{ nodeId: string | null }>(() => ({ nodeId: null }))

export function useNodeHoverActions(id: string) {
  const hovered = useHoveredCanvasNode(s => s.nodeId === id)
  const timer = useRef<ReturnType<typeof setTimeout>>()
  const enter = useCallback(() => {
    clearTimeout(timer.current)
    useHoveredCanvasNode.setState({ nodeId: id })
  }, [id])
  const leave = useCallback(() => {
    clearTimeout(timer.current)
    timer.current = setTimeout(() => {
      if (useHoveredCanvasNode.getState().nodeId === id) useHoveredCanvasNode.setState({ nodeId: null })
    }, 180)
  }, [id])
  useEffect(() => () => {
    clearTimeout(timer.current)
    if (useHoveredCanvasNode.getState().nodeId === id) useHoveredCanvasNode.setState({ nodeId: null })
  }, [id])
  return { hovered, enter, leave }
}
